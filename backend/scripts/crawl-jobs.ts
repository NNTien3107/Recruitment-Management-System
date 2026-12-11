import { PrismaClient } from '@prisma/client';
import { crawlArbeitnow } from './crawler/sources/arbeitnow';
import { crawlRemotive } from './crawler/sources/remotive';
import { crawlTopDev } from './crawler/sources/topdev';
import { crawlVietnamWorks } from './crawler/sources/vietnamworks';
import { syncToDatabase } from './crawler/sync-db';
import { CrawlSource, CrawlStore, VALID_SOURCES } from './crawler/types';

const prisma = new PrismaClient();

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

  const store = new CrawlStore();
  const perSourceQuota = Math.ceil(targetLimit / sources.length);

  if (sources.includes('vietnamworks') && store.totalJobs < targetLimit) {
    await crawlVietnamWorks(store, targetLimit, perSourceQuota);
  }
  if (sources.includes('remotive') && store.totalJobs < targetLimit) {
    await crawlRemotive(store, targetLimit, perSourceQuota);
  }
  if (sources.includes('topdev') && store.totalJobs < targetLimit) {
    await crawlTopDev(store, targetLimit);
  }
  if (sources.includes('arbeitnow') && store.totalJobs < targetLimit) {
    await crawlArbeitnow(store, targetLimit);
  }

  console.log(
    `\n📊 Tổng hợp đã crawl: ${store.totalJobs} tin / ${store.totalCompanies} công ty (VietnamWorks: ${store.sourceCounts.vietnamworks}, TopDev: ${store.sourceCounts.topdev}, Remotive: ${store.sourceCounts.remotive}, Arbeitnow: ${store.sourceCounts.arbeitnow})`,
  );

  if (isDryRun) {
    console.log('🧪 Chế độ --dry-run đang bật, bỏ qua ghi dữ liệu vào PostgreSQL.');
    return;
  }

  await syncToDatabase(prisma, store, { shouldClean });
}

main()
  .catch((err) => {
    console.error('❌ Lỗi khi crawl dữ liệu:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
