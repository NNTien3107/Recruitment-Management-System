import axios from 'axios';
import { api } from '../lib/api';
import { getErrorMessage } from '../lib/errors';

/**
 * Trích xuất tên file gốc (hỗ trợ đầy đủ tiếng Việt UTF-8 theo chuẩn RFC 5987)
 * từ header Content-Disposition của HTTP Response.
 */
export function extractFilenameFromContentDisposition(
  disposition?: string | null,
  fallbackFilename = 'cv-download',
): string {
  if (!disposition) {
    return fallbackFilename;
  }

  // Ưu tiên filename*=UTF-8''... (RFC 5987) để giữ nguyên dấu tiếng Việt
  const utf8Match = /filename\*\s*=\s*UTF-8''([^;\r\n]+)/i.exec(disposition);
  if (utf8Match?.[1]) {
    try {
      const decoded = decodeURIComponent(utf8Match[1].trim().replace(/^["']|["']$/g, ''));
      if (decoded.trim()) {
        return decoded.normalize('NFC').trim();
      }
    } catch {
      // Nếu chuỗi mã hóa không hợp lệ, chuyển sang đọc filename thường
    }
  }

  const quotedMatch = /filename\s*=\s*"([^"]+)"/i.exec(disposition);
  if (quotedMatch?.[1]?.trim()) {
    return quotedMatch[1].trim();
  }

  const plainMatch = /filename\s*=\s*([^;\r\n]+)/i.exec(disposition);
  if (plainMatch?.[1]?.trim()) {
    return plainMatch[1].trim().replace(/^["']|["']$/g, '');
  }

  return fallbackFilename;
}

/**
 * Tải file bảo mật thông qua Axios instance dùng chung (`api`):
 * - Tự động đính kèm header `Authorization: Bearer <accessToken>`.
 * - Tự động refresh access token và thử lại nếu gặp 401 hết hạn.
 * - Tương thích cả môi trường development và production thông qua `VITE_API_URL`.
 */
export async function downloadAuthenticatedFile(
  endpoint: string,
  fallbackFilename = 'cv-download',
): Promise<void> {
  try {
    const res = await api.get<Blob>(endpoint, {
      responseType: 'blob',
    });

    const disposition = (res.headers as Record<string, string | undefined>)['content-disposition'];
    const filename = extractFilenameFromContentDisposition(disposition, fallbackFilename);

    const contentType =
      (res.headers as Record<string, string | undefined>)['content-type'] ||
      'application/octet-stream';
    const blob = res.data instanceof Blob ? res.data : new Blob([res.data], { type: contentType });

    const blobUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    window.setTimeout(() => {
      window.URL.revokeObjectURL(blobUrl);
    }, 1000);
  } catch (error: unknown) {
    if (axios.isAxiosError(error) && error.response?.data instanceof Blob) {
      let serverMessage: string | undefined;
      try {
        const rawText = await error.response.data.text();
        const parsed = JSON.parse(rawText) as { message?: string | string[] };
        if (Array.isArray(parsed.message)) {
          serverMessage = parsed.message.join('. ');
        } else if (typeof parsed.message === 'string' && parsed.message.trim()) {
          serverMessage = parsed.message;
        }
      } catch {
        // Bỏ qua lỗi parse JSON nếu body không phải JSON
      }

      if (serverMessage) {
        throw new Error(serverMessage, { cause: error });
      }
    }

    if (axios.isAxiosError(error)) {
      throw new Error(getErrorMessage(error), { cause: error });
    }

    throw error instanceof Error
      ? error
      : new Error('Không thể tải xuống file CV', { cause: error });
  }
}
