import { JobLevel, JobType } from '@prisma/client';

export type CrawlSource = 'vietnamworks' | 'topdev';

export const VALID_SOURCES: readonly CrawlSource[] = ['vietnamworks', 'topdev'];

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
  };
  readonly skippedReasons = new Map<string, number>();

  recordSkip(reason: string): void {
    this.skippedReasons.set(reason, (this.skippedReasons.get(reason) ?? 0) + 1);
  }

  get totalSkipped(): number {
    let sum = 0;
    for (const count of this.skippedReasons.values()) {
      sum += count;
    }
    return sum;
  }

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
    const existing = this.companiesMap.get(company.externalId);
    if (!existing) {
      this.companiesMap.set(company.externalId, company);
      this.companyNameSet.set(company.name.trim().toLowerCase(), company.externalId);
      return;
    }

    // Ưu tiên mô tả công ty dài hơn (đầy đủ hơn từ trang chi tiết)
    if (
      company.description &&
      (!existing.description || company.description.length > existing.description.length)
    ) {
      existing.description = company.description;
    }
    if (!existing.website && company.website) existing.website = company.website;
    if (!existing.logoUrl && company.logoUrl) existing.logoUrl = company.logoUrl;
    if (!existing.address && company.address) existing.address = company.address;
    if (!existing.size && company.size) existing.size = company.size;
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
