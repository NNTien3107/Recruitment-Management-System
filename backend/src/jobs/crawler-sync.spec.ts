import { JobLevel, JobType, PrismaClient } from '@prisma/client';
import { deterministicUuid } from '../../scripts/crawler/normalizers';
import { syncToDatabase } from '../../scripts/crawler/sync-db';
import { CrawlStore } from '../../scripts/crawler/types';

jest.mock('argon2', () => ({ hash: jest.fn().mockResolvedValue('test') }));

describe('Crawler database sync', () => {
  const externalId = 'vnw-company-100';
  const companyId = deterministicUuid(externalId);
  const sourceId = 'vnw-job-12';
  const id = deterministicUuid(sourceId);
  const owner = { email: 'hr.vnw-company-100@rms.local' };
  const company = { id: companyId, name: 'Example', owner };
  const existing = { id, companyId, status: 'APPROVED', deletedAt: null, hiddenByReportsAt: null };
  const store = new CrawlStore();
  store.registerCompany({
    externalId,
    name: 'Example',
    description: 'Imported company',
    website: null,
    logoUrl: null,
    address: null,
    industry: null,
    size: null,
  });
  store.addJob('vietnamworks', {
    id,
    externalId: sourceId,
    companyExternalId: externalId,
    companyName: 'Example',
    title: 'Developer',
    description: 'Imported job',
    requirements: null,
    benefits: null,
    location: 'Hà Nội',
    skills: [],
    salaryMin: null,
    salaryMax: null,
    jobType: JobType.FULL_TIME,
    level: JobLevel.SENIOR,
    deadline: null,
    createdAt: new Date(),
  });
  const db = {
    user: { upsert: jest.fn(), findUnique: jest.fn() },
    company: { findMany: jest.fn(), create: jest.fn(), update: jest.fn(), count: jest.fn() },
    job: {
      findMany: jest.fn(),
      createMany: jest.fn(),
      update: jest.fn(),
      deleteMany: jest.fn(),
      count: jest.fn(),
    },
  };
  const sync = (shouldClean = false) =>
    syncToDatabase(db as unknown as PrismaClient, store, { shouldClean });
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    db.company.findMany.mockResolvedValue([company]);
    db.job.findMany.mockResolvedValue([]);
    db.job.createMany.mockResolvedValue({ count: 1 });
  });
  afterEach(() => jest.restoreAllMocks());

  it('never overwrites a manually created company or job on a name match, even with --clean', async () => {
    db.company.findMany.mockResolvedValue([
      { id: 'manual', name: ' Example ', owner: { email: 'user@example.test' } },
    ]);
    db.job.findMany.mockResolvedValue([
      { ...existing, id: 'manual-job', companyId: 'manual', title: 'Developer' },
    ]);
    await sync(true);
    expect(db.company.update).not.toHaveBeenCalled();
    expect(db.job.update).not.toHaveBeenCalled();
    expect(db.job.createMany).not.toHaveBeenCalled();
    expect(db.job.deleteMany.mock.calls[0]).toMatchObject([{ where: { id: { in: [] } } }]);
  });

  it('ignores a title match under a verified company and updates only the source ID on re-import', async () => {
    db.job.findMany.mockResolvedValueOnce([
      { ...existing, id: 'manually-created', title: 'Developer' },
    ]);
    await sync();
    expect(db.job.update).not.toHaveBeenCalled();
    expect(db.job.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ id, companyId })],
      skipDuplicates: true,
    });
    db.job.findMany.mockResolvedValue([existing]);
    await sync();
    expect(db.job.createMany).toHaveBeenCalledTimes(1);
    expect(db.job.update.mock.calls[0]).toMatchObject([{ where: { id, companyId } }]);
  });

  it('supports a legacy company only with a matching job ID and crawler owner', async () => {
    db.company.findMany.mockResolvedValue([{ ...company, id: 'legacy' }]);
    db.job.findMany.mockResolvedValue([{ ...existing, companyId: 'legacy' }]);
    await sync();
    expect(db.company.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'legacy' } }),
    );
    expect(db.job.update).toHaveBeenCalledTimes(1);
  });

  it('creates a new company and owner together and avoids using a pre-existing account', async () => {
    db.company.findMany.mockResolvedValue([]);
    db.user.findUnique.mockResolvedValueOnce({ id: 'manual-user' }).mockResolvedValueOnce(null);
    await sync();
    expect(db.company.create).not.toHaveBeenCalled();
    await sync();
    expect(db.company.create.mock.calls[0]).toMatchObject([
      { data: { id: companyId, owner: { create: owner } } },
    ]);
  });
});
