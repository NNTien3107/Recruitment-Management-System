import { JobLevel, JobType } from '@prisma/client';
import {
  evaluateJobQuality,
  isLikelyVietnamese,
  looksTruncated,
  splitDescriptionAndRequirements,
} from '../content-quality';
import { fetchWithRetry, runWithConcurrency } from '../http-client';
import {
  DEFAULT_USER_AGENT,
  deterministicUuid,
  extractWebsite,
  stripHtml,
  USD_TO_VND,
} from '../normalizers';
import { extractVietnamWorksDetailFromHtml, VietnamWorksDetailExtract } from '../rsc-parser';
import { CrawlStore } from '../types';

interface VnwSkill {
  skillId?: number;
  skillName?: string;
}

export interface VnwBenefit {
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

function mapVnwJobType(item: VnwJobItem): JobType {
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

function mapVnwJobLevel(item: VnwJobItem): JobLevel {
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

function normalizeVnwSalary(item: VnwJobItem): { min: number | null; max: number | null } {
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

function extractVnwSkills(item: VnwJobItem, fullRequirementText: string): string[] {
  const fromApi = (item.skills ?? [])
    .map((s) => (s.skillName || '').trim())
    .filter((s) => s.length > 0 && s.length <= 60);

  const unique = Array.from(new Set(fromApi));
  if (unique.length > 0) {
    return unique.slice(0, 10);
  }

  const text = `${item.jobTitle} ${fullRequirementText}`.toLowerCase();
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
  if (inferred.length > 0) {
    return inferred.slice(0, 6);
  }
  const fallbackTag =
    item.industriesV3?.[0]?.industryV3NameVI?.trim() ||
    item.jobFunction?.parentNameVI?.trim() ||
    'Công nghệ thông tin';
  return [fallbackTag];
}

/**
 * Định dạng danh sách phúc lợi khớp ngôn ngữ giữa nhãn và nội dung
 * (tránh lỗi ghép nhãn tiếng Việt "• Thưởng:" với nội dung tiếng Anh "Bonus").
 */
export function formatVnwBenefits(
  benefits?: VnwBenefit[],
  fallbackIsVietnamese = true,
): string | null {
  if (!benefits || benefits.length === 0) return null;

  const lines = benefits
    .map((b) => {
      const val = stripHtml(b.benefitValue);
      const hasLatinLetters = /[a-zA-Z]/.test(val);
      const useVietnameseLabel =
        isLikelyVietnamese(val) || (!hasLatinLetters && fallbackIsVietnamese);
      const label = (
        useVietnameseLabel
          ? b.benefitNameVI || b.benefitName || ''
          : b.benefitName || b.benefitNameVI || ''
      ).trim();

      if (label && val) return `• ${label}: ${val}`;
      if (val) return `• ${val}`;
      if (label) return `• ${label}`;
      return '';
    })
    .filter(Boolean);

  return lines.length > 0 ? lines.join('\n') : null;
}

async function fetchVietnamWorksItPage(page: number, hitsPerPage = 50): Promise<VnwJobItem[]> {
  const response = await fetchWithRetry(
    'https://ms.vietnamworks.com/job-search/v1.0/search',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': DEFAULT_USER_AGENT,
      },
      body: JSON.stringify({
        userId: 0,
        query: '',
        filter: [{ field: 'jobFunction', value: '[{"parentId":5,"childrenIds":[-1]}]' }],
        ranges: [],
        order: [],
        hitsPerPage,
        page,
      }),
    },
    { retries: 2, baseDelayMs: 600, timeoutMs: 15000 },
  );

  if (!response.ok) {
    throw new Error(`VietnamWorks API trả về mã lỗi HTTP ${response.status}`);
  }

  const json = (await response.json()) as VnwSearchResponse;
  return json.data ?? [];
}

async function fetchVietnamWorksDetail(jobUrl?: string): Promise<VietnamWorksDetailExtract | null> {
  if (!jobUrl) return null;
  try {
    const parsed = new URL(jobUrl);
    const isAllowedHost =
      parsed.hostname === 'vietnamworks.com' || parsed.hostname.endsWith('.vietnamworks.com');
    if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !isAllowedHost) {
      return null;
    }
  } catch {
    return null;
  }

  try {
    const response = await fetchWithRetry(
      jobUrl,
      {
        headers: {
          Accept: 'text/html,application/xhtml+xml',
          'User-Agent': DEFAULT_USER_AGENT,
        },
      },
      { retries: 2, baseDelayMs: 500, timeoutMs: 15000 },
    );

    if (!response.ok) return null;
    const html = await response.text();
    return extractVietnamWorksDetailFromHtml(html);
  } catch {
    return null;
  }
}

function pickBestNonTruncatedText(
  detailRaw?: string | null,
  searchRaw?: string | null,
): string | null {
  const detailText = stripHtml(detailRaw);
  const searchText = stripHtml(searchRaw);

  if (detailText && !looksTruncated(detailText)) {
    return detailText;
  }
  if (searchText && !looksTruncated(searchText)) {
    return searchText;
  }
  return detailText.length >= searchText.length ? detailText || null : searchText || null;
}

async function ingestVietnamWorksItemsWithDetails(
  store: CrawlStore,
  items: VnwJobItem[],
  targetLimit: number,
): Promise<void> {
  const remainingSlots = targetLimit - store.totalJobs;
  if (remainingSlots <= 0) return;

  // Chỉ fetch trang chi tiết cho những tin hợp lệ và chưa bị trùng
  const candidates: Array<{
    item: VnwJobItem;
    jobExternalId: string;
    companyExternalId: string;
    cleanCompanyName: string;
    cleanTitle: string;
  }> = [];

  for (const item of items) {
    if (!item.jobId || !item.jobTitle || !item.companyName) continue;

    const jobExternalId = `vnw-job-${item.jobId}`;
    const cleanCompanyName = item.companyName.trim();
    const normalizedCompanyName = cleanCompanyName.toLowerCase();
    const rawCompanyExtId = `vnw-company-${item.companyId || normalizedCompanyName.replace(/[^a-z0-9]+/g, '-')}`;
    const companyExternalId = store.resolveCompanyExternalId(cleanCompanyName, rawCompanyExtId);
    const cleanTitle = item.jobTitle.trim();

    if (store.hasJob(jobExternalId, companyExternalId, cleanTitle)) continue;

    candidates.push({
      item,
      jobExternalId,
      companyExternalId,
      cleanCompanyName,
      cleanTitle,
    });
  }

  if (candidates.length === 0) return;

  // Fetch thừa nhẹ để bù trường hợp một số tin bị loại ở Quality Gate
  const batchToFetch = candidates.slice(0, Math.min(candidates.length, remainingSlots + 15));

  const details = await runWithConcurrency(
    batchToFetch,
    6,
    async (entry) => fetchVietnamWorksDetail(entry.item.jobUrl),
    80,
  );

  for (let i = 0; i < batchToFetch.length; i++) {
    if (store.totalJobs >= targetLimit) break;

    const { item, jobExternalId, companyExternalId, cleanCompanyName, cleanTitle } =
      batchToFetch[i];
    const detail = details[i];

    const rawDesc = pickBestNonTruncatedText(detail?.jobDescription, item.jobDescription) || '';
    const rawReq = pickBestNonTruncatedText(detail?.jobRequirement, item.jobRequirement);
    const { description, requirements } = splitDescriptionAndRequirements(rawDesc, rawReq);

    const quality = evaluateJobQuality({ description, requirements });
    if (!quality.ok) {
      store.recordSkip(`vnw:${quality.reason}`);
      continue;
    }

    const firstLoc = item.workingLocations?.[0];
    const city = (firstLoc?.cityNameVI || firstLoc?.cityName || 'Hà Nội').trim();
    const address = (firstLoc?.address || item.address || city).trim();
    const rawCompanyProfile = pickBestNonTruncatedText(detail?.companyProfile, item.companyProfile);
    const cleanCompanyDesc =
      rawCompanyProfile && !looksTruncated(rawCompanyProfile) ? rawCompanyProfile : null;
    const industry =
      item.industriesV3?.[0]?.industryV3NameVI ||
      item.jobFunction?.parentNameVI ||
      'Công nghệ thông tin';

    store.registerCompany({
      externalId: companyExternalId,
      name: cleanCompanyName,
      description: cleanCompanyDesc,
      website: extractWebsite(cleanCompanyDesc, item.companyUrl),
      logoUrl:
        item.companyLogo && /^https?:\/\//i.test(item.companyLogo.trim())
          ? item.companyLogo.trim()
          : null,
      address: address || null,
      industry,
      size: mapCompanySize(item),
    });

    const salary = normalizeVnwSalary(item);
    const jobIsVietnamese = isLikelyVietnamese(`${cleanTitle} ${description}`);

    store.addJob('vietnamworks', {
      id: deterministicUuid(jobExternalId),
      externalId: jobExternalId,
      companyExternalId,
      companyName: cleanCompanyName,
      title: cleanTitle,
      description,
      requirements,
      benefits: formatVnwBenefits(item.benefits, jobIsVietnamese),
      location: city,
      skills: extractVnwSkills(item, requirements || description),
      salaryMin: salary.min,
      salaryMax: salary.max,
      jobType: mapVnwJobType(item),
      level: mapVnwJobLevel(item),
      deadline:
        item.expiredOn && !Number.isNaN(new Date(item.expiredOn).getTime())
          ? new Date(item.expiredOn)
          : null,
      createdAt:
        item.approvedOn && !Number.isNaN(new Date(item.approvedOn).getTime())
          ? new Date(item.approvedOn)
          : item.createdOn && !Number.isNaN(new Date(item.createdOn).getTime())
            ? new Date(item.createdOn)
            : new Date(),
    });
  }
}

export async function crawlVietnamWorks(store: CrawlStore, targetLimit: number): Promise<void> {
  const remaining = targetLimit - store.totalJobs;
  console.log(
    `\n📡 [VietnamWorks - IT] Mục tiêu: tối đa ${remaining} tin IT đầy đủ nội dung (fetch trang chi tiết)...`,
  );

  const MAX_PAGES = 15;
  let emptyGrowthPages = 0;

  for (let page = 0; page < MAX_PAGES; page++) {
    if (store.totalJobs >= targetLimit) break;
    const sizeBefore = store.totalJobs;

    try {
      const items = await fetchVietnamWorksItPage(page, 50);
      if (items.length === 0) break;

      await ingestVietnamWorksItemsWithDetails(store, items, targetLimit);

      console.log(
        `  ✔ [VietnamWorks - IT] trang ${page + 1}: ${store.sourceCounts.vietnamworks} tin đạt chuẩn (tổng ${store.totalJobs}/${targetLimit})`,
      );
    } catch (err) {
      console.warn(
        `  ⚠ [VietnamWorks - IT] Bỏ qua trang ${page + 1}:`,
        err instanceof Error ? err.message : err,
      );
      break;
    }

    if (store.totalJobs === sizeBefore) {
      emptyGrowthPages++;
    } else {
      emptyGrowthPages = 0;
    }
    if (emptyGrowthPages >= 2) break;
  }
}
