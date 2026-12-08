import { JobLevel, JobStatus, JobType, PrismaClient, Role } from '@prisma/client';
import * as argon2 from 'argon2';
import { createHash } from 'crypto';

const prisma = new PrismaClient();

interface CrawledCompany {
  externalId: string;
  name: string;
  description: string | null;
  website: string | null;
  logoUrl: string | null;
  address: string | null;
  industry: string | null;
  size: string | null;
}

interface CrawledJob {
  id: string;
  externalId: string;
  companyExternalId: string;
  companyName: string;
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
  deadline: Date | null;
  createdAt: Date;
}

interface VnwSkill {
  skillId?: number;
  skillName?: string;
}

interface VnwBenefit {
  benefitNameVI?: string;
  benefitName?: string;
  benefitValue?: string;
}

interface VnwLocation {
  address?: string;
  cityNameVI?: string;
  cityName?: string;
}

interface VnwIndustry {
  industryV3NameVI?: string;
  industryV3Name?: string;
}

interface VnwJobItem {
  jobId: number;
  jobTitle: string;
  jobUrl?: string;
  companyId?: number;
  companyName?: string;
  companyProfile?: string;
  companyLogo?: string;
  companyUrl?: string;
  companySize?: string;
  companySizeVI?: string;
  companySizeId?: number;
  jobDescription?: string;
  jobRequirement?: string;
  skills?: VnwSkill[];
  benefits?: VnwBenefit[];
  workingLocations?: VnwLocation[];
  address?: string;
  industriesV3?: VnwIndustry[];
  jobFunction?: {
    parentId?: number;
    parentNameVI?: string;
    parentName?: string;
  };
  jobLevel?: string;
  jobLevelVI?: string;
  yearsOfExperience?: number;
  typeWorkingId?: number;
  salaryMin?: number;
  salaryMax?: number;
  salaryCurrency?: string;
  prettySalary?: string;
  createdOn?: string;
  approvedOn?: string;
  expiredOn?: string;
}

interface VnwSearchResponse {
  meta?: {
    code?: number;
    nbHits?: number;
  };
  data?: VnwJobItem[];
}

const IT_SEARCH_QUERIES = [
  'Software Engineer',
  'Backend Developer',
  'Frontend Developer',
  'Fullstack Developer',
  'DevOps Cloud Engineer',
  'Data Engineer AI',
  'Mobile Developer',
  'QA Automation Tester',
  'NodeJS NestJS',
  'Java Spring Boot',
  'Python Developer',
  'React TypeScript',
];

const USD_TO_VND = 25000;

/**
 * Sinh UUID tất định (Deterministic UUID) từ mã định danh gốc (vd: "vnw-job-2131687").
 * Giúp cùng 1 tin trên VietnamWorks luôn ánh xạ ra đúng 1 UUID duy nhất trong PostgreSQL,
 * chống trùng lặp tuyệt đối khi chạy crawl nhiều lần.
 */
