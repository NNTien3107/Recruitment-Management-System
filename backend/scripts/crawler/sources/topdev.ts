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
  meta?: {
    last_page?: number;
  };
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
      'User-Agent': DEFAULT_USER_AGENT,
    },
  });

  if (!response.ok) {
    throw new Error(`TopDev API trả về mã lỗi HTTP ${response.status}`);
  }

  const json = (await response.json()) as TopDevSearchResponse;
  return {
    items: json.data ?? [],
    lastPage: json.meta?.last_page ?? page,
  };
}

export async function crawlTopDev(store: CrawlStore, targetLimit: number): Promise<void> {
  const remaining = targetLimit - store.totalJobs;
  console.log(`\n📡 [TopDev] Mục tiêu: ${remaining} tin (page_size=50)...`);

  const CONCURRENCY = 5;
  let currentPage = 1;
  let maxPages = 200;
  let emptyGrowthBatches = 0;

  while (store.totalJobs < targetLimit && currentPage <= maxPages) {
    const sizeBeforeBatch = store.totalJobs;
    const batchPages: number[] = [];
    for (let i = 0; i < CONCURRENCY && currentPage + i <= maxPages; i++) {
      batchPages.push(currentPage + i);
    }

    const results = await Promise.all(
      batchPages.map(async (p) => {
        try {
          return await fetchTopDevPage(p, 50);
        } catch (err) {
          console.warn(`  ⚠ [TopDev] Bỏ qua trang ${p}:`, err instanceof Error ? err.message : err);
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
        if (store.totalJobs >= targetLimit) break;
        const companyName = item.company?.display_name?.trim();
        if (!item.id || !item.title || !companyName) continue;

        const jobExternalId = `topdev-job-${item.id}`;
        const normalizedCompanyName = companyName.toLowerCase();
        const rawCompanyExtId = `topdev-company-${item.company?.id || normalizedCompanyName.replace(/[^a-z0-9]+/g, '-')}`;
        const companyExternalId = store.resolveCompanyExternalId(companyName, rawCompanyExtId);
        const cleanTitle = item.title.trim();

        if (store.hasJob(jobExternalId, companyExternalId, cleanTitle)) continue;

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
        const numEmp = item.company?.num_employees?.trim();

        store.registerCompany({
          externalId: companyExternalId,
          name: companyName,
          description: stripHtml(item.company?.tagline) || null,
          website: extractWebsite(null, item.company?.website || item.company?.detail_url),
          logoUrl: item.company?.image_logo?.trim() || null,
          address: address || null,
          industry: item.company?.industries_str?.trim() || 'Công nghệ thông tin',
          size: numEmp ? `${numEmp} nhân viên` : null,
        });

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

        store.addJob('topdev', {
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
      }
    }

    console.log(
      `  ✔ [TopDev] trang ${batchPages[0]}..${batchPages[batchPages.length - 1]}: ${store.sourceCounts.topdev} tin (tổng ${store.totalJobs}/${targetLimit})`,
    );

    if (store.totalJobs === sizeBeforeBatch) {
      emptyGrowthBatches++;
    } else {
      emptyGrowthBatches = 0;
    }
    if (!batchHadAny || emptyGrowthBatches >= 2) break;
    currentPage += CONCURRENCY;
  }
}
