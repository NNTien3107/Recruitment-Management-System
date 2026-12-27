export interface RetryFetchOptions {
  retries?: number;
  baseDelayMs?: number;
  timeoutMs?: number;
}

const RETRYABLE_STATUSES = new Set([408, 429, 500, 502, 503, 504]);

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Gọi HTTP fetch có timeout và retry theo exponential backoff cho lỗi tạm thời (429/5xx/network).
 */
export async function fetchWithRetry(
  url: string,
  init: RequestInit = {},
  options: RetryFetchOptions = {},
): Promise<Response> {
  const retries = options.retries ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 600;
  const timeoutMs = options.timeoutMs ?? 15000;

  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url, {
        ...init,
        signal: controller.signal,
      });

      if (response.ok || !RETRYABLE_STATUSES.has(response.status) || attempt === retries) {
        return response;
      }

      lastError = new Error(`HTTP ${response.status} (${url})`);
    } catch (err) {
      lastError = err;
      if (attempt === retries) {
        throw err;
      }
    } finally {
      clearTimeout(timer);
    }

    const jitter = Math.floor(Math.random() * 200);
    await sleep(baseDelayMs * 2 ** attempt + jitter);
  }

  throw lastError instanceof Error ? lastError : new Error(`Fetch thất bại: ${url}`);
}

/**
 * Chạy các tác vụ bất đồng bộ với số lượng đồng thời có kiểm soát và độ trễ lịch sự giữa các lượt.
 */
export async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
  delayMs = 0,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  const runner = async () => {
    while (true) {
      const current = nextIndex++;
      if (current >= items.length) break;
      results[current] = await worker(items[current], current);
      if (delayMs > 0 && nextIndex < items.length) {
        await sleep(delayMs);
      }
    }
  };

  const workerCount = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(Array.from({ length: workerCount }, () => runner()));
  return results;
}
