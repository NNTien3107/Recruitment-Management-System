import { AxiosError, AxiosHeaders } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../lib/api';
import { downloadAuthenticatedFile, extractFilenameFromContentDisposition } from './file-download';

describe('file-download utilities', () => {
  const getSpy = vi.spyOn(api, 'get');
  const originalCreateObjectURL = window.URL.createObjectURL;
  const originalRevokeObjectURL = window.URL.revokeObjectURL;

  beforeEach(() => {
    getSpy.mockReset();
    window.URL.createObjectURL = vi.fn(() => 'blob:http://localhost:5173/test-cv');
    window.URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    window.URL.createObjectURL = originalCreateObjectURL;
    window.URL.revokeObjectURL = originalRevokeObjectURL;
  });

  describe('extractFilenameFromContentDisposition', () => {
    it('ưu tiên giải mã tên file tiếng Việt từ filename*=UTF-8 (RFC 5987)', () => {
      const header =
        'attachment; filename="Nguyen Van A - Ho so.pdf"; filename*=UTF-8\'\'Nguy%E1%BB%85n%20V%C4%83n%20A%20-%20H%E1%BB%93%20s%C6%A1.pdf';
      expect(extractFilenameFromContentDisposition(header, 'fallback.pdf')).toBe(
        'Nguyễn Văn A - Hồ sơ.pdf',
      );
    });

    it('dùng filename thường khi không có filename*', () => {
      const header = 'attachment; filename="Resume_2026.docx"';
      expect(extractFilenameFromContentDisposition(header, 'fallback.docx')).toBe(
        'Resume_2026.docx',
      );
    });

    it('trả về fallback khi thiếu header Content-Disposition', () => {
      expect(extractFilenameFromContentDisposition(undefined, 'Hồ sơ gốc.pdf')).toBe(
        'Hồ sơ gốc.pdf',
      );
    });
  });

  describe('downloadAuthenticatedFile', () => {
    it('gọi qua Axios instance có gắn token với responseType=blob và kích hoạt tải xuống đúng tên tiếng Việt', async () => {
      const clickSpy = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => undefined);

      const pdfBlob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
      getSpy.mockResolvedValue({
        data: pdfBlob,
        status: 200,
        statusText: 'OK',
        headers: {
          'content-type': 'application/pdf',
          'content-disposition':
            'attachment; filename="Ho so.pdf"; filename*=UTF-8\'\'H%E1%BB%93%20s%C6%A1.pdf',
        },
        config: { headers: new AxiosHeaders() },
      });

      await downloadAuthenticatedFile('/cvs/cv-123/download', 'fallback.pdf');

      expect(getSpy).toHaveBeenCalledWith('/cvs/cv-123/download', { responseType: 'blob' });
      expect(window.URL.createObjectURL).toHaveBeenCalledWith(pdfBlob);
      expect(clickSpy).toHaveBeenCalledTimes(1);

      clickSpy.mockRestore();
    });

    it('giải mã thông báo lỗi JSON bên trong Blob khi API trả về 403/404', async () => {
      const errorJsonBlob = new Blob(
        [
          JSON.stringify({
            success: false,
            statusCode: 403,
            message: 'Bạn không có quyền tải xuống CV này',
          }),
        ],
        { type: 'application/json' },
      );

      const axiosErr = new AxiosError(
        'Request failed with status code 403',
        'ERR_BAD_REQUEST',
        { headers: new AxiosHeaders() },
        {},
        {
          data: errorJsonBlob,
          status: 403,
          statusText: 'Forbidden',
          headers: {},
          config: { headers: new AxiosHeaders() },
        },
      );

      getSpy.mockRejectedValue(axiosErr);

      await expect(downloadAuthenticatedFile('/cvs/cv-123/download')).rejects.toThrow(
        'Bạn không có quyền tải xuống CV này',
      );
    });
  });
});
