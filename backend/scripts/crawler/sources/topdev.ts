import {
  evaluateJobQuality,
  isItJob,
  looksTruncated,
  splitDescriptionAndRequirements,
} from '../content-quality';
import { fetchWithRetry, runWithConcurrency } from '../http-client';
import {
  DEFAULT_USER_AGENT,
  deterministicUuid,
  extractWebsite,
  mapGenericJobLevel,
  mapGenericJobType,
  sanitizeVndSalary,
  stripHtml,
  USD_TO_VND,
} from '../normalizers';
import { CrawlStore } from '../types';

interface TopDevCompany {
  id?: number;
  display_name?: string;
  image_logo?: string;
  website?: string;
  tagline?: string;
  description?: string;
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
  requirements?: string;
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
  detail_url?: string;
}

interface TopDevSearchResponse {
  data?: TopDevJobItem[];
  meta?: {
    last_page?: number;
  };
}

interface TopDevDetailResponse {
  data?: TopDevJobItem;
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
): Promise<{ items: TopDevJobItem[]; lastPage: number }> {
  const params = new URLSearchParams({
    'fields[job]':
      'id,title,salary,company,skills_arr,job_types_str,job_levels_str,addresses,published,requirements,requirements_arr,benefits,content,responsibilities,detail_url,expired_at',
    'fields[company]':
      'id,display_name,image_logo,tagline,description,num_employees,industries_str,addresses,website,detail_url',
    page: String(page),
    page_size: String(pageSize),
  });

  const response = await fetchWithRetry(
    `https://api.topdev.vn/td/v2/jobs?${params.toString()}`,
    {
      headers: {
        Accept: 'application/json',
        'User-Agent': DEFAULT_USER_AGENT,
      },
    },
    { retries: 2, baseDelayMs: 500, timeoutMs: 10000 },
  );

  if (!response.ok) {
    throw new Error(`TopDev API trả về mã lỗi HTTP ${response.status}`);
  }

  const json = (await response.json()) as TopDevSearchResponse;
  return {
    items: json.data ?? [],
    lastPage: json.meta?.last_page ?? page,
  };
}

async function fetchTopDevDetail(jobId: number): Promise<TopDevJobItem | null> {
  try {
    const response = await fetchWithRetry(
      `https://api.topdev.vn/td/v2/jobs/${jobId}`,
      {
        headers: {
          Accept: 'application/json',
          'User-Agent': DEFAULT_USER_AGENT,
        },
      },
      { retries: 1, baseDelayMs: 400, timeoutMs: 10000 },
    );

    if (!response.ok) return null;
    const json = (await response.json()) as TopDevDetailResponse;
    return json.data ?? null;
  } catch {
    return null;
  }
}

function mergeTopDevDescription(item: TopDevJobItem, detail: TopDevJobItem | null): string {
  const resp = stripHtml(detail?.responsibilities || item.responsibilities);
  const content = stripHtml(detail?.content || item.content);
  if (
    resp &&
    content &&
    !content.includes(resp.slice(0, 60)) &&
    !resp.includes(content.slice(0, 60))
  ) {
    return `${resp}\n\n${content}`;
  }
  return resp.length >= content.length ? resp : content;
}

function mergeTopDevRequirements(item: TopDevJobItem, detail: TopDevJobItem | null): string | null {
  const fromDetailArr = formatTopDevList(detail?.requirements_arr);
  if (fromDetailArr) return fromDetailArr;
  const fromDetailStr = stripHtml(detail?.requirements);
  if (fromDetailStr) return fromDetailStr;
  const fromListArr = formatTopDevList(item.requirements_arr);
  if (fromListArr) return fromListArr;
  return stripHtml(item.requirements) || null;
}

