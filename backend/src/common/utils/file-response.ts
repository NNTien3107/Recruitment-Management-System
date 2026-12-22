import { InternalServerErrorException, NotFoundException } from '@nestjs/common';
import type { Response } from 'express';
import * as path from 'path';
import type { StoredFile } from '../storage';

function stripControlChars(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code > 0x1f && code !== 0x7f) {
      out += input[i];
    }
  }
  return out;
}

function isLatin1MojibakeCandidate(input: string): boolean {
  let hasHighLatin1 = false;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code > 0xff) {
      return false;
    }
    if (code >= 0x80) {
      hasHighLatin1 = true;
    }
  }
  return hasHighLatin1;
}

/**
 * Khôi phục tên file gốc UTF-8 tiếng Việt khi Multer/Busboy giải mã header multipart theo Latin-1,
 * đồng thời chuẩn hóa NFC và đảm bảo phần mở rộng khớp với định dạng file đã xác thực.
 */
export function normalizeUploadedFilename(rawName?: string, verifiedExtension?: string): string {
  const ext = verifiedExtension ? verifiedExtension.toLowerCase() : '';

  if (!rawName || !rawName.trim()) {
    return `cv${ext}`;
  }

  // Loại bỏ đường dẫn thư mục (nếu trình duyệt cũ gửi kèm đường dẫn) và ký tự điều khiển
  const rawBase = rawName.replace(/\\/g, '/').split('/').pop() || '';
  const base = stripControlChars(rawBase).trim();

  if (!base) {
    return `cv${ext}`;
  }

  let decoded = base;
  if (isLatin1MojibakeCandidate(base)) {
    try {
      const bytes = Buffer.from(base, 'latin1');
      decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      decoded = base;
    }
  }

  decoded = decoded.normalize('NFC').trim();

  if (!ext) {
    return decoded || 'cv';
  }

  const currentExt = path.extname(decoded);
  if (currentExt.toLowerCase() === ext) {
    return decoded;
  }

  const stem = currentExt ? decoded.slice(0, -currentExt.length).trim() : decoded;
  return `${stem || 'cv'}${ext}`;
}

export function toAsciiFilenameFallback(filename: string): string {
  const ascii = filename
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^\x20-\x7E]/g, '_')
    .replace(/["\\;]/g, '_')
    .trim();

  return ascii || 'cv-download';
}

export function encodeRFC5987ValueChars(value: string): string {
  return encodeURIComponent(value).replace(
    /['()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

export function buildContentDisposition(originalName: string): string {
  const cleanName =
    stripControlChars(originalName || 'cv-download')
      .normalize('NFC')
      .trim() || 'cv-download';

  const asciiFallback = toAsciiFilenameFallback(cleanName);
  const utf8Encoded = encodeRFC5987ValueChars(cleanName);

  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${utf8Encoded}`;
}

/**
 * Truyền luồng dữ liệu file ra HTTP Response an toàn:
 * - Chờ chunk đầu tiên (hoặc sự kiện end của file rỗng) mới ghi header để nếu mở file lỗi,
 *   AllExceptionsFilter vẫn trả về JSON chuẩn (404/500) mà không hỏng response.
 * - Tự đóng file descriptor khi client hủy kết nối giữa chừng.
 * - Bắt mọi lỗi stream để không làm sập tiến trình Node/NestJS.
 */
export async function streamStoredFile(
  res: Response,
  storedFile: StoredFile,
  options: {
    mimeType?: string;
    downloadName: string;
    disposition?: 'attachment' | 'inline';
    cacheControl?: string;
  },
): Promise<void> {
  const { stream } = storedFile;

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    let headersPrepared = false;

    const applyDownloadHeaders = () => {
      if (headersPrepared || res.headersSent) {
        headersPrepared = true;
        return;
      }
      headersPrepared = true;
      res.setHeader('Content-Type', options.mimeType || 'application/octet-stream');
      if (typeof storedFile.size === 'number' && storedFile.size >= 0) {
        res.setHeader('Content-Length', String(storedFile.size));
      }
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (options.disposition === 'inline') {
        res.setHeader('Content-Disposition', 'inline');
        if (options.cacheControl) {
          res.setHeader('Cache-Control', options.cacheControl);
        }
      } else {
        res.setHeader('Content-Disposition', buildContentDisposition(options.downloadName));
        res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
      }
    };

    const cleanup = () => {
      stream.off('data', onData);
      stream.off('end', onEnd);
      stream.off('error', onStreamError);
      res.off('drain', onDrain);
      res.off('close', onResClose);
      res.off('error', onResError);
      res.off('finish', onResFinish);
    };

    const finishResolve = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve();
    };

    const onDrain = () => {
      stream.resume();
    };

    const onData = (chunk: Buffer | string) => {
      applyDownloadHeaders();
      const canContinue = res.write(chunk);
      if (!canContinue) {
        stream.pause();
      }
    };

    const onEnd = () => {
      applyDownloadHeaders();
      res.end();
      finishResolve();
    };

    const onStreamError = (err: NodeJS.ErrnoException) => {
      if (settled) return;
      settled = true;
      cleanup();
      stream.destroy();

      if (!headersPrepared && !res.headersSent) {
        reject(
          err.code === 'ENOENT'
            ? new NotFoundException('Không tìm thấy file CV trên hệ thống lưu trữ')
            : new InternalServerErrorException('Lỗi đọc luồng dữ liệu khi tải file CV'),
        );
      } else {
        if (!res.destroyed) {
          res.destroy();
        }
        resolve();
      }
    };

    const onResClose = () => {
      stream.destroy();
      finishResolve();
    };

    const onResError = () => {
      stream.destroy();
      finishResolve();
    };

    const onResFinish = () => {
      finishResolve();
    };

    stream.on('data', onData);
    stream.on('end', onEnd);
    stream.on('error', onStreamError);
    res.on('drain', onDrain);
    res.on('close', onResClose);
    res.on('error', onResError);
    res.on('finish', onResFinish);
  });
}
