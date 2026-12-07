import { InternalServerErrorException, NotFoundException } from '@nestjs/common';
import type { Response } from 'express';
import { PassThrough, Readable } from 'stream';
import {
  buildContentDisposition,
  normalizeUploadedFilename,
  streamStoredFile,
} from './file-response';

describe('file-response utilities', () => {
  describe('normalizeUploadedFilename', () => {
    it('giữ nguyên tên tiếng Việt UTF-8 hợp lệ', () => {
      expect(normalizeUploadedFilename('Nguyễn Văn A - CV.pdf', '.pdf')).toBe(
        'Nguyễn Văn A - CV.pdf',
      );
      expect(normalizeUploadedFilename('Lê Hoàng.pdf', '.pdf')).toBe('Lê Hoàng.pdf');
    });

    it('giải mã đúng chuỗi UTF-8 bị Multer/Busboy đọc nhầm theo Latin-1', () => {
      const original = 'Trần Thị Bích Ngọc - Hồ sơ 2026.docx';
      const mojibake = Buffer.from(original, 'utf8').toString('latin1');
      expect(normalizeUploadedFilename(mojibake, '.docx')).toBe(original);
    });

    it('thay thế phần mở rộng sai lệch hoặc thiếu bằng extension đã xác thực', () => {
      expect(normalizeUploadedFilename('HoSoUngVien.exe', '.pdf')).toBe('HoSoUngVien.pdf');
      expect(normalizeUploadedFilename('HoSoKhongDuoi', '.docx')).toBe('HoSoKhongDuoi.docx');
    });
  });

  describe('buildContentDisposition', () => {
    it('tạo ASCII fallback sạch cho filename và mã hóa RFC 5987 cho filename*', () => {
      const header = buildContentDisposition('Đặng Quốc Tuấn - Hồ sơ.pdf');
      expect(header).toContain('filename="Dang Quoc Tuan - Ho so.pdf"');
      expect(header).toContain(
        "filename*=UTF-8''%C4%90%E1%BA%B7ng%20Qu%E1%BB%91c%20Tu%E1%BA%A5n%20-%20H%E1%BB%93%20s%C6%A1.pdf",
      );
    });
  });

  describe('streamStoredFile', () => {
    const createMockResponse = () => {
      const headers = new Map<string, string>();
      const pass = new PassThrough() as PassThrough & {
        headersSent: boolean;
        setHeader: jest.Mock;
        removeHeader: jest.Mock;
        getHeadersSnapshot: () => Map<string, string>;
      };
      pass.headersSent = false;
      pass.setHeader = jest.fn((k: string, v: string) => {
        headers.set(k.toLowerCase(), v);
      });
      pass.removeHeader = jest.fn((k: string) => {
        headers.delete(k.toLowerCase());
      });
      pass.getHeadersSnapshot = () => headers;
      return pass;
    };

    it('truyền toàn bộ dữ liệu file thành công và gắn đủ header tải xuống', async () => {
      const res = createMockResponse();
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));

      const content = Buffer.from('%PDF-1.4 content');
      await streamStoredFile(
        res as unknown as Response,
        {
          stream: Readable.from(content),
          filename: 'uuid.pdf',
          filePath: '/uploads/cvs/uuid.pdf',
          size: content.length,
        },
        {
          mimeType: 'application/pdf',
          downloadName: 'Hồ sơ.pdf',
        },
      );

      expect(Buffer.concat(chunks).toString('utf8')).toBe('%PDF-1.4 content');
      expect(res.getHeadersSnapshot().get('content-type')).toBe('application/pdf');
      expect(res.getHeadersSnapshot().get('access-control-expose-headers')).toBe(
        'Content-Disposition',
      );
    });

    it('ném NotFoundException sạch sẽ và gỡ bỏ header tải file nếu stream báo lỗi ENOENT trước khi gửi header', async () => {
      const res = createMockResponse();
      const failingStream = new Readable({
        read() {
          const err = new Error('Missing file') as NodeJS.ErrnoException;
          err.code = 'ENOENT';
          this.destroy(err);
        },
      });

      await expect(
        streamStoredFile(
          res as unknown as Response,
          {
            stream: failingStream,
            filename: 'missing.pdf',
            filePath: '/uploads/cvs/missing.pdf',
            size: 100,
          },
          { mimeType: 'application/pdf', downloadName: 'missing.pdf' },
        ),
      ).rejects.toBeInstanceOf(NotFoundException);

      expect(res.getHeadersSnapshot().has('content-disposition')).toBe(false);
    });

    it('ném InternalServerErrorException nếu stream gặp lỗi I/O khác trước khi gửi header', async () => {
      const res = createMockResponse();
      const failingStream = new Readable({
        read() {
          const err = new Error('Disk I/O failure') as NodeJS.ErrnoException;
          err.code = 'EIO';
          this.destroy(err);
        },
      });

      await expect(
        streamStoredFile(
          res as unknown as Response,
          {
            stream: failingStream,
            filename: 'io.pdf',
            filePath: '/uploads/cvs/io.pdf',
            size: 100,
          },
          { mimeType: 'application/pdf', downloadName: 'io.pdf' },
        ),
      ).rejects.toBeInstanceOf(InternalServerErrorException);
    });
  });
});
