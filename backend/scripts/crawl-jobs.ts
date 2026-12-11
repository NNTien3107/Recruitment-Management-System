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

interface TopDevCompany {
  id?: number;
  display_name?: string;
  image_logo?: string;
  website?: string;
  tagline?: string;
  num_employees?: string;
  industries_str?: string;
  detail_url?: string;
  addresses?: {
    address_short_region_list?: string;
    address_region_list?: string;
    full_addresses?: string[];
  };
}

interface TopDevSalary {
  min_filter?: number;
  max_filter?: number;
  is_negotiable?: string | number;
  currency?: string;
}

interface TopDevJobItem {
  id: number;
  title: string;
  content?: string;
  responsibilities?: string;
  requirements_arr?: Array<{ value?: string; label?: string } | string>;
  benefits?: Array<{ value?: string; name?: string } | string>;
  skills_arr?: string[];
  job_types_str?: string;
  job_levels_str?: string;
  salary?: TopDevSalary;
  company?: TopDevCompany;
  addresses?: {
    address_short_region_list?: string;
    address_region_list?: string;
    full_addresses?: string[];
  };
  published?: {
    date?: string;
  };
  expired_at?: string;
}

interface TopDevSearchResponse {
  data?: TopDevJobItem[];
}

interface RemotiveJobItem {
  id: number;
  title: string;
  company_name: string;
  company_logo?: string;
  category?: string;
  tags?: string[];
  job_type?: string;
  publication_date?: string;
  candidate_required_location?: string;
  salary?: string;
  description?: string;
  url?: string;
}

interface RemotiveResponse {
  jobs?: RemotiveJobItem[];
}

interface ArbeitnowJobItem {
  slug: string;
  company_name: string;
  title: string;
  description?: string;
  remote?: boolean;
  url?: string;
  tags?: string[];
  job_types?: string[];
  location?: string;
  created_at?: number;
}

interface ArbeitnowResponse {
  data?: ArbeitnowJobItem[];
}

type CrawlSource = 'vietnamworks' | 'topdev' | 'remotive' | 'arbeitnow';
const VALID_SOURCES: readonly CrawlSource[] = ['vietnamworks', 'topdev', 'remotive', 'arbeitnow'];

const TOPDEV_SEARCH_QUERIES = [
  'Backend',
  'Frontend',
  'Fullstack',
  'Software Engineer',
  'DevOps',
  'Mobile',
  'Data Engineer',
  'QA Tester',
  'NodeJS',
  'Java',
  'Python',
  'React',
];

const REMOTIVE_CATEGORIES = ['software-dev', 'devops', 'data', 'qa'];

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

const HTML_NAMED_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  ndash: '–',
  mdash: '—',
  bull: '•',
  aacute: 'á',
  agrave: 'à',
  acirc: 'â',
  atilde: 'ã',
  eacute: 'é',
  egrave: 'è',
  ecirc: 'ê',
  iacute: 'í',
  igrave: 'ì',
  oacute: 'ó',
  ograve: 'ò',
  ocirc: 'ô',
  otilde: 'õ',
  uacute: 'ú',
  ugrave: 'ù',
  yacute: 'ý',
  Aacute: 'Á',
  Agrave: 'À',
  Acirc: 'Â',
  Atilde: 'Ã',
  Eacute: 'É',
  Egrave: 'È',
  Ecirc: 'Ê',
  Iacute: 'Í',
  Igrave: 'Ì',
  Oacute: 'Ó',
  Ograve: 'Ò',
  Ocirc: 'Ô',
  Otilde: 'Õ',
  Uacute: 'Ú',
  Ugrave: 'Ù',
  Yacute: 'Ý',
};