function deterministicUuid(seed: string): string {
  const hex = createHash('sha256').update(seed).digest('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `4${hex.slice(13, 16)}`,
    `a${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join('-');
}

function stripHtml(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*p\s*>/gi, '\n')
    .replace(/<\s*li[^>]*>/gi, '\n• ')
    .replace(/<\/\s*li\s*>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractWebsite(text?: string | null, directUrl?: string | null): string | null {
  if (directUrl && /^https?:\/\//i.test(directUrl.trim())) {
    return directUrl.trim();
  }
  if (!text) return null;
  const match = text.match(/\bhttps?:\/\/[^\s)<>"']+/i);
  if (match) return match[0].replace(/[.,;]+$/, '');
  const wwwMatch = text.match(/\bwww\.[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/i);
  if (wwwMatch) return `https://${wwwMatch[0]}`;
  return null;
}

function mapCompanySize(item: VnwJobItem): string | null {
  if (item.companySizeVI && item.companySizeVI.trim()) return item.companySizeVI.trim();
  if (item.companySize && item.companySize.trim()) return item.companySize.trim();
  switch (item.companySizeId) {
    case 1:
      return 'Dưới 25 nhân viên';
    case 2:
      return '25-99 nhân viên';
    case 3:
      return '100-499 nhân viên';
    case 4:
      return '500-999 nhân viên';
    case 5:
    case 6:
      return '1000+ nhân viên';
    default:
      return null;
  }
}

function mapJobType(item: VnwJobItem): JobType {
  const titleLower = (item.jobTitle || '').toLowerCase();
  if (titleLower.includes('intern') || titleLower.includes('thực tập')) {
    return JobType.INTERNSHIP;
  }
  if (titleLower.includes('remote') || titleLower.includes('từ xa')) {
    return JobType.REMOTE;
  }
  if (
    titleLower.includes('part-time') ||
    titleLower.includes('part time') ||
    item.typeWorkingId === 2
  ) {
    return JobType.PART_TIME;
  }
  if (
    titleLower.includes('contract') ||
    titleLower.includes('freelance') ||
    item.typeWorkingId === 3
  ) {
    return JobType.CONTRACT;
  }
  return JobType.FULL_TIME;
}

function mapJobLevel(item: VnwJobItem): JobLevel {
  const titleLower = (item.jobTitle || '').toLowerCase();
  const levelLower = `${item.jobLevel || ''} ${item.jobLevelVI || ''}`.toLowerCase();

  if (
    titleLower.includes('intern') ||
    titleLower.includes('thực tập') ||
    levelLower.includes('intern')
  ) {
    return JobLevel.INTERN;
  }
  if (
    titleLower.includes('manager') ||
    titleLower.includes('director') ||
    titleLower.includes('head of') ||
    titleLower.includes('trưởng phòng') ||
    levelLower.includes('manager') ||
    levelLower.includes('director') ||
    levelLower.includes('quản lý')
  ) {
    return JobLevel.MANAGER;
  }
  if (
    titleLower.includes('lead') ||
    titleLower.includes('principal') ||
    titleLower.includes('architect') ||
    titleLower.includes('trưởng nhóm')
  ) {
    return JobLevel.LEAD;
  }
  if (
    titleLower.includes('senior') ||
    titleLower.includes('sr.') ||
    (item.yearsOfExperience ?? 0) >= 4
  ) {
    return JobLevel.SENIOR;
  }
  if (
    titleLower.includes('middle') ||
    titleLower.includes('mid') ||
    (item.yearsOfExperience ?? 0) >= 2
  ) {
    return JobLevel.MIDDLE;
  }
  if (
    titleLower.includes('fresher') ||
    levelLower.includes('fresher') ||
    levelLower.includes('mới tốt nghiệp')
  ) {
    return JobLevel.FRESHER;
  }
  return JobLevel.JUNIOR;
}

function normalizeSalary(item: VnwJobItem): { min: number | null; max: number | null } {
  const currency = (item.salaryCurrency || 'VND').toUpperCase();
  const rawMin = item.salaryMin ?? 0;
  const rawMax = item.salaryMax ?? 0;

  if (rawMin <= 0 && rawMax <= 0) {
    return { min: null, max: null };
  }

  const toVnd = (val: number): number | null => {
    if (val <= 0) return null;
    if (currency === 'USD' || val < 50000) {
      return Math.round(val * USD_TO_VND);
    }
    return Math.round(val);
  };

  let min = toVnd(rawMin);
  let max = toVnd(rawMax);
  if (min !== null && max !== null && min > max) {
    const tmp = min;
    min = max;
    max = tmp;
  }

  return { min, max };
}

function extractSkills(item: VnwJobItem): string[] {
  const fromApi = (item.skills ?? [])
    .map((s) => (s.skillName || '').trim())
    .filter((s) => s.length > 0 && s.length <= 60);

  const unique = Array.from(new Set(fromApi));
  if (unique.length > 0) {
    return unique.slice(0, 10);
  }

  const text = `${item.jobTitle} ${item.jobRequirement || ''}`.toLowerCase();
  const knownSkills = [
    'NodeJS',
    'NestJS',
    'TypeScript',
    'JavaScript',
    'React',
    'VueJS',
    'Angular',
    'Java',
    'Spring Boot',
    'Python',
    'C#',
    '.NET',
    'Go',
    'PHP',
    'PostgreSQL',
    'MySQL',
    'MongoDB',
    'Docker',
    'Kubernetes',
    'AWS',
    'Linux',
    'Git',
  ];
  const inferred = knownSkills.filter((skill) => text.includes(skill.toLowerCase()));
  return inferred.length > 0 ? inferred.slice(0, 6) : ['Software Engineering', 'IT'];
}

function formatBenefits(benefits?: VnwBenefit[]): string | null {
  if (!benefits || benefits.length === 0) return null;
  const lines = benefits
    .map((b) => {
      const label = (b.benefitNameVI || b.benefitName || '').trim();
      const val = stripHtml(b.benefitValue);
      if (label && val) return `• ${label}: ${val}`;
      if (val) return `• ${val}`;
      if (label) return `• ${label}`;
      return '';
    })
    .filter(Boolean);

  return lines.length > 0 ? lines.join('\n') : null;
}

async function fetchVietnamWorksPage(
  query: string,
  page: number,
  hitsPerPage = 30,
): Promise<VnwJobItem[]> {
  const response = await fetch('https://ms.vietnamworks.com/job-search/v1.0/search', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent':
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36',
    },
    body: JSON.stringify({
      userId: 0,
      query,
      filter: [],
      ranges: [],
      order: [],
      hitsPerPage,
      page,
    }),
  });

  if (!response.ok) {
    throw new Error(`VietnamWorks API trả về mã lỗi HTTP ${response.status}`);
  }

  const json = (await response.json()) as VnwSearchResponse;
  return json.data ?? [];
}

