import { PrismaClient } from '@prisma/client';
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
  const parsedLimit = limitArg ? Number(limitArg.split('=')[1]) : NaN;
  const targetLimit = Number.isFinite(parsedLimit) ? Math.max(0, parsedLimit) : 500;
  const shouldClean = process.argv.includes('--clean');
  const isDryRun = process.argv.includes('--dry-run');
  const sources = parseSourcesArg();

  console.log(
    `🌐 Bắt đầu crawl tối đa ${targetLimit} tin tuyển dụng IT đầy đủ từ [${sources.join(', ')}]${isDryRun ? ' (DRY RUN)' : ' vào PostgreSQL'}...`,
  );

  const store = new CrawlStore();
  const perSourceQuota = Math.ceil(targetLimit / sources.length);

  if (sources.includes('topdev') && store.totalJobs < targetLimit) {
    const topDevTarget = sources.includes('vietnamworks') ? perSourceQuota : targetLimit;
    await crawlTopDev(store, topDevTarget);
  }

  if (sources.includes('vietnamworks') && store.totalJobs < targetLimit) {
    await crawlVietnamWorks(store, targetLimit);
  }

  console.log(
    `\n📊 Tổng hợp đã crawl: ${store.totalJobs} tin IT đạt chuẩn / ${store.totalCompanies} công ty (TopDev: ${store.sourceCounts.topdev}, VietnamWorks: ${store.sourceCounts.vietnamworks})`,
  );
  if (store.totalSkipped > 0) {
    const breakdown = Array.from(store.skippedReasons.entries())
      .map(([reason, count]) => `${reason}: ${count}`)
      .join(', ');
    console.log(`🧹 Đã lọc bỏ ${store.totalSkipped} tin chưa đạt chất lượng (${breakdown})`);
  }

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