function stripHtml(raw?: unknown): string {
  if (!raw) return '';
  if (Array.isArray(raw)) {
    return raw
      .map((item) => stripHtml(item))
      .filter(Boolean)
      .join('\n');
  }
  if (typeof raw !== 'string') {
    if (typeof raw === 'object' && 'value' in raw) {
      return stripHtml((raw as { value?: unknown }).value);
    }
    return '';
  }
  return raw
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*p\s*>/gi, '\n')
    .replace(/<\s*li[^>]*>/gi, '\n• ')
    .replace(/<\/\s*li\s*>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&([a-zA-Z]+);/g, (match, name: string) => HTML_NAMED_ENTITIES[name] ?? match)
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
  itOnlyFilter = false,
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
      filter: itOnlyFilter
        ? [{ field: 'jobFunction', value: '[{"parentId":5,"childrenIds":[-1]}]' }]
        : [],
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

function parseTopDevDate(raw?: string): Date {
  if (!raw) return new Date();
  const match = raw.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (match) {
    const [, dd, mm, yyyy] = match;
    const parsed = new Date(`${yyyy}-${mm}-${dd}T00:00:00Z`);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  const fallback = new Date(raw);
  return Number.isNaN(fallback.getTime()) ? new Date() : fallback;
}

function mapGenericJobType(title: string, typeText?: string): JobType {
  const combined = `${title} ${typeText || ''}`.toLowerCase();
  if (combined.includes('intern') || combined.includes('thực tập')) return JobType.INTERNSHIP;
  if (combined.includes('remote') || combined.includes('từ xa')) return JobType.REMOTE;
  if (
    combined.includes('part-time') ||
    combined.includes('part_time') ||
    combined.includes('part time')
  ) {
    return JobType.PART_TIME;
  }
  if (combined.includes('contract') || combined.includes('freelance')) return JobType.CONTRACT;
  return JobType.FULL_TIME;
}

function mapGenericJobLevel(title: string, levelText?: string): JobLevel {
  const combined = `${title} ${levelText || ''}`.toLowerCase();
  if (combined.includes('intern') || combined.includes('thực tập')) return JobLevel.INTERN;
  if (
    combined.includes('manager') ||
    combined.includes('director') ||
    combined.includes('head of') ||
    combined.includes('trưởng phòng') ||
    combined.includes('quản lý')
  ) {
    return JobLevel.MANAGER;
  }
  if (
    combined.includes('lead') ||
    combined.includes('principal') ||
    combined.includes('architect') ||
    combined.includes('trưởng nhóm')
  ) {
    return JobLevel.LEAD;
  }
  if (combined.includes('senior') || combined.includes('sr.')) return JobLevel.SENIOR;
  if (
    combined.includes('middle') ||
    combined.includes('mid-level') ||
    combined.includes('chuyên viên')
  ) {
    return JobLevel.MIDDLE;
  }
  if (combined.includes('fresher')) return JobLevel.FRESHER;
  return JobLevel.JUNIOR;
}

const MAX_REASONABLE_VND_SALARY = 500_000_000;

function sanitizeVndSalary(value: number | null): number | null {
  if (value === null || !Number.isFinite(value) || value <= 0) return null;
  const rounded = Math.round(value);
  if (rounded > MAX_REASONABLE_VND_SALARY) return null;
  return rounded;
}

function normalizeTopDevSalary(salary?: TopDevSalary): { min: number | null; max: number | null } {
  if (!salary) return { min: null, max: null };
  const isNegotiable = String(salary.is_negotiable ?? '0') === '1';
  const rawMin =
    typeof salary.min_filter === 'number' && salary.min_filter > 0 ? salary.min_filter : null;
  const rawMax =
    typeof salary.max_filter === 'number' && salary.max_filter > 0 ? salary.max_filter : null;
  if (isNegotiable && rawMin === null && rawMax === null) {
    return { min: null, max: null };
  }
  const currency = (salary.currency || 'VND').toUpperCase();
  const convert = (v: number | null): number | null => {
    if (v === null) return null;
    const scaled = currency === 'USD' && v < 500_000 ? v * USD_TO_VND : v;
    return sanitizeVndSalary(scaled);
  };
  const min = convert(rawMin);
  const max = convert(rawMax);
  if (min !== null && max !== null && min > max) {
    return { min: max, max: min };
  }
  return { min, max };
}

function formatTopDevList(
  items?: Array<{ value?: string; label?: string; name?: string } | string>,
): string | null {
  if (!items || items.length === 0) return null;
  const lines = items
    .map((entry) => {
      if (typeof entry === 'string') return stripHtml(entry);
      return stripHtml(entry.value || entry.label || entry.name || '');
    })
    .filter(Boolean)
    .map((line) => (line.startsWith('•') ? line : `• ${line}`));
  return lines.length > 0 ? lines.join('\n') : null;
}

async function fetchTopDevPage(
  page: number,
  pageSize: number,
  query?: string,
): Promise<{ items: TopDevJobItem[]; lastPage: number }> {
  const params = new URLSearchParams({
    'fields[job]':
      'id,title,salary,company,skills_arr,job_types_str,job_levels_str,addresses,published,requirements_arr,benefits,content,responsibilities,detail_url,expired_at',
    'fields[company]':
      'id,display_name,image_logo,tagline,num_employees,industries_str,addresses,website,detail_url',
    page: String(page),
    page_size: String(pageSize),
  });
  if (query) {
    params.set('q', query);
  }

  const response = await fetch(`https://api.topdev.vn/td/v2/jobs?${params.toString()}`, {
    headers: {
      Accept: 'application/json',
      'User-Agent':
        'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36',
    },
  });

  if (!response.ok) {
    throw new Error(`TopDev API trả về mã lỗi HTTP ${response.status}`);
  }

  const json = (await response.json()) as TopDevSearchResponse & {
    meta?: { last_page?: number };
  };
  return {
    items: json.data ?? [],
    lastPage: json.meta?.last_page ?? page,
  };
}

async function fetchRemotiveCategory(category: string, limit: number): Promise<RemotiveJobItem[]> {
  const params = new URLSearchParams({
    category,
    limit: String(limit),
  });

  const response = await fetch(`https://remotive.com/api/remote-jobs?${params.toString()}`, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'RMS-Job-Crawler/1.0',
    },
  });

  if (!response.ok) {
    throw new Error(`Remotive API trả về mã lỗi HTTP ${response.status}`);
  }

  const json = (await response.json()) as RemotiveResponse;
  return json.jobs ?? [];
}

