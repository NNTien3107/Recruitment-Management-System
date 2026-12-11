import { JobLevel, JobType } from '@prisma/client';

export type CrawlSource = 'vietnamworks' | 'topdev' | 'remotive' | 'arbeitnow';

export const VALID_SOURCES: readonly CrawlSource[] = [
  'vietnamworks',
  'topdev',
  'remotive',
  'arbeitnow',
];

export interface CrawledCompany {
  externalId: string;
  name: string;
  description: string | null;
  website: string | null;
  logoUrl: string | null;
  address: string | null;
  industry: string | null;
  size: string | null;
}

export interface CrawledJob {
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

/**
 * Tầng 1: Bộ nhớ tạm khử trùng lặp (In-Memory Deduplication) dùng chung cho mọi nguồn crawl.
 */
export class CrawlStore {
  readonly companiesMap = new Map<string, CrawledCompany>();
  readonly companyNameSet = new Map<string, string>(); // normalizedName -> externalId
  readonly jobsMap = new Map<string, CrawledJob>();
  readonly jobKeySet = new Set<string>(); // `${companyExternalId}::${titleLower}`
  readonly sourceCounts: Record<CrawlSource, number> = {
    vietnamworks: 0,
    topdev: 0,
    remotive: 0,
    arbeitnow: 0,
  };

  get totalJobs(): number {
    return this.jobsMap.size;
  }

  get totalCompanies(): number {
    return this.companiesMap.size;
  }

  resolveCompanyExternalId(companyName: string, rawCompanyExtId: string): string {
    const normalized = companyName.trim().toLowerCase();
    return this.companyNameSet.get(normalized) ?? rawCompanyExtId;
  }

  registerCompany(company: CrawledCompany): void {
    if (!this.companiesMap.has(company.externalId)) {
      this.companiesMap.set(company.externalId, company);
      this.companyNameSet.set(company.name.trim().toLowerCase(), company.externalId);
    }
  }

  hasJob(jobExternalId: string, companyExternalId: string, title: string): boolean {
    if (this.jobsMap.has(jobExternalId)) return true;
    const compositeKey = `${companyExternalId}::${title.trim().toLowerCase()}`;
    return this.jobKeySet.has(compositeKey);
  }

  addJob(source: CrawlSource, job: CrawledJob): boolean {
    const compositeKey = `${job.companyExternalId}::${job.title.trim().toLowerCase()}`;
    if (this.jobsMap.has(job.externalId) || this.jobKeySet.has(compositeKey)) {
      return false;
    }
    this.jobsMap.set(job.externalId, job);
    this.jobKeySet.add(compositeKey);
    this.sourceCounts[source]++;
    return true;
  }
}
