export const VIETNAM_TIME_ZONE = 'Asia/Ho_Chi_Minh';

const vietnamDateFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: VIETNAM_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/**
 * Trả về ngày lịch theo múi giờ Việt Nam (Asia/Ho_Chi_Minh) ở định dạng YYYY-MM-DD.
 */
export function getVietnamDateString(date: Date): string {
  const parts = vietnamDateFormatter.formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value ?? '';
  const month = parts.find((p) => p.type === 'month')?.value ?? '';
  const day = parts.find((p) => p.type === 'day')?.value ?? '';
  return `${year}-${month}-${day}`;
}

/**
 * Trả về thời điểm bắt đầu ngày hiện tại theo giờ Việt Nam (00:00:00.000+07:00).
 * Mọi hạn nộp rơi vào ngày hôm nay hoặc tương lai theo lịch Việt Nam đều >= mốc này.
 */
export function getStartOfVietnamDay(now: Date = new Date()): Date {
  const vnDate = getVietnamDateString(now);
  return new Date(`${vnDate}T00:00:00.000+07:00`);
}

/**
 * Kiểm tra hạn nộp hồ sơ còn hiệu lực theo ngày lịch Việt Nam (BR-03).
 * Tin tuyển dụng vẫn nhận đơn xuyên suốt ngày hạn nộp đến hết 23:59:59.999 giờ Việt Nam.
 */
export function isVietnamDeadlineActive(
  deadline: Date | string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (deadline == null) {
    return true;
  }

  const parsed = deadline instanceof Date ? deadline : new Date(deadline);
  if (Number.isNaN(parsed.getTime())) {
    return false;
  }

  return getVietnamDateString(parsed) >= getVietnamDateString(now);
}
