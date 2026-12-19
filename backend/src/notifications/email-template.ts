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

const interviewCopy = {
  INTERVIEW_SCHEDULED: {
    subject: 'Thư mời phỏng vấn',
    introduction: 'Chúng tôi trân trọng mời Quý ứng viên tham gia buổi phỏng vấn.',
    timeLabel: 'Thời gian phỏng vấn',
    closing: 'Vui lòng tham dự theo thời gian và địa điểm hoặc liên kết nêu trên.',
  },
  INTERVIEW_RESCHEDULED: {
    subject: 'Thông báo thay đổi lịch phỏng vấn',
    introduction: 'Chúng tôi xin thông báo lịch phỏng vấn của Quý ứng viên đã được cập nhật.',
    timeLabel: 'Thời gian phỏng vấn mới',
    closing: 'Vui lòng tham dự theo thông tin đã cập nhật. Chúng tôi xin lỗi vì sự bất tiện.',
  },
  INTERVIEW_CANCELLED: {
    subject: 'Thông báo hủy lịch phỏng vấn',
    introduction: 'Chúng tôi xin thông báo buổi phỏng vấn dưới đây đã được hủy.',
    timeLabel: 'Thời gian đã hẹn',
    closing: 'Chúng tôi xin lỗi vì sự bất tiện và cảm ơn Quý ứng viên đã dành thời gian sắp xếp.',
  },
};

export function renderEmail(fullName: string, event: NotificationEvent) {
  const greeting = `Kính gửi ${fullName},`;
  const signature = 'Trân trọng,\nHệ thống Quản lý Tuyển dụng';

  if (event.type === 'APPLICATION_STATUS_CHANGED') {
    const { jobTitle, previousStatus, status } = event.payload;
    const previousLabel = statusLabels[previousStatus] ?? previousStatus;
    const currentLabel = statusLabels[status] ?? status;
    const closing =
      status === 'REJECTED'
        ? 'Cảm ơn Quý ứng viên đã quan tâm và dành thời gian nộp hồ sơ.'
        : 'Quý ứng viên có thể theo dõi tiến độ tại mục Lịch sử ứng tuyển trên hệ thống.';
    return {
      subject: 'Cập nhật trạng thái hồ sơ ứng tuyển',
      text: [
        greeting,
        `Chúng tôi xin thông báo hồ sơ ứng tuyển của Quý ứng viên cho vị trí ${jobTitle} đã chuyển từ “${previousLabel}” sang “${currentLabel}”.`,
        closing,
        signature,
      ].join('\n\n'),
    };
  }
  if (event.type === 'APPLICATION_WITHDRAWN') {
    const { candidateName, jobTitle, reason } = event.payload;
    const reasonLine = reason ? `\nLý do rút đơn: ${reason}` : '';
    return {
      subject: 'Ứng viên đã rút đơn ứng tuyển',
      text: `Chào ${fullName},\n\nỨng viên ${candidateName} đã rút đơn ứng tuyển vị trí ${jobTitle}.${reasonLine}`,
    };
  }
  if (event.type === 'JOB_AUTO_APPROVED') {
    const { jobTitle } = event.payload;
    return {
      subject: 'Tin tuyển dụng đã được tự động duyệt',
      text: [
        greeting,
        `Tin tuyển dụng “${jobTitle}” của công ty bạn đã được tự động phê duyệt và hiển thị công khai nhờ trạng thái Công ty tin cậy.`,
        signature,
      ].join('\n\n'),
    };
  }
  if (event.type === 'JOB_HIDDEN_BY_REPORTS') {
    const { jobTitle } = event.payload;
    return {
      subject: 'Tin tuyển dụng tạm ẩn do nhận nhiều báo cáo',
      text: [
        greeting,
        `Tin tuyển dụng “${jobTitle}” đã tạm thời chuyển sang trạng thái chờ duyệt do nhận nhiều báo cáo từ ứng viên. Quản trị viên sẽ xem xét và phản hồi trong thời gian sớm nhất.`,
        signature,
      ].join('\n\n'),
    };
  }
  if (event.type === 'JOB_TAKEN_DOWN') {
    const { jobTitle, reason } = event.payload;
    return {
      subject: 'Tin tuyển dụng đã bị gỡ bỏ',
      text: [
        greeting,
        `Tin tuyển dụng “${jobTitle}” đã bị quản trị viên gỡ bỏ khỏi hệ thống.\nLý do: ${reason}`,
        signature,
      ].join('\n\n'),
    };
  }
  if (event.type === 'COMPANY_TRUST_GRANTED') {
    const { companyName } = event.payload;
    return {
      subject: 'Công ty đã đạt trạng thái Công ty tin cậy',
      text: [
        greeting,
        `Chúc mừng! Công ty ${companyName} đã đạt trạng thái Công ty tin cậy. Các tin tuyển dụng tiếp theo của công ty sẽ được tự động phê duyệt khi gửi đăng.`,
        signature,
      ].join('\n\n'),
    };
  }
  if (event.type === 'COMPANY_TRUST_REVOKED') {
    const { companyName, reason } = event.payload;
    const reasonLine = reason ? `\nLý do: ${reason}` : '';
    return {
      subject: 'Trạng thái Công ty tin cậy đã bị thu hồi',
      text: [
        greeting,
        `Trạng thái Công ty tin cậy của ${companyName} đã bị thu hồi.${reasonLine}\nCác tin tuyển dụng mới sẽ quay lại quy trình chờ quản trị viên duyệt thủ công.`,
        signature,
      ].join('\n\n'),
    };
  }

  const { jobTitle, scheduledAt, location } = event.payload;
  const time = new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(new Date(scheduledAt));
  const { subject, introduction, timeLabel, closing } = interviewCopy[event.type];
  return {
    subject,
    text: [
      greeting,
      introduction,
      [
        `Vị trí ứng tuyển: ${jobTitle}`,
        `${timeLabel}: ${time} (UTC)`,
        `Địa điểm hoặc liên kết phỏng vấn: ${location}`,
      ].join('\n'),
      closing,
      signature,
    ].join('\n\n'),
  };
}
