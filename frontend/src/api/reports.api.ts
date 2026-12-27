import type {
  ApiResponse,
  ApprovalSource,
  JobStatus,
  PaginatedResponse,
  ReportReason,
  ReportStatus,
  ResolveReportAction,
} from '../types/models';
import { apiRequest, buildQueryString } from './client';

export interface CreateJobReportPayload {
  reason: ReportReason;
  description?: string;
}

export interface CreatedJobReport {
  id: string;
  jobId: string;
  reason: ReportReason;
  description?: string | null;
  status: ReportStatus;
  createdAt: string;
}

export interface AdminReportEntry {
  id: string;
  reason: ReportReason;
  description?: string | null;
  status: ReportStatus;
  createdAt: string;
  resolvedAt?: string | null;
  reporter: {
    id: string;
    fullName: string;
    email: string;
  };
  resolvedBy?: {
    id: string;
    fullName: string;
    email: string;
  } | null;
}

export interface AdminReportedJobGroup {
  jobId: string;
  job: {
    id: string;
    title: string;
    status: JobStatus;
    approvalSource?: ApprovalSource | null;
    hiddenByReportsAt?: string | null;
    rejectReason?: string | null;
    createdAt: string;
    company: {
      id: string;
      name: string;
      logoUrl?: string | null;
      isTrusted: boolean;
      violationCount: number;
    };
  };
  reportCount: number;
  isAutoHidden: boolean;
  latestReportAt?: string | null;
  reasonCounts: Partial<Record<ReportReason, number>>;
  reports: AdminReportEntry[];
}

export interface QueryAdminReportsParams {
  page?: number;
  pageSize?: number;
  status?: ReportStatus;
  keyword?: string;
}

export interface ResolveJobReportsPayload {
  action: ResolveReportAction;
  reason?: string;
}

export interface ResolveJobReportsResult {
  action: ResolveReportAction;
  resolvedCount: number;
  restored?: boolean;
  trustGranted?: boolean;
}

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  SCAM: 'Lừa đảo / Thu phí trái phép',
  MISLEADING: 'Thông tin sai lệch',
  DUPLICATE: 'Tin trùng lặp / Spam',
  INAPPROPRIATE: 'Nội dung không phù hợp',
  OTHER: 'Lý do khác',
};

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  OPEN: 'Đang chờ xử lý',
  RESOLVED: 'Đã gỡ tin',
  DISMISSED: 'Đã bỏ qua',
};

/**
 * Ứng viên báo cáo tin tuyển dụng vi phạm (UC28, BR-10)
 * POST /api/jobs/:id/report
 */
export async function reportJob(
  jobId: string,
  payload: CreateJobReportPayload,
): Promise<CreatedJobReport> {
  const res = await apiRequest<ApiResponse<CreatedJobReport>>(
    `/jobs/${encodeURIComponent(jobId)}/report`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}

/**
 * Admin xem danh sách tin bị báo cáo gom theo tin (UC29)
 * GET /api/admin/reports
 */
export async function fetchAdminReports(
  params: QueryAdminReportsParams = {},
): Promise<PaginatedResponse<AdminReportedJobGroup>> {
  const queryString = buildQueryString({
    page: params.page ?? 1,
    pageSize: params.pageSize ?? 10,
    status: params.status ?? 'OPEN',
    keyword: params.keyword,
  });

  return apiRequest<PaginatedResponse<AdminReportedJobGroup>>(`/admin/reports${queryString}`);
}

/**
 * Admin xử lý các báo cáo đang mở của một tin tuyển dụng (UC29)
 * POST /api/admin/jobs/:id/reports/resolve
 */
export async function resolveAdminJobReports(
  jobId: string,
  payload: ResolveJobReportsPayload,
): Promise<ResolveJobReportsResult> {
  const res = await apiRequest<ApiResponse<ResolveJobReportsResult>>(
    `/admin/jobs/${encodeURIComponent(jobId)}/reports/resolve`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
  return res.data;
}
