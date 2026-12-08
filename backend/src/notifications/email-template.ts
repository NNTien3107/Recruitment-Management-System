import { NotificationEvent } from './notification-events';

const APPLICATION_STATUS_LABELS: Record<string, string> = {
  APPLIED: 'Đã nộp đơn',
  REVIEWING: 'Đang xem xét',
  INTERVIEW_SCHEDULED: 'Đã lên lịch phỏng vấn',
  OFFERED: 'Đã gửi lời mời nhận việc',
  ACCEPTED: 'Đã chấp nhận',
  REJECTED: 'Không phù hợp',
  WITHDRAWN: 'Đã rút đơn',
};

function formatApplicationStatus(status: string): string {
  return APPLICATION_STATUS_LABELS[status] ?? status;
}

export function renderEmail(fullName: string, event: NotificationEvent) {
  const greeting = `Chào ${fullName},`;
  if (event.type === 'APPLICATION_STATUS_CHANGED') {
    const { jobTitle, previousStatus, status } = event.payload;
    return {
      subject: 'Cập nhật trạng thái hồ sơ ứng tuyển',
      text: `${greeting}\n\nHồ sơ ứng tuyển vị trí ${jobTitle} đã chuyển từ "${formatApplicationStatus(previousStatus)}" sang "${formatApplicationStatus(status)}".`,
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
