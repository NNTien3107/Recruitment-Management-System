import type {
  ApiResponse,
  CompanySummary,
  JobItem,
  JobStatus,
  PaginatedResponse,
  Role,
} from '../types/models';
import { apiRequest, buildQueryString } from './client';

export interface AdminUserItem {
  id: string;
  email: string;
  fullName: string;
  role: Role;
  isLocked: boolean;
  createdAt: string;
  updatedAt: string;
  company?: Pick<CompanySummary, 'id' | 'name' | 'logoUrl'> | null;
}

export interface QueryAdminUsersParams {
  page?: number;
  pageSize?: number;
  role?: Role | '';
  isLocked?: 'true' | 'false' | '';
  keyword?: string;
}

export interface QueryAdminJobsParams {
  page?: number;
  pageSize?: number;
  status?: JobStatus | '';
  companyId?: string;
  keyword?: string;
}

export interface AdminCompanyItem {
  id: string;
  ownerId: string;
  name: string;
  logoUrl?: string | null;
  address?: string | null;
  industry?: string | null;
  size?: string | null;
  isTrusted: boolean;
  trustedAt?: string | null;
  trustLocked: boolean;
  violationCount: number;
  cleanJobCount: number;
  createdAt: string;
  updatedAt: string;
  owner?: {
    id: string;
    email: string;
    fullName: string;
  };
  _count?: {
    jobs: number;
  };
}

export interface QueryAdminCompaniesParams {
  page?: number;
  pageSize?: number;
  isTrusted?: 'true' | 'false' | '';
  keyword?: string;
}

/**
 * Danh sách người dùng cho Admin quản lý (UC21, FR-31)
 * Kết nối: GET /api/admin/users
 */
export async function fetchAdminUsers(
  params: QueryAdminUsersParams = {},
): Promise<PaginatedResponse<AdminUserItem>> {
  const queryString = buildQueryString({
    page: params.page ?? 1,
    pageSize: params.pageSize ?? 10,
    role: params.role || undefined,
    isLocked: params.isLocked || undefined,
    keyword: params.keyword,
  });

  return apiRequest<PaginatedResponse<AdminUserItem>>(`/admin/users${queryString}`);
}

/**
 * Khóa tài khoản người dùng và thu hồi toàn bộ refresh token (UC22, FR-32, BR-06)
 * Kết nối: PATCH /api/admin/users/:id/lock
 */
export async function lockAdminUser(id: string): Promise<AdminUserItem> {
  const res = await apiRequest<ApiResponse<AdminUserItem>>(
    `/admin/users/${encodeURIComponent(id)}/lock`,
    { method: 'PATCH' },
  );
  return res.data;
}

/**
 * Mở khóa tài khoản người dùng (UC22, FR-32)
 * Kết nối: PATCH /api/admin/users/:id/unlock
 */
export async function unlockAdminUser(id: string): Promise<AdminUserItem> {
  const res = await apiRequest<ApiResponse<AdminUserItem>>(
    `/admin/users/${encodeURIComponent(id)}/unlock`,
    { method: 'PATCH' },
  );
  return res.data;
}

/**
 * Danh sách tin tuyển dụng dành cho Admin kiểm duyệt (UC23, FR-33)
 * Kết nối: GET /api/admin/jobs
 */
export async function fetchAdminJobs(
  params: QueryAdminJobsParams = {},
): Promise<PaginatedResponse<JobItem>> {
  const queryString = buildQueryString({
    page: params.page ?? 1,
    pageSize: params.pageSize ?? 10,
    status: params.status || undefined,
    companyId: params.companyId,
    keyword: params.keyword,
  });

  return apiRequest<PaginatedResponse<JobItem>>(`/admin/jobs${queryString}`);
}

/**
 * Duyệt tin tuyển dụng đang ở trạng thái PENDING (UC23, FR-33)
 * Kết nối: PATCH /api/admin/jobs/:id/approve
 */
export async function approveAdminJob(id: string): Promise<JobItem> {
  const res = await apiRequest<ApiResponse<JobItem>>(
    `/admin/jobs/${encodeURIComponent(id)}/approve`,
    { method: 'PATCH' },
  );
  return res.data;
}

/**
 * Từ chối tin tuyển dụng đang ở trạng thái PENDING kèm lý do (UC23, FR-33)
 * Kết nối: PATCH /api/admin/jobs/:id/reject
 */
export async function rejectAdminJob(id: string, reason: string): Promise<JobItem> {
  const res = await apiRequest<ApiResponse<JobItem>>(
    `/admin/jobs/${encodeURIComponent(id)}/reject`,
    {
      method: 'PATCH',
      body: JSON.stringify({ reason }),
    },
  );
  return res.data;
}

/**
 * Gỡ tin tuyển dụng đã duyệt hoặc đang bị tự ẩn kèm lý do (UC29)
 * Kết nối: PATCH /api/admin/jobs/:id/takedown
 */
export async function takedownAdminJob(id: string, reason: string): Promise<JobItem> {
  const res = await apiRequest<ApiResponse<JobItem>>(
    `/admin/jobs/${encodeURIComponent(id)}/takedown`,
    {
      method: 'PATCH',
      body: JSON.stringify({ reason }),
    },
  );
  return res.data;
}

/**
 * Danh sách công ty dành cho Admin quản lý độ tin cậy (UC29)
 * Kết nối: GET /api/admin/companies
 */
export async function fetchAdminCompanies(
  params: QueryAdminCompaniesParams = {},
): Promise<PaginatedResponse<AdminCompanyItem>> {
  const queryString = buildQueryString({
    page: params.page ?? 1,
    pageSize: params.pageSize ?? 10,
    isTrusted: params.isTrusted || undefined,
    keyword: params.keyword,
  });

  return apiRequest<PaginatedResponse<AdminCompanyItem>>(`/admin/companies${queryString}`);
}

/**
 * Bật trạng thái Công ty tin cậy bằng tay (UC29)
 * Kết nối: PATCH /api/admin/companies/:id/trust
 */
export async function trustAdminCompany(id: string): Promise<AdminCompanyItem> {
  const res = await apiRequest<ApiResponse<AdminCompanyItem>>(
    `/admin/companies/${encodeURIComponent(id)}/trust`,
    { method: 'PATCH' },
  );
  return res.data;
}

/**
 * Tắt và khóa trạng thái Công ty tin cậy bằng tay (UC29)
 * Kết nối: PATCH /api/admin/companies/:id/untrust
 */
export async function untrustAdminCompany(id: string): Promise<AdminCompanyItem> {
  const res = await apiRequest<ApiResponse<AdminCompanyItem>>(
    `/admin/companies/${encodeURIComponent(id)}/untrust`,
    { method: 'PATCH' },
  );
  return res.data;
}