export async function crawlTopDev(store: CrawlStore, targetLimit: number): Promise<void> {
  const remaining = targetLimit - store.totalJobs;
  console.log(`\n📡 [TopDev - IT] Mục tiêu: tối đa ${remaining} tin IT đầy đủ nội dung...`);

  // Kiểm tra nhanh trang đầu: nếu TopDev đang bảo trì (502/503) thì bỏ qua an toàn
  let firstPage: { items: TopDevJobItem[]; lastPage: number };
  try {
    firstPage = await fetchTopDevPage(1, 50);
  } catch (err) {
    console.warn(
      `  ⚠ [TopDev] Nguồn hiện không khả dụng (${err instanceof Error ? err.message : err}) — bỏ qua để chuyển sang nguồn còn lại.`,
    );
    return;
  }

  let currentPage = 1;
  const maxPages = Math.min(firstPage.lastPage || 20, 30);
  let emptyGrowthPages = 0;

  while (store.totalJobs < targetLimit && currentPage <= maxPages) {
    const sizeBefore = store.totalJobs;
    let items: TopDevJobItem[];

    if (currentPage === 1) {
      items = firstPage.items;
    } else {
      try {
        const res = await fetchTopDevPage(currentPage, 50);
        items = res.items;
      } catch (err) {
        console.warn(
          `  ⚠ [TopDev] Bỏ qua trang ${currentPage}:`,
          err instanceof Error ? err.message : err,
        );
        break;
      }
    }

    if (items.length === 0) break;

    const candidates: Array<{
      item: TopDevJobItem;
      jobExternalId: string;
      companyExternalId: string;
      companyName: string;
      cleanTitle: string;
      skills: string[];
      needsDetail: boolean;
    }> = [];

    for (const item of items) {
      const companyName = item.company?.display_name?.trim();
      if (!item.id || !item.title || !companyName) continue;

      const cleanTitle = item.title.trim();
      const skills = (item.skills_arr ?? [])
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8);

      if (!isItJob(cleanTitle, item.company?.industries_str, skills)) {
        store.recordSkip('topdev:non_it');
        continue;
      }

      const jobExternalId = `topdev-job-${item.id}`;
      const normalizedCompanyName = companyName.toLowerCase();
      const rawCompanyExtId = `topdev-company-${item.company?.id || normalizedCompanyName.replace(/[^a-z0-9]+/g, '-')}`;
      const companyExternalId = store.resolveCompanyExternalId(companyName, rawCompanyExtId);

      if (store.hasJob(jobExternalId, companyExternalId, cleanTitle)) continue;

      const listDesc = stripHtml(item.responsibilities) || stripHtml(item.content);
      const listReq = formatTopDevList(item.requirements_arr) || stripHtml(item.requirements);
      const listBen = formatTopDevList(item.benefits);
      const needsDetail =
        !listDesc || looksTruncated(listDesc) || !listReq || looksTruncated(listReq) || !listBen;

      candidates.push({
        item,
        jobExternalId,
        companyExternalId,
        companyName,
        cleanTitle,
        skills,
        needsDetail,
      });
    }

    const details = await runWithConcurrency(
      candidates,
      4,
      async (entry) => (entry.needsDetail ? fetchTopDevDetail(entry.item.id) : null),
      80,
    );

    for (let i = 0; i < candidates.length; i++) {
      if (store.totalJobs >= targetLimit) break;

      const { item, jobExternalId, companyExternalId, companyName, cleanTitle, skills } =
        candidates[i];
      const detail = details[i];

      const rawDesc = mergeTopDevDescription(item, detail);
      const rawReq = mergeTopDevRequirements(item, detail);
      const { description, requirements } = splitDescriptionAndRequirements(rawDesc, rawReq);

      const quality = evaluateJobQuality({ description, requirements });
      if (!quality.ok) {
        store.recordSkip(`topdev:${quality.reason}`);
        continue;
      }

      const city = (
        item.addresses?.address_short_region_list ||
        item.addresses?.address_region_list ||
        item.company?.addresses?.address_short_region_list ||
        'Hồ Chí Minh'
      )
        .split(',')[0]
        .trim();
      const address =
        item.addresses?.full_addresses?.[0] || item.company?.addresses?.full_addresses?.[0] || city;
      const numEmp = item.company?.num_employees?.trim();
      const companyDesc =
        stripHtml(detail?.company?.description || item.company?.description) ||
        stripHtml(detail?.company?.tagline || item.company?.tagline) ||
        null;

      store.registerCompany({
        externalId: companyExternalId,
        name: companyName,
        description: companyDesc && !looksTruncated(companyDesc) ? companyDesc : null,
        website: extractWebsite(null, item.company?.website || item.company?.detail_url),
        logoUrl:
          item.company?.image_logo && /^https?:\/\//i.test(item.company.image_logo.trim())
            ? item.company.image_logo.trim()
            : null,
        address: address || null,
        industry: item.company?.industries_str?.trim() || 'Công nghệ thông tin',
        size: numEmp ? `${numEmp} nhân viên` : null,
      });

      const salary = normalizeTopDevSalary(item.salary);
      const benefits = formatTopDevList(detail?.benefits) || formatTopDevList(item.benefits);
      const defaultDeadline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

      store.addJob('topdev', {
        id: deterministicUuid(jobExternalId),
        externalId: jobExternalId,
        companyExternalId,
        companyName,
        title: cleanTitle,
        description,
        requirements,
        benefits,
        location: city || 'Hồ Chí Minh',
        skills: skills.length > 0 ? skills : ['Software Engineering'],
        salaryMin: salary.min,
        salaryMax: salary.max,
        jobType: mapGenericJobType(cleanTitle, item.job_types_str),
        level: mapGenericJobLevel(cleanTitle, item.job_levels_str),
        deadline:
          item.expired_at && !Number.isNaN(new Date(item.expired_at).getTime())
            ? new Date(item.expired_at)
            : defaultDeadline,
        createdAt: parseTopDevDate(item.published?.date),
      });
    }

    console.log(
      `  ✔ [TopDev - IT] trang ${currentPage}: ${store.sourceCounts.topdev} tin đạt chuẩn (tổng ${store.totalJobs}/${targetLimit})`,
    );

    if (store.totalJobs === sizeBefore) {
      emptyGrowthPages++;
    } else {
      emptyGrowthPages = 0;
    }
    if (emptyGrowthPages >= 2) break;
    currentPage++;
  }
}
