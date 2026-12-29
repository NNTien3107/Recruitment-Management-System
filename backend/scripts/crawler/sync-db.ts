import { ApprovalSource, JobLevel, JobStatus, JobType, PrismaClient, Role } from '@prisma/client';
import * as argon2 from 'argon2';
import { createHash } from 'crypto';
import { deterministicUuid, sanitizeVndSalary } from './normalizers';
import { CrawledJob, CrawlStore } from './types';

export interface SyncOptions {
  shouldClean: boolean;
}

export async function syncToDatabase(
  prisma: PrismaClient,
  store: CrawlStore,
  options: SyncOptions,
): Promise<void> {
  if (options.shouldClean && process.env.NODE_ENV === 'production') {
    throw new Error('Không cho phép chạy cờ --clean trên môi trường production (BR-05)');
  }

  const defaultPassword = process.env.CRAWL_DEFAULT_PASSWORD;
  if (process.env.NODE_ENV === 'production' && (!defaultPassword || defaultPassword.length < 12)) {
    throw new Error(
      'Không cho phép dùng mật khẩu mặc định trên production. Hãy cấu hình CRAWL_DEFAULT_PASSWORD (>= 12 ký tự).',
    );
  }
  const passwordHash = await argon2.hash(defaultPassword || 'Password123!');

  // Đảm bảo tài khoản Admin và Candidate mặc định luôn tồn tại
  await prisma.user.upsert({
    where: { email: 'admin@rms.local' },
    update: {},
    create: {
      email: 'admin@rms.local',
      passwordHash,
      fullName: 'Quản trị viên Hệ thống',
      role: Role.ADMIN,
    },
  });

  await prisma.user.upsert({
    where: { email: 'candidate@rms.local' },
    update: {},
    create: {
      email: 'candidate@rms.local',
      passwordHash,
      fullName: 'Nguyễn Văn Ứng Viên',
      role: Role.CANDIDATE,
    },
  });

  // External IDs already include the source (topdev-* or vnw-*). Names are not identities.
  const incoming = Array.from(store.jobsMap.values());
  const existingJobs = await prisma.job.findMany({
    where: { id: { in: incoming.map((job) => job.id) } },
    select: { id: true, companyId: true, status: true, deletedAt: true, hiddenByReportsAt: true },
  });
  const jobsById = new Map(existingJobs.map((job) => [job.id, job]));
  const existingCompanies = await prisma.company.findMany({
    select: { id: true, name: true, owner: { select: { email: true } } },
  });
  const companiesById = new Map(existingCompanies.map((company) => [company.id, company]));
  const names = new Set(existingCompanies.map((company) => company.name.trim().toLowerCase()));
  const externalToDbCompanyId = new Map<string, string>();
  let newCompaniesCount = 0;
  let updatedCompaniesCount = 0;

  // Older imports used random company IDs. Require a matching source job AND crawler account.
  const legacyCompanyIds = new Map<string, string>();
  for (const job of incoming) {
    const match = jobsById.get(job.id);
    if (match && job.id === deterministicUuid(job.externalId)) {
      legacyCompanyIds.set(job.companyExternalId, match.companyId);
    }
  }

  for (const c of store.companiesMap.values()) {
    const rawSlug = c.externalId.toLowerCase().replace(/[^a-z0-9-]/g, '');
    const safeSlug =
      rawSlug.length > 60
        ? `${rawSlug.slice(0, 40)}-${createHash('sha1').update(rawSlug).digest('hex').slice(0, 10)}`
        : rawSlug;
    const email = `hr.${safeSlug}@rms.local`;
    const companyId = deterministicUuid(c.externalId);
    const legacyId = legacyCompanyIds.get(c.externalId);
    const existing = companiesById.get(companyId) ?? (legacyId && companiesById.get(legacyId));
    const normalizedName = c.name.trim().toLowerCase();
    const data = {
      description: c.description ?? undefined,
      website: c.website ?? undefined,
      logoUrl: c.logoUrl ?? undefined,
      address: c.address ?? undefined,
      industry: c.industry ?? undefined,
      size: c.size ?? undefined,
    };

    if (existing && existing.owner.email === email) {
      await prisma.company.update({ where: { id: existing.id }, data });
      externalToDbCompanyId.set(c.externalId, existing.id);
      updatedCompaniesCount++;
      continue;
    }

    // Never attach an imported company to an existing user solely by email.
    if (
      existing ||
      names.has(normalizedName) ||
      (await prisma.user.findUnique({ where: { email }, select: { id: true } }))
    ) {
      console.warn(
        `Bỏ qua công ty trùng thông tin nhưng chưa xác minh được nguồn: ${c.externalId}`,
      );
      continue;
    }
    await prisma.company.create({
      data: {
        id: companyId,
        name: c.name,
        ...data,
        owner: {
          create: {
            email,
            passwordHash,
            fullName: `HR - ${c.name}`.slice(0, 100),
            role: Role.RECRUITER,
          },
        },
      },
    });
    names.add(normalizedName);
    externalToDbCompanyId.set(c.externalId, companyId);
    newCompaniesCount++;
  }

  // Limit --clean to verified imports in this batch. Never remove unrelated jobs or companies.
  if (options.shouldClean) {
    const ids = incoming
      .filter((job) => {
        const existing = jobsById.get(job.id);
        return (
          existing &&
          existing.companyId === externalToDbCompanyId.get(job.companyExternalId) &&
          job.id === deterministicUuid(job.externalId)
        );
      })
      .map((job) => job.id);
    await prisma.job.deleteMany({
      where: {
        id: { in: ids },
        deletedAt: null,
        hiddenByReportsAt: null,
        status: { in: [JobStatus.PENDING, JobStatus.APPROVED] },
        applications: { none: {} },
        reports: { none: {} },
      },
    });
    const retained = await prisma.job.findMany({
      where: { id: { in: ids } },
      select: { id: true },
    });
    const retainedIds = new Set(retained.map((job) => job.id));
    for (const id of ids) if (!retainedIds.has(id)) jobsById.delete(id);
  }

  let createdJobsCount = 0;
  let updatedJobsCount = 0;

  const newJobsBuffer: Array<{
    id: string;
    companyId: string;
    title: string;
    description: string;
    requirements: string | null;
    benefits: string | null;
    location: string;
    skills: string[];
    salaryMin: number | null;
    salaryMax: number | null;
    jobType: JobType;
    level: JobLevel;
    status: JobStatus;
    approvedAt: Date | null;
    approvalSource: ApprovalSource | null;
    deadline: Date | null;
    createdAt: Date;
  }> = [];
  const jobsToUpdate: Array<{ id: string; companyId: string; job: CrawledJob }> = [];

  for (let i = 0; i < incoming.length; i++) {
    const j = incoming[i];
    const companyId = externalToDbCompanyId.get(j.companyExternalId);
    if (!companyId) continue;

    if (j.id !== deterministicUuid(j.externalId)) {
      console.warn(`Bỏ qua tin có ID không khớp với nguồn: ${j.externalId}`);
      continue;
    }
    const existing = jobsById.get(j.id);
    if (existing) {
      if (
        existing.companyId !== companyId ||
        existing.deletedAt ||
        existing.hiddenByReportsAt ||
        (existing.status !== JobStatus.PENDING && existing.status !== JobStatus.APPROVED)
      ) {
        continue;
      }
      jobsToUpdate.push({ id: j.id, companyId, job: j });
    } else {
      // Tin mới hoàn toàn -> thêm mới (trên non-production để 10% PENDING phục vụ test duyệt tin)
      const initialStatus =
        process.env.NODE_ENV !== 'production' && i % 10 === 9
          ? JobStatus.PENDING
          : JobStatus.APPROVED;
      newJobsBuffer.push({
        id: j.id,
        companyId,
        title: j.title,
        description: j.description,
        requirements: j.requirements,
        benefits: j.benefits,
        location: j.location,
        skills: j.skills,
        salaryMin: sanitizeVndSalary(j.salaryMin),
        salaryMax: sanitizeVndSalary(j.salaryMax),
        jobType: j.jobType,
        level: j.level,
        status: initialStatus,
        approvedAt: initialStatus === JobStatus.APPROVED ? j.createdAt : null,
        approvalSource: initialStatus === JobStatus.APPROVED ? ApprovalSource.ADMIN : null,
        deadline: j.deadline,
        createdAt: j.createdAt,
      });
    }
  }

  // Ghi hàng loạt tin mới theo từng lô 250 bản ghi
  const INSERT_BATCH_SIZE = 250;
  for (let i = 0; i < newJobsBuffer.length; i += INSERT_BATCH_SIZE) {
    const chunk = newJobsBuffer.slice(i, i + INSERT_BATCH_SIZE);
    const res = await prisma.job.createMany({
      data: chunk,
      skipDuplicates: true,
    });
    createdJobsCount += res.count;
  }

  // Cập nhật tin đã tồn tại theo từng lô song song 20 bản ghi (cô lập lỗi từng tin)
  const UPDATE_CONCURRENCY = 20;
  for (let i = 0; i < jobsToUpdate.length; i += UPDATE_CONCURRENCY) {
    const chunk = jobsToUpdate.slice(i, i + UPDATE_CONCURRENCY);
    const results = await Promise.allSettled(
      chunk.map(({ id, companyId, job: j }) =>
        prisma.job.update({
          where: {
            id,
            companyId,
            deletedAt: null,
            hiddenByReportsAt: null,
            status: { in: [JobStatus.PENDING, JobStatus.APPROVED] },
          },
          data: {
            description: j.description,
            requirements: j.requirements,
            benefits: j.benefits,
            location: j.location,
            skills: j.skills,
            salaryMin: sanitizeVndSalary(j.salaryMin),
            salaryMax: sanitizeVndSalary(j.salaryMax),
            jobType: j.jobType,
            level: j.level,
            deadline: j.deadline,
          },
        }),
      ),
    );
    for (let idx = 0; idx < results.length; idx++) {
      const outcome = results[idx];
      if (outcome.status === 'fulfilled') {
        updatedJobsCount++;
      } else {
        console.warn(
          `  ⚠ Bỏ qua cập nhật tin ${chunk[idx].id}: ${
            outcome.reason instanceof Error ? outcome.reason.message : String(outcome.reason)
          }`,
        );
      }
    }
  }

  const [totalCompanies, totalJobs] = await Promise.all([
    prisma.company.count(),
    prisma.job.count(),
  ]);

  console.log('\n🎉 Hoàn tất crawl và đồng bộ trực tiếp vào PostgreSQL!');
  console.log(
    `  • Công ty: +${newCompaniesCount} tạo mới, ↻ ${updatedCompaniesCount} cập nhật (Tổng trong DB: ${totalCompanies})`,
  );
  console.log(
    `  • Tin tuyển dụng: +${createdJobsCount} tạo mới, ↻ ${updatedJobsCount} cập nhật chống trùng (Tổng trong DB: ${totalJobs})`,
  );
}
