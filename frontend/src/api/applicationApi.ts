import { api } from '../lib/api';
import type { ApiResponse, PaginationMeta } from '../lib/types';
import { downloadAuthenticatedFile } from '../utils/file-download';
import type { CandidateProfile } from './candidateApi';
import type { CvItem } from './cvApi';

export type ApplicationStatus =
  | 'APPLIED'
  | 'REVIEWING'
  | 'INTERVIEW_SCHEDULED'
  | 'OFFERED'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'WITHDRAWN';

export interface StatusHistoryItem {
  id: string;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus;
  changedById: string;
  note?: string | null;
  createdAt: string;
  changedBy?: {
    id: string;
    fullName: string;
    role: string;
  };
}

export interface ApplicationItem {
  id: string;
  candidateId: string;
  jobId: string;
  cvId: string;
  coverLetter?: string | null;
  status: ApplicationStatus;
  createdAt: string;
  updatedAt: string;
  job?: {
    id: string;
    title: string;
    status: string;
    deadline?: string | null;
  };
  candidate?: {
    id: string;
    email: string;
    fullName: string;
    candidateProfile?: CandidateProfile | null;
  };
  cv?: CvItem;
  statusHistory?: StatusHistoryItem[];
}

export interface PaginatedResult<T> {
  data: T[];
  meta: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface QueryApplicationsParams {
  page?: number;
  pageSize?: number;
  status?: ApplicationStatus;
  keyword?: string;
}

export const applicationApi = {
  // Candidate
  async applyJob(dto: {
    jobId: string;
    cvId: string;
    coverLetter?: string;
  }): Promise<ApplicationItem> {
    const res = await api.post<ApiResponse<ApplicationItem>>('/applications', dto);
    return res.data.data;
  },

  async getMyApplications(
    params?: QueryApplicationsParams,
  ): Promise<PaginatedResult<ApplicationItem>> {
    const res = await api.get<ApiResponse<ApplicationItem[]>>('/applications/my-history', {
      params,
    });
    const items = res.data.data;
    const meta: PaginationMeta = res.data.meta ?? {
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 10,
      total: items.length,
      totalPages: 1,
    };

    return {
      data: items,
      meta,
    };
  },

  async getMyApplicationDetail(id: string): Promise<ApplicationItem> {
    const res = await api.get<ApiResponse<ApplicationItem>>(`/applications/${id}`);
    return res.data.data;
  },

  /**
   * Rút đơn ứng tuyển (UC11 - FR-13).
   * Chỉ khả dụng khi đơn chưa ở trạng thái kết thúc (ACCEPTED, REJECTED, WITHDRAWN).
   */
  async withdrawApplication(id: string, reason?: string): Promise<ApplicationItem> {
    const res = await api.post<ApiResponse<ApplicationItem>>(`/applications/${id}/withdraw`, {
      reason,
    });
    return res.data.data;
  },

  // Recruiter
  async getJobApplications(
    jobId: string,
    params?: QueryApplicationsParams,
  ): Promise<PaginatedResult<ApplicationItem>> {
    const res = await api.get<ApiResponse<ApplicationItem[]>>(
      `/recruiter/jobs/${jobId}/applications`,
      { params },
    );
    const items = res.data.data;
    const meta: PaginationMeta = res.data.meta ?? {
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 10,
      total: items.length,
      totalPages: 1,
    };

    return {
      data: items,
      meta,
    };
  },

  async getRecruiterApplicationDetail(id: string): Promise<ApplicationItem> {
    const res = await api.get<ApiResponse<ApplicationItem>>(`/recruiter/applications/${id}`);
    return res.data.data;
  },

  async updateStatus(
    id: string,
    dto: { status: ApplicationStatus; note?: string },
  ): Promise<ApplicationItem> {
    const res = await api.patch<ApiResponse<ApplicationItem>>(
      `/recruiter/applications/${id}/status`,
      dto,
    );
    return res.data.data;
  },

  async downloadApplicantCv(applicationId: string, fallbackFilename?: string): Promise<void> {
    await downloadAuthenticatedFile(
      `/recruiter/applications/${applicationId}/cv`,
      fallbackFilename || 'applicant-cv.pdf',
    );
  },

  getApplicantCvDownloadUrl(applicationId: string): string {
    const base = (api.defaults.baseURL ?? '/api').replace(/\/+$/, '');
    return `${base}/recruiter/applications/${applicationId}/cv`;
  },
};
