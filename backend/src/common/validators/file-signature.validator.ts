import { BadRequestException } from '@nestjs/common';

export const MAX_CV_SIZE = 5 * 1024 * 1024; // 5 MB

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_DIR_SIGNATURE = 0x02014b50;
const MIN_EOCD_SIZE = 22;
const MAX_ZIP_COMMENT_SIZE = 0xffff;

export interface ValidatedFileInfo {
  mimeType: string;
  extension: '.pdf' | '.docx';
}

/**
 * Kiểm tra cấu trúc PKZIP Central Directory để xác nhận file thực sự là tài liệu Word OOXML (.docx),
 * không chấp nhận file .zip / .xlsx / .pptx / .jar bất kỳ đổi đuôi thành .docx,
 * và không phụ thuộc vào phần mở rộng tên file do client gửi lên.
 */
export function isDocxBuffer(buffer: Buffer): boolean {
  // Chữ ký Local File Header đầu file: PK\x03\x04
  if (
    buffer.length < MIN_EOCD_SIZE ||
    buffer[0] !== 0x50 ||
    buffer[1] !== 0x4b ||
    buffer[2] !== 0x03 ||
    buffer[3] !== 0x04
  ) {
    return false;
  }

  // Tìm End of Central Directory (EOCD) từ cuối buffer ngược lên
  const minSearchOffset = Math.max(0, buffer.length - MIN_EOCD_SIZE - MAX_ZIP_COMMENT_SIZE);
  let eocdOffset = -1;

  for (let i = buffer.length - MIN_EOCD_SIZE; i >= minSearchOffset; i--) {
    if (buffer.readUInt32LE(i) === EOCD_SIGNATURE) {
      const commentLength = buffer.readUInt16LE(i + 20);
      if (i + MIN_EOCD_SIZE + commentLength <= buffer.length) {
        eocdOffset = i;
        break;
      }
    }
  }

  if (eocdOffset === -1) {
    return false;
  }

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const cdSize = buffer.readUInt32LE(eocdOffset + 12);
  const cdOffset = buffer.readUInt32LE(eocdOffset + 16);

  if (totalEntries === 0 || cdSize === 0 || cdOffset + cdSize > eocdOffset) {
    return false;
  }

  let hasContentTypes = false;
  let hasWordDocument = false;
  let pos = cdOffset;
  const cdEnd = cdOffset + cdSize;
  let parsedEntries = 0;

  while (pos + 46 <= cdEnd && parsedEntries < totalEntries) {
    if (buffer.readUInt32LE(pos) !== CENTRAL_DIR_SIGNATURE) {
      return false;
    }

    const fileNameLength = buffer.readUInt16LE(pos + 28);
    const extraFieldLength = buffer.readUInt16LE(pos + 30);
    const fileCommentLength = buffer.readUInt16LE(pos + 32);

    const nameStart = pos + 46;
    const nameEnd = nameStart + fileNameLength;
    if (nameEnd > cdEnd) {
      return false;
    }

    const entryName = buffer
      .subarray(nameStart, nameEnd)
      .toString('utf8')
      .replace(/\\/g, '/')
      .toLowerCase();

    if (entryName === '[content_types].xml') {
      hasContentTypes = true;
    } else if (
      entryName === 'word/document.xml' ||
      (entryName.startsWith('word/') && entryName.endsWith('.xml'))
    ) {
      hasWordDocument = true;
    }

    if (hasContentTypes && hasWordDocument) {
      return true;
    }

    pos = nameEnd + extraFieldLength + fileCommentLength;
    parsedEntries++;
  }

  return hasContentTypes && hasWordDocument;
}

export function validateCvFile(file?: {
  buffer?: Buffer;
  originalname?: string;
  size?: number;
}): ValidatedFileInfo {
  if (!file || !file.buffer || !Buffer.isBuffer(file.buffer)) {
    throw new BadRequestException('Vui lòng chọn file CV để tải lên');
  }

  const buffer = file.buffer;

  // Kiểm tra dung lượng thực tế, không tin kích thước client gửi lên
  if (buffer.length > MAX_CV_SIZE) {
    throw new BadRequestException('Kích thước file CV không được vượt quá 5MB');
  }

  if (buffer.length < 5) {
    throw new BadRequestException('Nội dung file không hợp lệ hoặc bị hỏng');
  }

  // PDF (%PDF-)
  const isPdf =
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d;

  if (isPdf) {
    return {
      mimeType: 'application/pdf',
      extension: '.pdf',
    };
  }

  // DOCX (OOXML WordprocessingML bên trong container PKZIP)
  if (isDocxBuffer(buffer)) {
    return {
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      extension: '.docx',
    };
  }

  throw new BadRequestException(
    'Định dạng file không được hỗ trợ. Hệ thống chỉ chấp nhận file CV định dạng PDF hoặc DOCX',
  );
}
