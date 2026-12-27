export interface VietnamWorksDetailExtract {
  jobDescription: string | null;
  jobRequirement: string | null;
  companyProfile: string | null;
}

/**
 * Giải mã toàn bộ chunk dạng `<hexId>:T<hexByteLen>,<payload>` trong luồng Next.js RSC Flight.
 * Trong RSC Flight, ngay sau một T-chunk có thể là T-chunk kế tiếp mà không có ký tự xuống dòng,
 * nên cần duyệt tuần tự theo đúng độ dài byte UTF-8.
 */
export function parseNextRscTextChunks(flightStream: string): Map<string, string> {
  const buf = Buffer.from(flightStream, 'utf8');
  const textChunks = new Map<string, string>();
  let pos = 0;

  while (pos < buf.length) {
    const head = buf.subarray(pos, Math.min(pos + 32, buf.length)).toString('utf8');
    const match = head.match(/^([0-9a-f]+):T([0-9a-f]+),/);
    if (match) {
      const id = match[1];
      const byteLen = parseInt(match[2], 16);
      const headerBytes = Buffer.byteLength(match[0], 'utf8');
      const contentStart = pos + headerBytes;
      if (Number.isFinite(byteLen) && byteLen >= 0 && contentStart + byteLen <= buf.length) {
        const content = buf.subarray(contentStart, contentStart + byteLen).toString('utf8');
        textChunks.set(id, content);
        pos = contentStart + byteLen;
        continue;
      }
    }

    const nextNewline = buf.indexOf(0x0a, pos);
    if (nextNewline === -1) break;
    pos = nextNewline + 1;
  }

  return textChunks;
}

/**
 * Nối toàn bộ các payload `self.__next_f.push([1,"..."])` từ HTML trang chi tiết Next.js App Router.
 */
export function extractNextFlightStream(html: string): string {
  const regex = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g;
  const parts: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = regex.exec(html)) !== null) {
    try {
      parts.push(JSON.parse(`"${match[1]}"`) as string);
    } catch {
      // Bỏ qua chunk không hợp lệ
    }
  }

  return parts.join('');
}

function resolveFlightStringField(
  flightStream: string,
  textChunks: Map<string, string>,
  fieldName: string,
): string | null {
  const pattern = new RegExp(`"${fieldName}":"((?:[^"\\\\]|\\\\.)*)"`, 'g');
  let bestCandidate: string | null = null;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(flightStream)) !== null) {
    let rawValue: string;
    try {
      rawValue = JSON.parse(`"${match[1]}"`) as string;
    } catch {
      continue;
    }

    let resolved = rawValue;
    if (rawValue.startsWith('$')) {
      const chunkId = rawValue.slice(1);
      const chunkContent = textChunks.get(chunkId);
      if (chunkContent !== undefined) {
        resolved = chunkContent;
      } else {
        continue;
      }
    }

    if (resolved && (!bestCandidate || resolved.length > bestCandidate.length)) {
      bestCandidate = resolved;
    }
  }

  return bestCandidate;
}

/**
 * Trích xuất nội dung đầy đủ (`jobDescription`, `jobRequirement`, `companyProfile`)
 * từ trang chi tiết HTML của VietnamWorks (hỗ trợ cả RSC App Router lẫn JSON-LD dự phòng).
 */
export function extractVietnamWorksDetailFromHtml(html: string): VietnamWorksDetailExtract {
  const flightStream = extractNextFlightStream(html);
  const textChunks = parseNextRscTextChunks(flightStream);

  let jobDescription = resolveFlightStringField(flightStream, textChunks, 'jobDescription');
  const jobRequirement = resolveFlightStringField(flightStream, textChunks, 'jobRequirement');
  const companyProfile = resolveFlightStringField(flightStream, textChunks, 'companyProfile');

  // Dự phòng: đọc JSON-LD JobPosting nếu VietnamWorks thay đổi cấu trúc RSC
  if (!jobDescription) {
    const ldRegex = /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;
    let ldMatch: RegExpExecArray | null;
    while ((ldMatch = ldRegex.exec(html)) !== null) {
      try {
        const parsed = JSON.parse(ldMatch[1]) as { '@type'?: string; description?: string };
        if (parsed['@type'] === 'JobPosting' && typeof parsed.description === 'string') {
          jobDescription = parsed.description;
          break;
        }
      } catch {
        // Bỏ qua block JSON-LD không hợp lệ
      }
    }
  }

  return {
    jobDescription,
    jobRequirement,
    companyProfile,
  };
}