async function main() {
  const limitArg = process.argv.find((arg) => arg.startsWith('--limit='));
  const targetLimit = limitArg ? Math.max(1, Number(limitArg.split('=')[1]) || 100) : 100;
  const shouldClean = process.argv.includes('--clean');

  console.log(
    `🌐 Bắt đầu crawl trực tiếp khoảng ${targetLimit} tin tuyển dụng IT thật từ VietnamWorks vào PostgreSQL...`,
  );

  // Tầng 1: Khử trùng lặp ngay trong bộ nhớ (In-Memory Deduplication)
  const companiesMap = new Map<string, CrawledCompany>();
  const companyNameSet = new Map<string, string>(); // normalizedName -> externalId
  const jobsMap = new Map<string, CrawledJob>();
  const jobKeySet = new Set<string>(); // `${companyExternalId}::${titleLower}`

  for (const query of IT_SEARCH_QUERIES) {
    if (jobsMap.size >= targetLimit) break;

    for (let page = 0; page < 2; page++) {
      if (jobsMap.size >= targetLimit) break;

      try {
        const items = await fetchVietnamWorksPage(query, page, 30);
        if (items.length === 0) break;

        for (const item of items) {
          if (jobsMap.size >= targetLimit) break;
          if (!item.jobId || !item.jobTitle || !item.companyName) continue;

          const isItFunction = item.jobFunction?.parentId === 5;
          const hasTechSkills = (item.skills?.length ?? 0) > 0;
          if (!isItFunction && !hasTechSkills) continue;

          const jobExternalId = `vnw-job-${item.jobId}`;
          if (jobsMap.has(jobExternalId)) continue;

          const cleanCompanyName = item.companyName.trim();
          const normalizedCompanyName = cleanCompanyName.toLowerCase();

          // Khử trùng công ty theo cả companyId lẫn tên công ty chuẩn hóa
          const rawCompanyExtId = `vnw-company-${item.companyId || normalizedCompanyName.replace(/[^a-z0-9]+/g, '-')}`;
          const companyExternalId = companyNameSet.get(normalizedCompanyName) ?? rawCompanyExtId;

          const cleanTitle = item.jobTitle.trim();
          const compositeJobKey = `${companyExternalId}::${cleanTitle.toLowerCase()}`;
          if (jobKeySet.has(compositeJobKey)) continue;

          const firstLoc = item.workingLocations?.[0];
          const city = (firstLoc?.cityNameVI || firstLoc?.cityName || 'Hà Nội').trim();
          const address = (firstLoc?.address || item.address || city).trim();
          const cleanCompanyDesc = stripHtml(item.companyProfile) || null;
          const industry =
            item.industriesV3?.[0]?.industryV3NameVI ||
            item.jobFunction?.parentNameVI ||
            'Công nghệ thông tin';

          if (!companiesMap.has(companyExternalId)) {
            companiesMap.set(companyExternalId, {
              externalId: companyExternalId,
              name: cleanCompanyName,
              description: cleanCompanyDesc,
              website: extractWebsite(cleanCompanyDesc, item.companyUrl),
              logoUrl: item.companyLogo?.trim() || null,
              address: address || null,
              industry,
              size: mapCompanySize(item),
            });
            companyNameSet.set(normalizedCompanyName, companyExternalId);
          }

          const salary = normalizeSalary(item);

          jobsMap.set(jobExternalId, {
            id: deterministicUuid(jobExternalId),
            externalId: jobExternalId,
            companyExternalId,
            companyName: cleanCompanyName,
            title: cleanTitle,
            description:
              stripHtml(item.jobDescription) ||
              `Tuyển dụng vị trí ${cleanTitle} tại ${cleanCompanyName}.`,
            requirements: stripHtml(item.jobRequirement) || null,
            benefits: formatBenefits(item.benefits),
            location: city,
            skills: extractSkills(item),
            salaryMin: salary.min,
            salaryMax: salary.max,
            jobType: mapJobType(item),
            level: mapJobLevel(item),
            deadline: item.expiredOn ? new Date(item.expiredOn) : null,
            createdAt: item.approvedOn
              ? new Date(item.approvedOn)
              : item.createdOn
                ? new Date(item.createdOn)
                : new Date(),
          });
          jobKeySet.add(compositeJobKey);
        }

        console.log(
          `  ✔ Từ khóa "${query}" (trang ${page + 1}): thu thập ${jobsMap.size}/${targetLimit} tin (${companiesMap.size} công ty)...`,
        );
      } catch (err) {
        console.warn(
          `  ⚠ Bỏ qua trang ${page + 1} của từ khóa "${query}":`,
          err instanceof Error ? err.message : err,
        );
      }
    }
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('Không được phép chạy script crawl-jobs trên môi trường production.');
  }

  if (shouldClean) {
    console.log(
      '🧹 Đang xóa các tin tuyển dụng chưa có đơn ứng tuyển và công ty trống (--clean)...',
    );
    await prisma.job.deleteMany({
      where: { applications: { none: {} } },
    });
    await prisma.company.deleteMany({
      where: { jobs: { none: {} } },
    });
  }

  const passwordHash = await argon2.hash('Password123!');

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

  for (const c of companiesMap.values()) {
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

    const safeSlug = c.externalId.toLowerCase().replace(/[^a-z0-9-]/g, '');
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
    select: { id: true, companyId: true, title: true },
  });
  const dbJobById = new Set<string>(existingJobs.map((j) => j.id));
  const dbJobByCompanyAndTitle = new Map<string, string>(
    existingJobs.map((j) => [`${j.companyId}::${j.title.trim().toLowerCase()}`, j.id]),
  );

  let createdJobsCount = 0;
  let updatedJobsCount = 0;
  const jobsArray = Array.from(jobsMap.values());

  for (let i = 0; i < jobsArray.length; i++) {
    const j = jobsArray[i];
    const companyId = externalToDbCompanyId.get(j.companyExternalId);
    if (!companyId) continue;

    const compositeKey = `${companyId}::${j.title.toLowerCase()}`;
    const matchedJobId = dbJobById.has(j.id) ? j.id : dbJobByCompanyAndTitle.get(compositeKey);

    if (matchedJobId) {
      // Tin đã tồn tại -> cập nhật thông tin mới nhất, giữ nguyên status hiện tại trong DB
      await prisma.job.update({
        where: { id: matchedJobId },
        data: {
          description: j.description,
          requirements: j.requirements,
          benefits: j.benefits,
          location: j.location,
          skills: j.skills,
          salaryMin: j.salaryMin,
          salaryMax: j.salaryMax,
          jobType: j.jobType,
          level: j.level,
          deadline: j.deadline,
        },
      });
      updatedJobsCount++;
    } else {
      // Tin mới hoàn toàn -> thêm mới (90% APPROVED, 10% PENDING để test duyệt tin)
      const initialStatus = i % 10 === 9 ? JobStatus.PENDING : JobStatus.APPROVED;
      await prisma.job.create({
        data: {
          id: j.id,
          companyId,
          title: j.title,
          description: j.description,
          requirements: j.requirements,
          benefits: j.benefits,
          location: j.location,
          skills: j.skills,
          salaryMin: j.salaryMin,
          salaryMax: j.salaryMax,
          jobType: j.jobType,
          level: j.level,
          status: initialStatus,
          approvedAt: initialStatus === JobStatus.APPROVED ? j.createdAt : null,
          deadline: j.deadline,
          createdAt: j.createdAt,
        },
      });
      dbJobById.add(j.id);
      dbJobByCompanyAndTitle.set(compositeKey, j.id);
      createdJobsCount++;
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

main()
  .catch((err) => {
    console.error('❌ Lỗi khi crawl dữ liệu:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
