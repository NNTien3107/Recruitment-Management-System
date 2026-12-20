import type { Role } from '../features/auth/types';

export interface NavItem {
  to: string;
  label: string;
}

/** Mỗi người thêm menu của module mình vào đây. */
export const navItemsByRole: Record<Role, NavItem[]> = {
  CANDIDATE: [
    { to: '/jobs', label: 'Tìm việc làm' },
    { to: '/candidate/applications', label: 'Lịch sử ứng tuyển' },
    { to: '/candidate/cvs', label: 'Quản lý CV' },
    { to: '/candidate/profile', label: 'Hồ sơ cá nhân' },
    { to: '/candidate/interviews', label: 'Lịch phỏng vấn' },
    { to: '/candidate/notifications', label: 'Thông báo' },
  ],
  RECRUITER: [
    { to: '/recruiter/dashboard', label: 'Tổng quan tuyển dụng' },
    { to: '/jobs', label: 'Việc làm công khai' },
    { to: '/recruiter/jobs', label: 'Quản lý tin đăng' },
    { to: '/recruiter/applicants', label: 'Hồ sơ ứng viên' },
    { to: '/recruiter/interviews', label: 'Lịch phỏng vấn' },
    { to: '/recruiter/company', label: 'Hồ sơ công ty' },
  ],
  ADMIN: [
    { to: '/admin/dashboard', label: 'Tổng quan hệ thống' },
    { to: '/admin/jobs', label: 'Duyệt tin tuyển dụng' },
    { to: '/admin/reports', label: 'Báo cáo vi phạm' },
    { to: '/admin/companies', label: 'Công ty tin cậy' },
    { to: '/admin/users', label: 'Quản lý người dùng' },
    { to: '/admin/audit-logs', label: 'Nhật ký hoạt động' },
  ],
};
