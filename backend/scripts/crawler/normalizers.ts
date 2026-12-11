import { JobLevel, JobType } from '@prisma/client';
import { createHash } from 'crypto';

export const USD_TO_VND = 25000;
export const MAX_REASONABLE_VND_SALARY = 500_000_000;

export const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36';

/**
 * Sinh UUID tất định (Deterministic UUID) từ mã định danh gốc (vd: "vnw-job-2131687").
 * Giúp cùng 1 tin luôn ánh xạ ra đúng 1 UUID duy nhất trong PostgreSQL,
 * chống trùng lặp tuyệt đối khi chạy crawl nhiều lần.
 */
export function deterministicUuid(seed: string): string {
  const hex = createHash('sha256').update(seed).digest('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `4${hex.slice(13, 16)}`,
    `a${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join('-');
}

const HTML_NAMED_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  ndash: '–',
  mdash: '—',
  bull: '•',
  aacute: 'á',
  agrave: 'à',
  acirc: 'â',
  atilde: 'ã',
  eacute: 'é',
  egrave: 'è',
  ecirc: 'ê',
  iacute: 'í',
  igrave: 'ì',
  oacute: 'ó',
  ograve: 'ò',
  ocirc: 'ô',
  otilde: 'õ',
  uacute: 'ú',
  ugrave: 'ù',
  yacute: 'ý',
  Aacute: 'Á',
  Agrave: 'À',
  Acirc: 'Â',
  Atilde: 'Ã',
  Eacute: 'É',
  Egrave: 'È',
  Ecirc: 'Ê',
  Iacute: 'Í',
  Igrave: 'Ì',
  Oacute: 'Ó',
  Ograve: 'Ò',
  Ocirc: 'Ô',
  Otilde: 'Õ',
  Uacute: 'Ú',
  Ugrave: 'Ù',
  Yacute: 'Ý',
};

export function stripHtml(raw?: unknown): string {
  if (!raw) return '';
  if (Array.isArray(raw)) {
    return raw
      .map((item) => stripHtml(item))
      .filter(Boolean)
      .join('\n');
  }
  if (typeof raw !== 'string') {
    if (typeof raw === 'object' && 'value' in raw) {
      return stripHtml((raw as { value?: unknown }).value);
    }
    return '';
  }
  return raw
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*p\s*>/gi, '\n')
    .replace(/<\s*li[^>]*>/gi, '\n• ')
    .replace(/<\/\s*li\s*>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&([a-zA-Z]+);/g, (match, name: string) => HTML_NAMED_ENTITIES[name] ?? match)
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function extractWebsite(text?: string | null, directUrl?: string | null): string | null {
  if (directUrl && /^https?:\/\//i.test(directUrl.trim())) {
    return directUrl.trim();
  }
  if (!text) return null;
  const match = text.match(/\bhttps?:\/\/[^\s)<>"']+/i);
  if (match) return match[0].replace(/[.,;]+$/, '');
  const wwwMatch = text.match(/\bwww\.[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/i);
  if (wwwMatch) return `https://${wwwMatch[0]}`;
  return null;
}

export function mapGenericJobType(title: string, typeText?: string): JobType {
  const combined = `${title} ${typeText || ''}`.toLowerCase();
  if (combined.includes('intern') || combined.includes('thực tập')) return JobType.INTERNSHIP;
  if (combined.includes('remote') || combined.includes('từ xa')) return JobType.REMOTE;
  if (
    combined.includes('part-time') ||
    combined.includes('part_time') ||
    combined.includes('part time')
  ) {
    return JobType.PART_TIME;
  }
  if (combined.includes('contract') || combined.includes('freelance')) return JobType.CONTRACT;
  return JobType.FULL_TIME;
}

export function mapGenericJobLevel(title: string, levelText?: string): JobLevel {
  const combined = `${title} ${levelText || ''}`.toLowerCase();
  if (combined.includes('intern') || combined.includes('thực tập')) return JobLevel.INTERN;
  if (
    combined.includes('manager') ||
    combined.includes('director') ||
    combined.includes('head of') ||
    combined.includes('trưởng phòng') ||
    combined.includes('quản lý')
  ) {
    return JobLevel.MANAGER;
  }
  if (
    combined.includes('lead') ||
    combined.includes('principal') ||
    combined.includes('architect') ||
    combined.includes('trưởng nhóm')
  ) {
    return JobLevel.LEAD;
  }
  if (combined.includes('senior') || combined.includes('sr.')) return JobLevel.SENIOR;
  if (
    combined.includes('middle') ||
    combined.includes('mid-level') ||
    combined.includes('chuyên viên')
  ) {
    return JobLevel.MIDDLE;
  }
  if (combined.includes('fresher')) return JobLevel.FRESHER;
  return JobLevel.JUNIOR;
}

export function sanitizeVndSalary(value: number | null): number | null {
  if (value === null || !Number.isFinite(value) || value <= 0) return null;
  const rounded = Math.round(value);
  if (rounded > MAX_REASONABLE_VND_SALARY) return null;
  return rounded;
}
