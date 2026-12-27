const VIETNAMESE_DIACRITICS_REGEX =
  /[àáảãạăắằẳẵặâấầẩẫậđèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵ]/i;

const TRUNCATED_ENDING_REGEX = /(?:\.{3}|…|\[\.{3}\]|\(more\))\s*$/i;

const REQUIREMENT_HEADING_REGEX =
  /(?:^|\n)\s*(?:(?:\d+[.)]\s*|[-•*#]+\s*)?(?:yêu cầu ứng viên|yêu cầu công việc|yêu cầu chuyên môn|yêu cầu kinh nghiệm|yêu cầu tuyển dụng|yêu cầu|job requirements?|requirements?|qualifications?|your skills and experience|what you(?:'ll| will)? bring|who you are|must[- ]have|minimum qualifications?|skills?\s*(?:&|and)\s*(?:experience|qualifications?)))\s*:?\s*(?:\n|$)/i;

const NON_IT_TITLE_KEYWORDS = [
  'kế toán',
  'kiểm toán',
  'thu mua',
  'mua hàng',
  'nhân sự',
  'tuyển dụng',
  'hành chính',
  'lễ tân',
  'tài xế',
  'lái xe',
  'bảo vệ',
  'bếp trưởng',
  'phụ bếp',
  'nhà hàng',
  'khách sạn',
  'may mặc',
  'garment',
  'dệt may',
  'cơ khí',
  'lắp máy',
  'chất lượng (cơ khí',
  'xuất nhập khẩu',
  'freight forwarder',
  'logistics',
  'bất động sản',
  'môi giới',
  'dược sĩ',
  'bác sĩ',
  'y tá',
  'điều dưỡng',
  'giáo viên tiếng',
  'telesales',
  'chăm sóc khách hàng',
  'quan hệ khách hàng',
  'phát triển kinh doanh',
  'nhân viên kinh doanh',
  'sale admin',
  'sales executive',
  'marketing executive',
  'content creator',
  'livestream',
  'xây dựng',
  'kiến trúc sư công trình',
  'điện lạnh',
];

const IT_POSITIVE_KEYWORDS = [
  'developer',
  'engineer',
  'software',
  'backend',
  'back-end',
  'frontend',
  'front-end',
  'fullstack',
  'full-stack',
  'devops',
  'devsecops',
  'sre',
  'cloud',
  'aws',
  'azure',
  'gcp',
  'data',
  'ai ',
  ' ai',
  'machine learning',
  'deep learning',
  'llm',
  'mlops',
  'cyber',
  'security',
  'infosec',
  'pentest',
  'soc ',
  'iam',
  'qa',
  'qc',
  'tester',
  'automation test',
  'manual test',
  'mobile',
  'android',
  'ios',
  'flutter',
  'react',
  'angular',
  'vue',
  'node',
  'nestjs',
  'java',
  'spring',
  'python',
  'golang',
  'rust',
  'php',
  'laravel',
  '.net',
  'c#',
  'c++',
  'embedded',
  'firmware',
  'iot',
  'blockchain',
  'sap',
  'erp',
  'odoo',
  'salesforce',
  'database',
  'dba',
  'sql',
  'network',
  'system admin',
  'sysadmin',
  'it support',
  'helpdesk',
  'ui/ux',
  'ux/ui',
  'product designer',
  'product owner',
  'product manager',
  'scrum',
  'business analyst',
  'ba ',
  'solution architect',
  'tech lead',
  'technical lead',
  'cto',
  'lập trình',
  'phần mềm',
  'công nghệ thông tin',
  'cntt',
  'hệ thống thông tin',
  'an ninh mạng',
  'an toàn thông tin',
  'kiểm thử',
  'dữ liệu',
  'trí tuệ nhân tạo',
  'mạng máy tính',
  'quản trị mạng',
  'quản trị hệ thống',
];

export const MIN_DESCRIPTION_LENGTH = 80;
export const MIN_STANDALONE_DESCRIPTION_LENGTH = 250;

/**
 * Kiểm tra chuỗi văn bản có chứa ký tự tiếng Việt có dấu hay không.
 */
export function isLikelyVietnamese(text?: string | null): boolean {
  if (!text) return false;
  return VIETNAMESE_DIACRITICS_REGEX.test(text);
}

/**
 * Kiểm tra văn bản có bị cắt cụt ở cuối (dấu ..., …, [...]) hay không.
 */
export function looksTruncated(text?: string | null): boolean {
  if (!text) return false;
  return TRUNCATED_ENDING_REGEX.test(text.trim());
}

/**
 * Khi tin chưa có trường `requirements` riêng, thử tách phần Yêu cầu / Requirements
 * từ trong `description` nếu có tiêu đề mục rõ ràng.
 */
export function splitDescriptionAndRequirements(
  description: string,
  requirements: string | null,
): { description: string; requirements: string | null } {
  const cleanDesc = description.trim();
  const cleanReq = requirements?.trim() || null;

  if (cleanReq) {
    return { description: cleanDesc, requirements: cleanReq };
  }

  const match = REQUIREMENT_HEADING_REGEX.exec(cleanDesc);
  if (!match || match.index === undefined) {
    return { description: cleanDesc, requirements: null };
  }

  const beforeHeading = cleanDesc.slice(0, match.index).trim();
  const afterHeading = cleanDesc.slice(match.index + match[0].length).trim();

  if (beforeHeading.length >= 40 && afterHeading.length >= 40) {
    return {
      description: beforeHeading,
      requirements: afterHeading,
    };
  }

  return { description: cleanDesc, requirements: null };
}

/**
 * Lọc tin thuộc lĩnh vực IT / Công nghệ (loại bỏ các tin đa ngành bị kéo chéo).
 */
export function isItJob(title: string, industry?: string | null, skills: string[] = []): boolean {
  const titleLower = title.toLowerCase();
  const industryLower = (industry || '').toLowerCase();
  const skillsLower = skills.join(' ').toLowerCase();

  // Nếu tiêu đề khớp rõ ràng với từ khóa IT thì chấp nhận ngay
  const titleHasIt = IT_POSITIVE_KEYWORDS.some((kw) => titleLower.includes(kw));
  if (titleHasIt) {
    return true;
  }

  // Loại ngay nếu tiêu đề thuộc nhóm phi-IT rõ ràng
  const titleIsNonIt = NON_IT_TITLE_KEYWORDS.some((kw) => titleLower.includes(kw));
  if (titleIsNonIt) {
    return false;
  }

  // Kiểm tra kỹ năng kỹ thuật hoặc ngành IT
  const skillsHaveIt = IT_POSITIVE_KEYWORDS.some((kw) => skillsLower.includes(kw));
  if (skillsHaveIt) {
    return true;
  }

  const industryIsIt =
    industryLower.includes('công nghệ thông tin') ||
    industryLower.includes('phần mềm') ||
    industryLower.includes('it -') ||
    industryLower.includes('information technology') ||
    industryLower.includes('software') ||
    industryLower.includes('internet') ||
    industryLower.includes('viễn thông') ||
    industryLower.includes('telecom');

  return industryIsIt;
}

export type QualityRejectReason =
  | 'too_short_description'
  | 'truncated_description'
  | 'truncated_requirements'
  | 'incomplete_without_requirements';

export type QualityCheckResult = { ok: true } | { ok: false; reason: QualityRejectReason };

/**
 * Quality Gate nghiêm ngặt: đảm bảo 100% tin lưu vào DB có nội dung đầy đủ, không dính dấu `...`.
 */
export function evaluateJobQuality(job: {
  description: string;
  requirements: string | null;
}): QualityCheckResult {
  const desc = job.description.trim();
  const req = job.requirements?.trim() || null;

  if (looksTruncated(desc)) {
    return { ok: false, reason: 'truncated_description' };
  }

  if (desc.length < MIN_DESCRIPTION_LENGTH) {
    return { ok: false, reason: 'too_short_description' };
  }

  if (req && looksTruncated(req)) {
    return { ok: false, reason: 'truncated_requirements' };
  }

  if (!req && desc.length < MIN_STANDALONE_DESCRIPTION_LENGTH) {
    return { ok: false, reason: 'incomplete_without_requirements' };
  }

  return { ok: true };
}
