const labels: Record<string, string> = {
  USER_REGISTERED: 'Đăng ký tài khoản',
  LOGIN_SUCCESS: 'Đăng nhập thành công',
  LOGIN_FAILED: 'Đăng nhập thất bại',
  LOGIN_BLOCKED: 'Đăng nhập bị chặn (tài khoản bị khóa)',
  LOGOUT: 'Đăng xuất',
  TOKEN_REUSE_DETECTED: 'Phát hiện dùng lại refresh token',
  USER_LOCKED: 'Khóa tài khoản',
  USER_UNLOCKED: 'Mở khóa tài khoản',
  JOB_APPROVED: 'Duyệt tin tuyển dụng',
  JOB_AUTO_APPROVED: 'Tự động duyệt tin (Công ty tin cậy)',
  JOB_UPDATED_BY_TRUSTED: 'Công ty tin cậy sửa tin đã duyệt',
  JOB_REJECTED: 'Từ chối tin tuyển dụng',
  JOB_TAKEN_DOWN: 'Gỡ tin tuyển dụng',
  JOB_CLOSED: 'Đóng tin tuyển dụng',
  COMPANY_TRUST_GRANTED: 'Cấp trạng thái Công ty tin cậy',
  COMPANY_TRUST_REVOKED: 'Thu hồi trạng thái Công ty tin cậy',
  APPLICATION_STATUS_CHANGED: 'Đổi trạng thái đơn ứng tuyển',
  INTERVIEW_SCHEDULED: 'Tạo lịch phỏng vấn',
  INTERVIEW_RESCHEDULED: 'Dời lịch phỏng vấn',
  INTERVIEW_CANCELLED: 'Hủy lịch phỏng vấn',
};

export const auditActionOptions = Object.entries(labels).map(([value, label]) => ({
  value,
  label,
}));

/** Hành động chưa có nhãn thì hiển thị nguyên mã. */
export const actionLabel = (action: string) => labels[action] ?? action;
