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
      text: [
        greeting,
        `Ứng viên ${candidateName} đã rút đơn ứng tuyển vị trí ${jobTitle}.${reasonLine}`,
        signature,
      ].join('\n\n'),
    };
  }
  if (event.type === 'JOB_AUTO_APPROVED') {
    const { jobTitle } = event.payload;
    return {
      subject: 'Tin tuyển dụng đã được tự động duyệt',
      text: [
        greeting,
        `Hệ thống đã tự động duyệt tin tuyển dụng “${jobTitle}” vì Quý công ty có trạng thái tin cậy.`,
        'Quý công ty có thể kiểm tra nội dung và thời hạn đăng tin trong mục Quản lý tin đăng.',
        signature,
      ].join('\n\n'),
    };
  }
  if (event.type === 'JOB_HIDDEN_BY_REPORTS') {
    const { jobTitle } = event.payload;
    return {
      subject: 'Tin tuyển dụng tạm ẩn để xem xét báo cáo',
      text: [
        greeting,
        `Sau khi nhận được báo cáo từ ứng viên, hệ thống đã tạm ẩn tin tuyển dụng “${jobTitle}” và chuyển tin về trạng thái chờ duyệt.`,
        'Quản trị viên sẽ xem xét các báo cáo trước khi quyết định khôi phục hoặc gỡ tin.',
        signature,
      ].join('\n\n'),
    };
  }
  if (event.type === 'JOB_REJECTED') {
    const { jobTitle, reason } = event.payload;
    return {
      subject: 'Thông báo từ chối tin tuyển dụng',
      text: [
        greeting,
        `Quản trị viên đã từ chối tin tuyển dụng “${jobTitle}”.\nLý do từ chối\n${reason.trim()}`,
        'Quý công ty vui lòng rà soát, chỉnh sửa nội dung và gửi lại tin để được xét duyệt.',
        signature,
      ].join('\n\n'),
    };
  }
  if (event.type === 'JOB_TAKEN_DOWN') {
    const { jobTitle, reason } = event.payload;
    return {
      subject: 'Thông báo gỡ tin tuyển dụng',
      text: [
        greeting,
        `Quản trị viên đã gỡ tin tuyển dụng “${jobTitle}”.\nLý do gỡ tin\n${reason.trim()}`,
        'Quý công ty vui lòng rà soát và chỉnh sửa nội dung trước khi gửi lại tin để xét duyệt.',
        signature,
      ].join('\n\n'),
    };
  }
  if (event.type === 'COMPANY_TRUST_GRANTED') {
    const { companyName } = event.payload;
    return {
      subject: 'Thông báo cấp trạng thái công ty tin cậy',
      text: [
        greeting,
        `Doanh nghiệp “${companyName}” đã được cấp trạng thái công ty tin cậy.`,
        'Trong thời gian duy trì trạng thái này, hệ thống sẽ tự động duyệt các tin tuyển dụng mới khi Quý công ty gửi đăng.',
        signature,
      ].join('\n\n'),
    };
  }
  if (event.type === 'COMPANY_TRUST_REVOKED') {
    const { companyName, reason } = event.payload;
    const reasonLine = reason?.trim() ? `\nLý do thu hồi\n${reason.trim()}` : '';
    return {
      subject: 'Thông báo thu hồi trạng thái công ty tin cậy',
      text: [
        greeting,
        `Doanh nghiệp “${companyName}” đã bị thu hồi trạng thái công ty tin cậy.${reasonLine}`,
        'Các tin tuyển dụng mới của Quý công ty sẽ cần quản trị viên phê duyệt trước khi hiển thị công khai.',
        signature,
      ].join('\n\n'),
    };
  }

  const { jobTitle, scheduledAt, location } = event.payload;
  const time = new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'full',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(new Date(scheduledAt));
  const { subject, introduction, timeLabel, closing } = interviewCopy[event.type];
  return {
    subject,
    text: [
      greeting,
      introduction,
      [
        `Vị trí ứng tuyển: ${jobTitle}`,
        `${timeLabel}: ${time} (GMT+7)`,
        `Địa điểm hoặc liên kết phỏng vấn: ${location}`,
      ].join('\n'),
      closing,
      signature,
    ].join('\n\n'),
  };
}
