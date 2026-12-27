/**
 * Tên các hành động được ghi nhật ký. Mỗi module tự thêm hành động của mình vào đây.
 * Quy ước đặt tên: ĐỐI_TƯỢNG_HÀNH_ĐỘNG (viết hoa, gạch dưới).
 */
export const AuditAction = {
  // Auth
  USER_REGISTERED: 'USER_REGISTERED',
  LOGIN_SUCCESS: 'LOGIN_SUCCESS',
  LOGIN_FAILED: 'LOGIN_FAILED',
  LOGIN_BLOCKED: 'LOGIN_BLOCKED', // tài khoản bị khóa cố đăng nhập
  LOGOUT: 'LOGOUT',
  TOKEN_REUSE_DETECTED: 'TOKEN_REUSE_DETECTED', // nghi ngờ bị đánh cắp refresh token
  // Admin
  USER_LOCKED: 'USER_LOCKED',
  USER_UNLOCKED: 'USER_UNLOCKED',
  JOB_APPROVED: 'JOB_APPROVED',
  JOB_REJECTED: 'JOB_REJECTED',
  JOB_TAKEN_DOWN: 'JOB_TAKEN_DOWN',
  COMPANY_TRUST_GRANTED: 'COMPANY_TRUST_GRANTED',
  COMPANY_TRUST_REVOKED: 'COMPANY_TRUST_REVOKED',
  // Recruiter
  JOB_AUTO_APPROVED: 'JOB_AUTO_APPROVED',
  JOB_UPDATED_BY_TRUSTED: 'JOB_UPDATED_BY_TRUSTED',
  JOB_CLOSED: 'JOB_CLOSED',
  APPLICATION_STATUS_CHANGED: 'APPLICATION_STATUS_CHANGED',
  INTERVIEW_SCHEDULED: 'INTERVIEW_SCHEDULED',
  INTERVIEW_RESCHEDULED: 'INTERVIEW_RESCHEDULED',
  INTERVIEW_CANCELLED: 'INTERVIEW_CANCELLED',
} as const;

export type AuditAction = (typeof AuditAction)[keyof typeof AuditAction];

/** Loại đối tượng bị tác động (tên model). */
export const AuditEntity = {
  USER: 'User',
  COMPANY: 'Company',
  JOB: 'Job',
  APPLICATION: 'Application',
  INTERVIEW: 'Interview',
} as const;

export type AuditEntity = (typeof AuditEntity)[keyof typeof AuditEntity];