async function fetchArbeitnowPage(page: number): Promise<ArbeitnowJobItem[]> {
  const response = await fetch(`https://www.arbeitnow.com/api/job-board-api?page=${page}`, {
    headers: {
      Accept: 'application/json',
      'User-Agent': 'RMS-Job-Crawler/1.0',
    },
  });

  if (!response.ok) {
    throw new Error(`Arbeitnow API trả về mã lỗi HTTP ${response.status}`);
  }

  const json = (await response.json()) as ArbeitnowResponse;
  return json.data ?? [];
}

function parseSourcesArg(): CrawlSource[] {
  const sourcesArg = process.argv.find((arg) => arg.startsWith('--sources='));
  if (!sourcesArg) return [...VALID_SOURCES];
  const requested = sourcesArg
    .slice('--sources='.length)
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s): s is CrawlSource => (VALID_SOURCES as readonly string[]).includes(s));
  return requested.length > 0 ? Array.from(new Set(requested)) : [...VALID_SOURCES];
}

async function main() {
  const limitArg = process.argv.find((arg) => arg.startsWith('--limit='));
  const targetLimit = limitArg ? Math.max(1, Number(limitArg.split('=')[1]) || 120) : 120;
  const shouldClean = process.argv.includes('--clean');
  const isDryRun = process.argv.includes('--dry-run');
  const sources = parseSourcesArg();

  console.log(
    `🌐 Bắt đầu crawl tối đa ${targetLimit} tin tuyển dụng IT từ [${sources.join(', ')}]${isDryRun ? ' (DRY RUN)' : ' vào PostgreSQL'}...`,
  );

  // Tầng 1: Khử trùng lặp ngay trong bộ nhớ (In-Memory Deduplication)
  const companiesMap = new Map<string, CrawledCompany>();
  const companyNameSet = new Map<string, string>(); // normalizedName -> externalId
  const jobsMap = new Map<string, CrawledJob>();
  const jobKeySet = new Set<string>(); // `${companyExternalId}::${titleLower}`
  const perSourceQuota = Math.ceil(targetLimit / sources.length);
  const sourceCounts: Record<CrawlSource, number> = {
    vietnamworks: 0,
    topdev: 0,
    remotive: 0,
    arbeitnow: 0,
  };

  // ==================== NGUỒN 1: VIETNAMWORKS ====================
  if (sources.includes('vietnamworks') && jobsMap.size < targetLimit) {
    const vnwTarget = Math.min(targetLimit, Math.max(perSourceQuota, 600));
    console.log(`\n📡 [VietnamWorks] Mục tiêu: tối đa ${vnwTarget} tin IT...`);
    for (let page = 0; page < 10; page++) {
      if (jobsMap.size >= vnwTarget) break;

      try {
        const items = await fetchVietnamWorksPage('', page, 100, true);
        if (items.length === 0) break;

        for (const item of items) {
          if (jobsMap.size >= vnwTarget) break;
          if (!item.jobId || !item.jobTitle || !item.companyName) continue;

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
          sourceCounts.vietnamworks++;
        }

        console.log(
          `  ✔ [VietnamWorks] trang ${page + 1}: ${sourceCounts.vietnamworks} tin (tổng ${jobsMap.size}/${targetLimit})`,
        );
      } catch (err) {
        console.warn(
          `  ⚠ [VietnamWorks] Bỏ qua trang ${page + 1}:`,
          err instanceof Error ? err.message : err,
        );
      }
    }
  }

  // ==================== NGUỒN 2: REMOTIVE (Remote IT) ====================
  if (sources.includes('remotive') && jobsMap.size < targetLimit) {
    const remotiveCap = Math.min(targetLimit, jobsMap.size + Math.min(perSourceQuota, 250));
    console.log(`\n📡 [Remotive] Mục tiêu: tối đa ${remotiveCap - jobsMap.size} tin Remote IT...`);
    for (const category of REMOTIVE_CATEGORIES) {
      if (jobsMap.size >= remotiveCap) break;

      try {
        const items = await fetchRemotiveCategory(category, 100);
        for (const item of items) {
          if (jobsMap.size >= remotiveCap) break;
          if (!item.id || !item.title || !item.company_name) continue;

          const jobExternalId = `remotive-job-${item.id}`;
          if (jobsMap.has(jobExternalId)) continue;

          const companyName = item.company_name.trim();
          const normalizedCompanyName = companyName.toLowerCase();
          const rawCompanyExtId = `remotive-company-${normalizedCompanyName.replace(/[^a-z0-9]+/g, '-')}`;
          const companyExternalId = companyNameSet.get(normalizedCompanyName) ?? rawCompanyExtId;

          const cleanTitle = item.title.trim();
          const compositeJobKey = `${companyExternalId}::${cleanTitle.toLowerCase()}`;
          if (jobKeySet.has(compositeJobKey)) continue;

          if (!companiesMap.has(companyExternalId)) {
            companiesMap.set(companyExternalId, {
              externalId: companyExternalId,
              name: companyName,
              description: null,
              website: extractWebsite(null, item.url),
              logoUrl: item.company_logo?.trim() || null,
              address: item.candidate_required_location?.trim() || 'Remote (Worldwide)',
              industry: item.category?.trim() || 'Software Development',
              size: null,
            });
            companyNameSet.set(normalizedCompanyName, companyExternalId);
          }

          const skills = (item.tags ?? [])
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 8);
          const createdAt = item.publication_date ? new Date(item.publication_date) : new Date();
          const defaultDeadline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

          jobsMap.set(jobExternalId, {
            id: deterministicUuid(jobExternalId),
            externalId: jobExternalId,
            companyExternalId,
            companyName,
            title: cleanTitle,
            description:
              stripHtml(item.description).slice(0, 4000) ||
              `Remote position ${cleanTitle} at ${companyName}.`,
            requirements: null,
            benefits: item.salary ? `• Mức lương tham khảo: ${item.salary}` : null,
            location: 'Remote',
            skills: skills.length > 0 ? skills : ['Remote', 'Software Development'],
            salaryMin: null,
            salaryMax: null,
            jobType: JobType.REMOTE,
            level: mapGenericJobLevel(cleanTitle),
            deadline: defaultDeadline,
            createdAt: Number.isNaN(createdAt.getTime()) ? new Date() : createdAt,
          });
          jobKeySet.add(compositeJobKey);
          sourceCounts.remotive++;
        }

        console.log(
          `  ✔ [Remotive] "${category}": ${sourceCounts.remotive} tin (tổng ${jobsMap.size}/${targetLimit})`,
        );
      } catch (err) {
        console.warn(
          `  ⚠ [Remotive] Bỏ qua danh mục "${category}":`,
          err instanceof Error ? err.message : err,
        );
      }
    }
  }

  // ==================== NGUỒN 3: TOPDEV (phân trang page_size=50) ====================
  if (sources.includes('topdev') && jobsMap.size < targetLimit) {
    const remaining = targetLimit - jobsMap.size;
    console.log(`\n📡 [TopDev] Mục tiêu: ${remaining} tin (page_size=50)...`);
    const CONCURRENCY = 5;
    let currentPage = 1;
    let maxPages = 200;
    let emptyGrowthBatches = 0;

    while (jobsMap.size < targetLimit && currentPage <= maxPages) {
      const sizeBeforeBatch = jobsMap.size;
      const batchPages: number[] = [];
      for (let i = 0; i < CONCURRENCY && currentPage + i <= maxPages; i++) {
        batchPages.push(currentPage + i);
      }

      const results = await Promise.all(
        batchPages.map(async (p) => {
          try {
            return await fetchTopDevPage(p, 50);
          } catch (err) {
            console.warn(
              `  ⚠ [TopDev] Bỏ qua trang ${p}:`,
              err instanceof Error ? err.message : err,
            );
            return { items: [] as TopDevJobItem[], lastPage: maxPages };
          }
        }),
      );

      let batchHadAny = false;
      for (const res of results) {
        if (res.lastPage > 0 && res.lastPage < maxPages) {
          maxPages = res.lastPage;
        }
        if (res.items.length > 0) batchHadAny = true;

        for (const item of res.items) {
          if (jobsMap.size >= targetLimit) break;
          const companyName = item.company?.display_name?.trim();
          if (!item.id || !item.title || !companyName) continue;

          const jobExternalId = `topdev-job-${item.id}`;
          if (jobsMap.has(jobExternalId)) continue;

          const normalizedCompanyName = companyName.toLowerCase();
          const rawCompanyExtId = `topdev-company-${item.company?.id || normalizedCompanyName.replace(/[^a-z0-9]+/g, '-')}`;
          const companyExternalId = companyNameSet.get(normalizedCompanyName) ?? rawCompanyExtId;

          const cleanTitle = item.title.trim();
          const compositeJobKey = `${companyExternalId}::${cleanTitle.toLowerCase()}`;
          if (jobKeySet.has(compositeJobKey)) continue;

          const city = (
            item.addresses?.address_short_region_list ||
            item.addresses?.address_region_list ||
            item.company?.addresses?.address_short_region_list ||
            'Hồ Chí Minh'
          )
            .split(',')[0]
            .trim();
          const address =
            item.addresses?.full_addresses?.[0] ||
            item.company?.addresses?.full_addresses?.[0] ||
            city;

          if (!companiesMap.has(companyExternalId)) {
            const numEmp = item.company?.num_employees?.trim();
            companiesMap.set(companyExternalId, {
              externalId: companyExternalId,
              name: companyName,
              description: stripHtml(item.company?.tagline) || null,
              website: extractWebsite(null, item.company?.website || item.company?.detail_url),
              logoUrl: item.company?.image_logo?.trim() || null,
              address: address || null,
              industry: item.company?.industries_str?.trim() || 'Công nghệ thông tin',
              size: numEmp ? `${numEmp} nhân viên` : null,
            });
            companyNameSet.set(normalizedCompanyName, companyExternalId);
          }

          const salary = normalizeTopDevSalary(item.salary);
          const skills = (item.skills_arr ?? [])
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 8);
          const description =
            stripHtml(item.responsibilities) ||
            stripHtml(item.content) ||
            `Tuyển dụng vị trí ${cleanTitle} tại ${companyName}.`;
          const defaultDeadline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

          jobsMap.set(jobExternalId, {
            id: deterministicUuid(jobExternalId),
            externalId: jobExternalId,
            companyExternalId,
            companyName,
            title: cleanTitle,
            description,
            requirements: formatTopDevList(item.requirements_arr),
            benefits: formatTopDevList(item.benefits),
            location: city || 'Hồ Chí Minh',
            skills: skills.length > 0 ? skills : ['Software Engineering'],
            salaryMin: salary.min,
            salaryMax: salary.max,
            jobType: mapGenericJobType(cleanTitle, item.job_types_str),
            level: mapGenericJobLevel(cleanTitle, item.job_levels_str),
            deadline: item.expired_at ? new Date(item.expired_at) : defaultDeadline,
            createdAt: parseTopDevDate(item.published?.date),
          });
          jobKeySet.add(compositeJobKey);
          sourceCounts.topdev++;
        }
      }

      console.log(
        `  ✔ [TopDev] trang ${batchPages[0]}..${batchPages[batchPages.length - 1]}: ${sourceCounts.topdev} tin (tổng ${jobsMap.size}/${targetLimit})`,
      );

      if (jobsMap.size === sizeBeforeBatch) {
        emptyGrowthBatches++;
      } else {
        emptyGrowthBatches = 0;
      }
      if (!batchHadAny || emptyGrowthBatches >= 2) break;
      currentPage += CONCURRENCY;
    }
  }

  // ==================== NGUỒN 4: ARBEITNOW (Tech Jobs quốc tế / Remote) ====================
  if (sources.includes('arbeitnow') && jobsMap.size < targetLimit) {
    console.log(`\n📡 [Arbeitnow] Mục tiêu: ${targetLimit - jobsMap.size} tin...`);
    let page = 1;
    let emptyGrowthPages = 0;
    while (jobsMap.size < targetLimit && page <= 30) {
      const sizeBeforePage = jobsMap.size;
      try {
        const items = await fetchArbeitnowPage(page);
        if (items.length === 0) break;

        for (const item of items) {
          if (jobsMap.size >= targetLimit) break;
          if (!item.slug || !item.title || !item.company_name) continue;

          const jobExternalId = `arbeitnow-job-${item.slug}`;
          if (jobsMap.has(jobExternalId)) continue;

          const companyName = item.company_name.trim();
          const normalizedCompanyName = companyName.toLowerCase();
          const rawCompanyExtId = `arbeitnow-company-${normalizedCompanyName.replace(/[^a-z0-9]+/g, '-')}`;
          const companyExternalId = companyNameSet.get(normalizedCompanyName) ?? rawCompanyExtId;

          const cleanTitle = item.title.trim();
          const compositeJobKey = `${companyExternalId}::${cleanTitle.toLowerCase()}`;
          if (jobKeySet.has(compositeJobKey)) continue;

          if (!companiesMap.has(companyExternalId)) {
            companiesMap.set(companyExternalId, {
              externalId: companyExternalId,
              name: companyName,
              description: null,
              website: extractWebsite(null, item.url),
              logoUrl: null,
              address: item.location?.trim() || (item.remote ? 'Remote' : null),
              industry: 'Công nghệ thông tin',
              size: null,
            });
            companyNameSet.set(normalizedCompanyName, companyExternalId);
          }

          const skills = (item.tags ?? [])
            .map((s) => s.trim())
            .filter(Boolean)
            .slice(0, 8);
          const createdAt =
            typeof item.created_at === 'number' && item.created_at > 0
              ? new Date(item.created_at * 1000)
              : new Date();
          const defaultDeadline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
          const jobType = item.remote
            ? JobType.REMOTE
            : mapGenericJobType(cleanTitle, (item.job_types ?? []).join(' '));

          jobsMap.set(jobExternalId, {
            id: deterministicUuid(jobExternalId),
            externalId: jobExternalId,
            companyExternalId,
            companyName,
            title: cleanTitle,
            description:
              stripHtml(item.description).slice(0, 4000) ||
              `Position ${cleanTitle} at ${companyName}.`,
            requirements: null,
            benefits: null,
            location: item.remote ? 'Remote' : item.location?.trim() || 'Remote',
            skills: skills.length > 0 ? skills : ['Technology'],
            salaryMin: null,
            salaryMax: null,
            jobType,
            level: mapGenericJobLevel(cleanTitle),
            deadline: defaultDeadline,
            createdAt: Number.isNaN(createdAt.getTime()) ? new Date() : createdAt,
          });
          jobKeySet.add(compositeJobKey);
          sourceCounts.arbeitnow++;
        }

        console.log(
          `  ✔ [Arbeitnow] trang ${page}: ${sourceCounts.arbeitnow} tin (tổng ${jobsMap.size}/${targetLimit})`,
        );
      } catch (err) {
        console.warn(
          `  ⚠ [Arbeitnow] Bỏ qua trang ${page}:`,
          err instanceof Error ? err.message : err,
        );
        break;
      }

      if (jobsMap.size === sizeBeforePage) {
        emptyGrowthPages++;
      } else {
        emptyGrowthPages = 0;
      }
      if (emptyGrowthPages >= 2) break;
      page++;
    }
  }

  console.log(
    `\n📊 Tổng hợp đã crawl: ${jobsMap.size} tin / ${companiesMap.size} công ty (VietnamWorks: ${sourceCounts.vietnamworks}, TopDev: ${sourceCounts.topdev}, Remotive: ${sourceCounts.remotive}, Arbeitnow: ${sourceCounts.arbeitnow})`,
  );

  if (isDryRun) {
    console.log('🧪 Chế độ --dry-run đang bật, bỏ qua ghi dữ liệu vào PostgreSQL.');
    return;
  }

  if (shouldClean) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Không cho phép chạy cờ --clean trên môi trường production (BR-05)');
    }
    console.log('🧹 Đang xóa tin tuyển dụng chưa có đơn ứng tuyển và công ty trống (--clean)...');
    await prisma.job.deleteMany({ where: { applications: { none: {} } } });
    await prisma.company.deleteMany({ where: { jobs: { none: {} } } });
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
    select: { id: true, companyId: true, title: true },
  });
  const dbJobById = new Set<string>(existingJobs.map((j) => j.id));
  const dbJobByCompanyAndTitle = new Map<string, string>(
    existingJobs.map((j) => [`${j.companyId}::${j.title.trim().toLowerCase()}`, j.id]),
  );

  let createdJobsCount = 0;
  let updatedJobsCount = 0;
  const jobsArray = Array.from(jobsMap.values());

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
      jobsToUpdate.push({ id: matchedJobId, job: j });
    } else {
      // Tin mới hoàn toàn -> thêm mới (90% APPROVED, 10% PENDING để test duyệt tin)
      const initialStatus = i % 10 === 9 ? JobStatus.PENDING : JobStatus.APPROVED;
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

  // Cập nhật tin đã tồn tại theo từng lô song song 20 bản ghi
  const UPDATE_CONCURRENCY = 20;
  for (let i = 0; i < jobsToUpdate.length; i += UPDATE_CONCURRENCY) {
    const chunk = jobsToUpdate.slice(i, i + UPDATE_CONCURRENCY);
    await Promise.all(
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
    updatedJobsCount += chunk.length;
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
