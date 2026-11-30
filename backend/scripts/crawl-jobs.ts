import * as fs from 'fs';
import * as path from 'path';

type JobType = 'FULL_TIME' | 'PART_TIME' | 'INTERNSHIP' | 'CONTRACT' | 'REMOTE';
type JobLevel = 'INTERN' | 'FRESHER' | 'JUNIOR' | 'MIDDLE' | 'SENIOR' | 'LEAD' | 'MANAGER';
type JobStatus = 'DRAFT' | 'PENDING' | 'APPROVED' | 'REJECTED' | 'CLOSED';

export interface CrawledCompany {
  externalId: string;
  name: string;
  description: string | null;
  website: string | null;
  logoUrl: string | null;
  address: string | null;
  industry: string | null;
  size: string | null;
  source: string;
}

export interface CrawledJob {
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
  salaryRaw: string;
  jobType: JobType;
  level: JobLevel;
  status: JobStatus;
  deadline: string | null;
  createdAt: string;
  source: string;
  sourceUrl: string;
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
    return 'INTERNSHIP';
  }
  if (titleLower.includes('remote') || titleLower.includes('từ xa')) {
    return 'REMOTE';
  }
  if (
    titleLower.includes('part-time') ||
    titleLower.includes('part time') ||
    item.typeWorkingId === 2
  ) {
    return 'PART_TIME';
  }
  if (
    titleLower.includes('contract') ||
    titleLower.includes('freelance') ||
    item.typeWorkingId === 3
  ) {
    return 'CONTRACT';
  }
  return 'FULL_TIME';
}

function mapJobLevel(item: VnwJobItem): JobLevel {
  const titleLower = (item.jobTitle || '').toLowerCase();
  const levelLower = `${item.jobLevel || ''} ${item.jobLevelVI || ''}`.toLowerCase();

  if (
    titleLower.includes('intern') ||
    titleLower.includes('thực tập') ||
    levelLower.includes('intern')
  ) {
    return 'INTERN';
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
    return 'MANAGER';
  }
  if (
    titleLower.includes('lead') ||
    titleLower.includes('principal') ||
    titleLower.includes('architect') ||
    titleLower.includes('trưởng nhóm')
  ) {
    return 'LEAD';
  }
  if (
    titleLower.includes('senior') ||
    titleLower.includes('sr.') ||
    (item.yearsOfExperience ?? 0) >= 4
  ) {
    return 'SENIOR';
  }
  if (
    titleLower.includes('middle') ||
    titleLower.includes('mid') ||
    (item.yearsOfExperience ?? 0) >= 2
  ) {
    return 'MIDDLE';
  }
  if (
    titleLower.includes('fresher') ||
    levelLower.includes('fresher') ||
    levelLower.includes('mới tốt nghiệp')
  ) {
    return 'FRESHER';
  }
  return 'JUNIOR';
}

function normalizeSalary(item: VnwJobItem): {
  min: number | null;
  max: number | null;
  raw: string;
} {
  const raw = item.prettySalary?.trim() || 'Thỏa thuận';
  const currency = (item.salaryCurrency || 'VND').toUpperCase();
  const rawMin = item.salaryMin ?? 0;
  const rawMax = item.salaryMax ?? 0;

  if (rawMin <= 0 && rawMax <= 0) {
    return { min: null, max: null, raw };
  }

  const toVnd = (val: number): number | null => {
    if (val <= 0) return null;
    // Nếu tiền tệ là USD hoặc giá trị nhỏ (< 50.000) thì quy đổi sang VND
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

  return { min, max, raw };
}

function extractSkills(item: VnwJobItem): string[] {
  const fromApi = (item.skills ?? [])
    .map((s) => (s.skillName || '').trim())
    .filter((s) => s.length > 0 && s.length <= 60);

  const unique = Array.from(new Set(fromApi));
  if (unique.length > 0) {
    return unique.slice(0, 10);
  }

  // Fallback suy luận kỹ năng từ tiêu đề nếu tin không gắn tag sẵn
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

  console.log(`🌐 Bắt đầu crawl khoảng ${targetLimit} tin tuyển dụng IT thật từ VietnamWorks...`);

  const companiesMap = new Map<string, CrawledCompany>();
  const jobsMap = new Map<string, CrawledJob>();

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

          // Chỉ lấy các tin thuộc nhóm ngành CNTT / Phần mềm (parentId = 5) hoặc có từ khóa kỹ thuật
          const isItFunction = item.jobFunction?.parentId === 5;
          const hasTechSkills = (item.skills?.length ?? 0) > 0;
          if (!isItFunction && !hasTechSkills) continue;

          const jobExternalId = `vnw-job-${item.jobId}`;
          if (jobsMap.has(jobExternalId)) continue;

          const companyExternalId = `vnw-company-${item.companyId || item.companyName.toLowerCase().replace(/\s+/g, '-')}`;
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
              name: item.companyName.trim(),
              description: cleanCompanyDesc,
              website: extractWebsite(cleanCompanyDesc, item.companyUrl),
              logoUrl: item.companyLogo?.trim() || null,
              address: address || null,
              industry,
              size: mapCompanySize(item),
              source: 'VietnamWorks',
            });
          }

          const description =
            stripHtml(item.jobDescription) ||
            `Tuyển dụng vị trí ${item.jobTitle.trim()} tại ${item.companyName.trim()}.`;
          const requirements = stripHtml(item.jobRequirement) || null;
          const benefits = formatBenefits(item.benefits);
          const salary = normalizeSalary(item);

          jobsMap.set(jobExternalId, {
            externalId: jobExternalId,
            companyExternalId,
            companyName: item.companyName.trim(),
            title: item.jobTitle.trim(),
            description,
            requirements,
            benefits,
            location: city,
            skills: extractSkills(item),
            salaryMin: salary.min,
            salaryMax: salary.max,
            salaryRaw: salary.raw,
            jobType: mapJobType(item),
            level: mapJobLevel(item),
            status: 'APPROVED',
            deadline: item.expiredOn ? new Date(item.expiredOn).toISOString() : null,
            createdAt: item.approvedOn
              ? new Date(item.approvedOn).toISOString()
              : item.createdOn
                ? new Date(item.createdOn).toISOString()
                : new Date().toISOString(),
            source: 'VietnamWorks',
            sourceUrl: item.jobUrl || 'https://www.vietnamworks.com',
          });
        }

        console.log(
          `  ✔ Từ khóa "${query}" (trang ${page + 1}): đã thu thập ${jobsMap.size}/${targetLimit} tin (${companiesMap.size} công ty)...`,
        );
      } catch (err) {
        console.warn(
          `  ⚠ Bỏ qua trang ${page + 1} của từ khóa "${query}":`,
          err instanceof Error ? err.message : err,
        );
      }
    }
  }

  const outDir = path.resolve(__dirname, '../../data');
  fs.mkdirSync(outDir, { recursive: true });

  const companies = Array.from(companiesMap.values());
  const jobs = Array.from(jobsMap.values());

  const companiesPath = path.join(outDir, 'companies.json');
  const jobsPath = path.join(outDir, 'jobs.json');

  fs.writeFileSync(companiesPath, JSON.stringify(companies, null, 2), 'utf-8');
  fs.writeFileSync(jobsPath, JSON.stringify(jobs, null, 2), 'utf-8');

  console.log('\n🎉 Hoàn tất crawl dữ liệu thật!');
  console.log(`📁 Số lượng công ty: ${companies.length} -> ${companiesPath}`);
  console.log(`📁 Số lượng tin tuyển dụng IT: ${jobs.length} -> ${jobsPath}`);
}

void main();
