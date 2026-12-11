import { JobType } from '@prisma/client';
import { deterministicUuid, extractWebsite, mapGenericJobLevel, stripHtml } from '../normalizers';
import { CrawlStore } from '../types';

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

const REMOTIVE_CATEGORIES = ['software-dev', 'devops', 'data', 'qa'];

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

export async function crawlRemotive(
  store: CrawlStore,
  targetLimit: number,
  perSourceQuota: number,
): Promise<void> {
  const remotiveCap = Math.min(targetLimit, store.totalJobs + Math.min(perSourceQuota, 250));
  console.log(`\n📡 [Remotive] Mục tiêu: tối đa ${remotiveCap - store.totalJobs} tin Remote IT...`);

  for (const category of REMOTIVE_CATEGORIES) {
    if (store.totalJobs >= remotiveCap) break;

    try {
      const items = await fetchRemotiveCategory(category, 100);
      for (const item of items) {
        if (store.totalJobs >= remotiveCap) break;
        if (!item.id || !item.title || !item.company_name) continue;

        const jobExternalId = `remotive-job-${item.id}`;
        const companyName = item.company_name.trim();
        const normalizedCompanyName = companyName.toLowerCase();
        const rawCompanyExtId = `remotive-company-${normalizedCompanyName.replace(/[^a-z0-9]+/g, '-')}`;
        const companyExternalId = store.resolveCompanyExternalId(companyName, rawCompanyExtId);
        const cleanTitle = item.title.trim();

        if (store.hasJob(jobExternalId, companyExternalId, cleanTitle)) continue;

        store.registerCompany({
          externalId: companyExternalId,
          name: companyName,
          description: null,
          website: extractWebsite(null, item.url),
          logoUrl: item.company_logo?.trim() || null,
          address: item.candidate_required_location?.trim() || 'Remote (Worldwide)',
          industry: item.category?.trim() || 'Software Development',
          size: null,
        });

        const skills = (item.tags ?? [])
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 8);
        const createdAt = item.publication_date ? new Date(item.publication_date) : new Date();
        const defaultDeadline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

        store.addJob('remotive', {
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
      }

      console.log(
        `  ✔ [Remotive] "${category}": ${store.sourceCounts.remotive} tin (tổng ${store.totalJobs}/${targetLimit})`,
      );
    } catch (err) {
      console.warn(
        `  ⚠ [Remotive] Bỏ qua danh mục "${category}":`,
        err instanceof Error ? err.message : err,
      );
    }
  }
}
