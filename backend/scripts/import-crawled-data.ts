import { JobLevel, JobStatus, JobType, Prisma, PrismaClient, Role } from '@prisma/client';
import * as argon2 from 'argon2';
import * as fs from 'fs';
import * as path from 'path';
import type { CrawledCompany, CrawledJob } from './crawl-jobs';

const prisma = new PrismaClient();

const VALID_JOB_TYPES = new Set<string>(Object.values(JobType));
const VALID_JOB_LEVELS = new Set<string>(Object.values(JobLevel));
const VALID_JOB_STATUSES = new Set<string>(Object.values(JobStatus));

function toJobType(val: string): JobType {
  return VALID_JOB_TYPES.has(val) ? (val as JobType) : JobType.FULL_TIME;
}

function toJobLevel(val: string): JobLevel {
  return VALID_JOB_LEVELS.has(val) ? (val as JobLevel) : JobLevel.JUNIOR;
}

function toJobStatus(val: string, index: number): JobStatus {
  // Để 10% tin ở trạng thái PENDING phục vụ test duyệt tin trên trang Admin, 90% tin APPROVED hiển thị ngay trên trang chủ
  if (index % 10 === 9) {
    return JobStatus.PENDING;
  }
  return VALID_JOB_STATUSES.has(val) ? (val as JobStatus) : JobStatus.APPROVED;
}

async function main() {
  const dataDir = path.resolve(__dirname, '../../data');
  const companiesPath = path.join(dataDir, 'companies.json');
  const jobsPath = path.join(dataDir, 'jobs.json');

  if (!fs.existsSync(companiesPath) || !fs.existsSync(jobsPath)) {
    throw new Error(
      `Không tìm thấy file dữ liệu trong ${dataDir}. Hãy chạy "npm run crawl" trước!`,
    );
  }

  const companies = JSON.parse(fs.readFileSync(companiesPath, 'utf-8')) as CrawledCompany[];
  const jobs = JSON.parse(fs.readFileSync(jobsPath, 'utf-8')) as CrawledJob[];

  console.log(
    `📦 Đọc từ thư mục data/: ${companies.length} công ty và ${jobs.length} tin tuyển dụng IT thật.`,
  );

  // 1. Xóa toàn bộ dữ liệu tin tuyển dụng, công ty và tài khoản recruiter từ seed cũ
  console.log('🧹 Đang dọn dẹp dữ liệu seed cũ trong Database...');
  const deletedJobs = await prisma.job.deleteMany({});
  const deletedCompanies = await prisma.company.deleteMany({});
  const deletedSeedRecruiters = await prisma.user.deleteMany({
    where: {
      email: { endsWith: '@rms.local' },
      NOT: {
        email: { in: ['admin@rms.local', 'candidate@rms.local'] },
      },
    },
  });

  console.log(
    `  ✔ Đã xóa: ${deletedJobs.count} jobs cũ, ${deletedCompanies.count} companies cũ, ${deletedSeedRecruiters.count} tài khoản recruiter seed cũ.`,
  );

  const passwordHash = await argon2.hash('Password123!');

  // 2. Đảm bảo tài khoản Admin và Candidate mặc định luôn tồn tại
  await prisma.user.upsert({
    where: { email: 'admin@rms.local' },
    update: { passwordHash, role: Role.ADMIN, isLocked: false },
    create: {
      email: 'admin@rms.local',
      passwordHash,
      fullName: 'Quản trị viên Hệ thống',
      role: Role.ADMIN,
    },
  });

  await prisma.user.upsert({
    where: { email: 'candidate@rms.local' },
    update: { passwordHash, role: Role.CANDIDATE, isLocked: false },
    create: {
      email: 'candidate@rms.local',
      passwordHash,
      fullName: 'Nguyễn Văn Ứng Viên',
      role: Role.CANDIDATE,
    },
  });

  // 3. Tạo tài khoản Recruiter (1-1) và nạp danh sách Công ty thật
  console.log('🏢 Đang nạp danh sách công ty thật vào Database...');
  const externalToDbCompanyId = new Map<string, string>();

  for (let i = 0; i < companies.length; i++) {
    const c = companies[i];
    const safeSlug = c.externalId.toLowerCase().replace(/[^a-z0-9-]/g, '');
    const email = `hr.${safeSlug || i + 1}@rms.local`;

    const recruiter = await prisma.user.upsert({
      where: { email },
      update: {
        fullName: `HR - ${c.name}`.slice(0, 100),
        role: Role.RECRUITER,
      },
      create: {
        email,
        passwordHash,
        fullName: `HR - ${c.name}`.slice(0, 100),
        role: Role.RECRUITER,
      },
    });

    const createdCompany = await prisma.company.upsert({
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

    externalToDbCompanyId.set(c.externalId, createdCompany.id);
  }

  // 4. Nạp danh sách Tin tuyển dụng IT thật
  console.log('💼 Đang nạp danh sách tin tuyển dụng IT thật vào Database...');
  const jobInputs: Prisma.JobCreateManyInput[] = [];

  for (let i = 0; i < jobs.length; i++) {
    const j = jobs[i];
    const companyId = externalToDbCompanyId.get(j.companyExternalId);
    if (!companyId) continue;

    const status = toJobStatus(j.status, i);
    const createdAt = j.createdAt ? new Date(j.createdAt) : new Date();
    const deadline = j.deadline ? new Date(j.deadline) : null;

    jobInputs.push({
      companyId,
      title: j.title,
      description: j.description,
      requirements: j.requirements,
      benefits: j.benefits,
      location: j.location,
      skills: j.skills && j.skills.length > 0 ? j.skills : ['IT', 'Software'],
      salaryMin: j.salaryMin,
      salaryMax: j.salaryMax,
      jobType: toJobType(j.jobType),
      level: toJobLevel(j.level),
      status,
      approvedAt: status === JobStatus.APPROVED ? createdAt : null,
      deadline,
      createdAt,
    });
  }

  const inserted = await prisma.job.createMany({ data: jobInputs });

  const [totalUsers, totalCompanies, totalJobs, approvedJobs, pendingJobs] = await Promise.all([
    prisma.user.count(),
    prisma.company.count(),
    prisma.job.count(),
    prisma.job.count({ where: { status: JobStatus.APPROVED } }),
    prisma.job.count({ where: { status: JobStatus.PENDING } }),
  ]);

  console.log('\n🎉 Hoàn tất nạp dữ liệu crawl thật vào Database!');
  console.log(`  • Tổng số tài khoản (users): ${totalUsers}`);
  console.log(`  • Tổng số công ty thật (companies): ${totalCompanies}`);
  console.log(
    `  • Tổng số tin tuyển dụng thật (jobs): ${inserted.count}/${totalJobs} (Trong đó: ${approvedJobs} APPROVED, ${pendingJobs} PENDING)`,
  );
}

main()
  .catch((err) => {
    console.error('❌ Lỗi khi nạp dữ liệu crawl vào Database:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
