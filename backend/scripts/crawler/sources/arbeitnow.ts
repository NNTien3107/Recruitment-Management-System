import { JobType } from '@prisma/client';
import {
  deterministicUuid,
  extractWebsite,
  mapGenericJobLevel,
  mapGenericJobType,
  stripHtml,
} from '../normalizers';
import { CrawlStore } from '../types';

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

export async function crawlArbeitnow(store: CrawlStore, targetLimit: number): Promise<void> {
  console.log(`\n📡 [Arbeitnow] Mục tiêu: ${targetLimit - store.totalJobs} tin...`);
  let page = 1;
  let emptyGrowthPages = 0;

  while (store.totalJobs < targetLimit && page <= 30) {
    const sizeBeforePage = store.totalJobs;
    try {
      const items = await fetchArbeitnowPage(page);
      if (items.length === 0) break;

      for (const item of items) {
        if (store.totalJobs >= targetLimit) break;
        if (!item.slug || !item.title || !item.company_name) continue;

        const jobExternalId = `arbeitnow-job-${item.slug}`;
        const companyName = item.company_name.trim();
        const normalizedCompanyName = companyName.toLowerCase();
        const rawCompanyExtId = `arbeitnow-company-${normalizedCompanyName.replace(/[^a-z0-9]+/g, '-')}`;
        const companyExternalId = store.resolveCompanyExternalId(companyName, rawCompanyExtId);
        const cleanTitle = item.title.trim();

        if (store.hasJob(jobExternalId, companyExternalId, cleanTitle)) continue;

        store.registerCompany({
          externalId: companyExternalId,
          name: companyName,
          description: null,
          website: extractWebsite(null, item.url),
          logoUrl: null,
          address: item.location?.trim() || (item.remote ? 'Remote' : null),
          industry: 'Công nghệ thông tin',
          size: null,
        });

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

        store.addJob('arbeitnow', {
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
      }

      console.log(
        `  ✔ [Arbeitnow] trang ${page}: ${store.sourceCounts.arbeitnow} tin (tổng ${store.totalJobs}/${targetLimit})`,
      );
    } catch (err) {
      console.warn(
        `  ⚠ [Arbeitnow] Bỏ qua trang ${page}:`,
        err instanceof Error ? err.message : err,
      );
      break;
    }

    if (store.totalJobs === sizeBeforePage) {
      emptyGrowthPages++;
    } else {
      emptyGrowthPages = 0;
    }
    if (emptyGrowthPages >= 2) break;
    page++;
  }
}
