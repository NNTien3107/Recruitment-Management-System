import { NotificationEvent } from './notification-events';

const statusLabels: Readonly<Partial<Record<string, string>>> = {
  APPLIED: 'Đã nộp',
  REVIEWING: 'Đang xem xét',
  INTERVIEW_SCHEDULED: 'Đã lên lịch phỏng vấn',
  OFFERED: 'Đã gửi lời mời nhận việc',
  ACCEPTED: 'Đã chấp nhận',
  REJECTED: 'Đã từ chối',
  WITHDRAWN: 'Đã rút đơn',
};

export function renderEmail(fullName: string, event: NotificationEvent) {
  const greeting = `Chào ${fullName},`;
  if (event.type === 'APPLICATION_STATUS_CHANGED') {
    const { jobTitle, previousStatus, status } = event.payload;
    const previousLabel = statusLabels[previousStatus] ?? previousStatus;
    const currentLabel = statusLabels[status] ?? status;
    return {
      subject: 'Cập nhật trạng thái hồ sơ ứng tuyển',
      text: `${greeting}\n\nHồ sơ ứng tuyển vị trí ${jobTitle} đã chuyển từ ${previousLabel} sang ${currentLabel}.`,
    };
  }
  if (event.type === 'APPLICATION_WITHDRAWN') {
    const { candidateName, jobTitle } = event.payload;
    return {
      subject: 'Ứng viên đã rút đơn ứng tuyển',
      text: `${greeting}\n\nỨng viên ${candidateName} đã rút đơn ứng tuyển vị trí ${jobTitle}.`,
    };
  }

  if (event.type === 'APPLICATION_WITHDRAWN') {
    const { jobTitle, candidateName, reason } = event.payload;
    const reasonLine = reason ? `\nLý do rút đơn: ${reason}` : '';
    return {
      subject: 'Ứng viên đã rút hồ sơ ứng tuyển',
      text: `${greeting}\n\nỨng viên ${candidateName} đã rút hồ sơ ứng tuyển cho vị trí ${jobTitle}.${reasonLine}`,
    };
  }

  const subjects = {
    INTERVIEW_SCHEDULED: 'Lịch phỏng vấn mới',
    INTERVIEW_RESCHEDULED: 'Lịch phỏng vấn đã thay đổi',
    INTERVIEW_CANCELLED: 'Lịch phỏng vấn đã hủy',
  };
  const { jobTitle, scheduledAt, location } = event.payload;
  const time = new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(new Date(scheduledAt));
  const subject = subjects[event.type];
  return {
    subject,
    text: `${greeting}\n\n${subject} cho vị trí ${jobTitle}.\nThời gian: ${time} (UTC)\nĐịa điểm hoặc liên kết: ${location}`,
  };
}
