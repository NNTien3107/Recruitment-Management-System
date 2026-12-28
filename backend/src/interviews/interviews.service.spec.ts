import { ApplicationStatus } from '@prisma/client';
import { NotificationService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { InterviewsService } from './interviews.service';

describe(InterviewsService.name, () => {
  const scheduledAt = '2035-06-01T15:00:00+07:00';
  const dto = { scheduledAt, location: 'Văn phòng' };
  const application = {
    candidateId: 'candidate',
    status: ApplicationStatus.REVIEWING,
    job: { title: 'Developer', company: { ownerId: 'recruiter' } },
  };
  const findUnique = jest.fn();
  const findFirst = jest.fn();
  const create = jest.fn();
  const findMany = jest.fn();
  const count = jest.fn();
  const notify = jest.fn();
  const tx = { application: { findUnique }, interview: { findFirst, create } };
  const prisma = {
    interview: { findMany, count },
    $transaction: (action: ((client: typeof tx) => Promise<unknown>) | Promise<unknown>[]) =>
      typeof action === 'function' ? action(tx) : Promise.all(action),
  } as unknown as PrismaService;
  const notifications = { notify } as unknown as NotificationService;
  const service = new InterviewsService(prisma, notifications);

  beforeEach(() => {
    jest.resetAllMocks();
    jest.useFakeTimers().setSystemTime(new Date('2035-05-01T00:00:00Z'));
    findUnique.mockResolvedValue(application);
    findFirst.mockResolvedValue(null);
    create.mockResolvedValue({ scheduledAt: new Date(scheduledAt), location: dto.location });
  });

  afterEach(() => jest.useRealTimers());

  it('lists only the candidate’s interviews and keeps cancelled interviews visible', async () => {
    const row = {
      id: 'upcoming',
      scheduledAt: new Date(scheduledAt),
      location: dto.location,
      cancelledAt: null,
      application: { job: { title: application.job.title } },
    };
    findMany.mockResolvedValue([
      row,
      { ...row, id: 'cancelled', cancelledAt: new Date('2035-04-01T00:00:00Z') },
      { ...row, id: 'past', scheduledAt: new Date('2035-04-01T00:00:00Z') },
    ]);
    count.mockResolvedValue(7);

    const result = await service.findMine('candidate', { page: 2, pageSize: 3 });

    const where = { application: { candidateId: 'candidate' } };
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ where, skip: 3, take: 3 }));
    expect(count).toHaveBeenCalledWith({ where });
    expect(result.meta).toEqual({ page: 2, pageSize: 3, total: 7, totalPages: 3 });
    expect(result.items.map(({ status }) => status)).toEqual(['SCHEDULED', 'CANCELLED', 'PAST']);
    expect(result.items[0]).toEqual({
      id: row.id,
      scheduledAt: row.scheduledAt,
      location: row.location,
      jobTitle: application.job.title,
      status: 'SCHEDULED',
    });
  });

  it.each(['APPLIED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN'])(
    'rejects interview creation for %s and leaves the email queue untouched',
    async (status) => {
      findUnique.mockResolvedValue({ ...application, status });

      await expect(service.create('application', 'recruiter', dto)).rejects.toMatchObject({
        status: 409,
      });

      expect(create).not.toHaveBeenCalled();
      expect(notify).not.toHaveBeenCalled();
    },
  );

  it('rejects a recruiter from another company', async () => {
    await expect(service.create('application', 'other-recruiter', dto)).rejects.toMatchObject({
      status: 403,
    });

    expect(notify).not.toHaveBeenCalled();
  });

  it('queues a UTC invitation within the interview transaction', async () => {
    await service.create('application', 'recruiter', dto);

    expect(notify).toHaveBeenCalledWith(
      'candidate',
      'INTERVIEW_SCHEDULED',
      {
        jobTitle: 'Developer',
        scheduledAt: '2035-06-01T08:00:00.000Z',
        location: dto.location,
      },
      tx,
    );
  });
});
