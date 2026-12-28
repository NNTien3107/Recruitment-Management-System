import { ApprovalSource, JobLevel, JobStatus, JobType, PrismaClient, Role } from '@prisma/client';
import * as argon2 from 'argon2';
import { createHash } from 'crypto';
import { sanitizeVndSalary } from './normalizers';
import { CrawledJob, CrawlStore } from './types';

export interface SyncOptions {
  shouldClean: boolean;
}

export async function syncToDatabase(
  prisma: PrismaClient,
  store: CrawlStore,
  options: SyncOptions,
): Promise<void> {
  if (options.shouldClean) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Không cho phép chạy cờ --clean trên môi trường production (BR-05)');
    }
    console.log(
      '🧹 Đang xóa tin tuyển dụng chưa có đơn ứng tuyển/báo cáo và công ty trống (--clean)...',
    );
    await prisma.job.deleteMany({
      where: { applications: { none: {} }, reports: { none: {} } },
    });
    await prisma.company.deleteMany({ where: { jobs: { none: {} } } });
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

  // Tầng 2: Khử trùng lặp Công ty trong Database (đối chiếu theo tên công ty hoặc upsert theo ownerId)
  console.log('🏢 Đang đồng bộ danh sách Công ty vào Database...');
  const existingCompanies = await prisma.company.findMany({
    select: { id: true, name: true },
  });
  const dbCompanyByName = new Map<string, string>(
    existingCompanies.map((c) => [c.name.trim().toLowerCase(), c.id]),
  );
  const externalToDbCompanyId = new Map<string, string>();
  let newCompaniesCount = 0;
  let updatedCompaniesCount = 0;

  for (const c of store.companiesMap.values()) {
    const normalizedName = c.name.toLowerCase();
    const existingCompanyId = dbCompanyByName.get(normalizedName);

    if (existingCompanyId) {
      await prisma.company.update({
        where: { id: existingCompanyId },
        data: {
          description: c.description ?? undefined,
          website: c.website ?? undefined,
          logoUrl: c.logoUrl ?? undefined,
          address: c.address ?? undefined,
          industry: c.industry ?? undefined,
          size: c.size ?? undefined,
        },
      });
      externalToDbCompanyId.set(c.externalId, existingCompanyId);
      updatedCompaniesCount++;
      continue;
    }

    const rawSlug = c.externalId.toLowerCase().replace(/[^a-z0-9-]/g, '');
    const safeSlug =
      rawSlug.length > 60
        ? `${rawSlug.slice(0, 40)}-${createHash('sha1').update(rawSlug).digest('hex').slice(0, 10)}`
        : rawSlug;
    const email = `hr.${safeSlug}@rms.local`;

    const recruiter = await prisma.user.upsert({
      where: { email },
      update: { fullName: `HR - ${c.name}`.slice(0, 100) },
      create: {
        email,
        passwordHash,
        fullName: `HR - ${c.name}`.slice(0, 100),
        role: Role.RECRUITER,
      },
    });

    const upsertedCompany = await prisma.company.upsert({
      where: { ownerId: recruiter.id },
      update: {
        name: c.name,
        description: c.description,
        website: c.website,
        logoUrl: c.logoUrl,
        address: c.address,
        industry: c.industry,
        size: c.size,
      },
      create: {
        ownerId: recruiter.id,
        name: c.name,
        description: c.description,
        website: c.website,
        logoUrl: c.logoUrl,
        address: c.address,
        industry: c.industry,
        size: c.size,
      },
    });

    dbCompanyByName.set(normalizedName, upsertedCompany.id);
    externalToDbCompanyId.set(c.externalId, upsertedCompany.id);
    newCompaniesCount++;
  }

  // Tầng 3: Khử trùng lặp Tin tuyển dụng trong Database (theo deterministic UUID hoặc cặp (companyId, title))
  console.log('💼 Đang đồng bộ danh sách Tin tuyển dụng IT vào Database...');
  const existingJobs = await prisma.job.findMany({
    where: { deletedAt: null },
    select: { id: true, companyId: true, title: true, status: true },
  });
  const existingJobStatusById = new Map<string, JobStatus>(
    existingJobs.map((j) => [j.id, j.status]),
  );
  const dbJobById = new Set<string>(existingJobs.map((j) => j.id));
  const dbJobByCompanyAndTitle = new Map<string, string>(
    existingJobs.map((j) => [`${j.companyId}::${j.title.trim().toLowerCase()}`, j.id]),
  );

  let createdJobsCount = 0;
  let updatedJobsCount = 0;
  const jobsArray = Array.from(store.jobsMap.values());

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
  const jobsToUpdate: Array<{ id: string; job: CrawledJob }> = [];

  for (let i = 0; i < jobsArray.length; i++) {
    const j = jobsArray[i];
    const companyId = externalToDbCompanyId.get(j.companyExternalId);
    if (!companyId) continue;

    const compositeKey = `${companyId}::${j.title.toLowerCase()}`;
    const matchedJobId = dbJobById.has(j.id) ? j.id : dbJobByCompanyAndTitle.get(compositeKey);

    if (matchedJobId) {
      const existingStatus = existingJobStatusById.get(matchedJobId);
      if (existingStatus === JobStatus.CLOSED || existingStatus === JobStatus.REJECTED) {
        continue;
      }
      jobsToUpdate.push({ id: matchedJobId, job: j });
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
      dbJobById.add(j.id);
      dbJobByCompanyAndTitle.set(compositeKey, j.id);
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
      chunk.map(({ id, job: j }) =>
        prisma.job.update({
          where: { id },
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
