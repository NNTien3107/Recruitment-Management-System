import {
  evaluateJobQuality,
  isItJob,
  isLikelyVietnamese,
  looksTruncated,
  splitDescriptionAndRequirements,
} from '../../scripts/crawler/content-quality';
import {
  extractVietnamWorksDetailFromHtml,
  parseNextRscTextChunks,
} from '../../scripts/crawler/rsc-parser';
import { formatVnwBenefits } from '../../scripts/crawler/sources/vietnamworks';

describe('Crawler utilities (RSC parser, quality gate, bilingual normalizer)', () => {
  describe('RSC Flight parser (VietnamWorks detail HTML)', () => {
    it('giải mã chính xác các T-chunk liền kề nhau có ký tự UTF-8 tiếng Việt', () => {
      const descHtml = '<p>Xây dựng hệ thống backend NestJS và PostgreSQL hiệu năng cao.</p>';
      const reqHtml = '<p>Tối thiểu 3 năm kinh nghiệm TypeScript và Docker.</p>';
      const descLenHex = Buffer.byteLength(descHtml, 'utf8').toString(16);
      const reqLenHex = Buffer.byteLength(reqHtml, 'utf8').toString(16);

      // Hai T-chunk đặt sát nhau không có newline ở giữa (giống Next.js App Router thực tế)
      const flight = `1:I["chunk"]\n4c:T${descLenHex},${descHtml}4d:T${reqLenHex},${reqHtml}50:{"jobDescription":"$4c","jobRequirement":"$4d"}\n`;

      const chunks = parseNextRscTextChunks(flight);
      expect(chunks.get('4c')).toBe(descHtml);
      expect(chunks.get('4d')).toBe(reqHtml);

      const html = `<html><script>self.__next_f.push([1,${JSON.stringify(flight)}])</script></html>`;
      const extracted = extractVietnamWorksDetailFromHtml(html);
      expect(extracted.jobDescription).toBe(descHtml);
      expect(extracted.jobRequirement).toBe(reqHtml);
    });

    it('hỗ trợ fallback sang JSON-LD JobPosting khi không có payload RSC', () => {
      const html = `<html><script type="application/ld+json">{"@type":"JobPosting","description":"<p>Full backend engineering description without truncation.</p>"}</script></html>`;
      const extracted = extractVietnamWorksDetailFromHtml(html);
      expect(extracted.jobDescription).toContain('Full backend engineering description');
    });
  });

  describe('Bilingual benefit formatter & language detection', () => {
    it('nhận diện tiếng Việt có dấu chính xác', () => {
      expect(isLikelyVietnamese('Thưởng lương tháng 13')).toBe(true);
      expect(isLikelyVietnamese('Competitive salary and annual bonus')).toBe(false);
    });

    it('ghép nhãn tiếng Anh với nội dung tiếng Anh và nhãn tiếng Việt với nội dung tiếng Việt', () => {
      const result = formatVnwBenefits(
        [
          {
            benefitName: 'Bonus',
            benefitNameVI: 'Thưởng',
            benefitValue: 'Performance-based annual bonus',
          },
          {
            benefitName: 'Healthcare Plan',
            benefitNameVI: 'Chăm sóc sức khoẻ',
            benefitValue: 'Bảo hiểm sức khỏe cao cấp',
          },
        ],
        false,
      );

      expect(result).toBe(
        '• Bonus: Performance-based annual bonus\n• Chăm sóc sức khoẻ: Bảo hiểm sức khỏe cao cấp',
      );
    });
  });

  describe('Requirement splitter & IT filter & Quality Gate', () => {
    it('tự động tách mục Yêu cầu ứng viên từ description khi trường requirements bị trống', () => {
      const combined =
        'Phát triển và vận hành các dịch vụ microservice xử lý hàng triệu yêu cầu mỗi ngày.\n\nYêu cầu ứng viên:\n• Ít nhất 2 năm kinh nghiệm với NodeJS/NestJS và PostgreSQL.\n• Quen thuộc với Docker và CI/CD.';
      const split = splitDescriptionAndRequirements(combined, null);

      expect(split.description).toContain('microservice');
      expect(split.requirements).toContain('NodeJS/NestJS');
    });

    it('lọc đúng tin IT và loại bỏ tin đa ngành bị kéo chéo', () => {
      expect(isItJob('Senior Backend Engineer (NodeJS)', 'Software')).toBe(true);
      expect(isItJob('Kỹ sư phần mềm Java', null, ['Java', 'Spring Boot'])).toBe(true);
      expect(isItJob('Chuyên Viên Mua Hàng MRO', 'Sản xuất', ['Mua hàng'])).toBe(false);
      expect(isItJob('Kế Toán Trưởng - Công Trình', 'Xây dựng', ['Kế toán'])).toBe(false);
    });

    it('Quality Gate loại bỏ tin bị cắt ... hoặc quá ngắn và chấp nhận tin đầy đủ', () => {
      expect(looksTruncated('Lead the overall freight forwarding strategy and...')).toBe(true);
      expect(
        evaluateJobQuality({
          description: 'Mô tả công việc rất dài nhưng cuối cùng bị cắt cụt như thế này...',
          requirements: 'Yêu cầu đầy đủ không bị cắt.',
        }),
      ).toEqual({ ok: false, reason: 'truncated_description' });

      expect(
        evaluateJobQuality({
          description:
            'Xây dựng và bảo trì hệ thống API tuyển dụng bằng NestJS, TypeScript, Prisma và PostgreSQL với hiệu năng cao.',
          requirements: 'Có tối thiểu 2 năm kinh nghiệm làm việc thực tế với TypeScript và SQL.',
        }),
      ).toEqual({ ok: true });
    });
  });
});
