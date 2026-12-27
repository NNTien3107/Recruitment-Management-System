import { api } from '../../lib/api';
import type { ApiResponse, PaginationMeta } from '../../lib/types';

export interface CandidateInterview {
  id: string;
  jobTitle: string;
  scheduledAt: string;
  location: string;
  status: 'SCHEDULED' | 'PAST' | 'CANCELLED';
}

export async function fetchMyInterviews(page: number, signal: AbortSignal) {
  const { data } = await api.get<ApiResponse<CandidateInterview[]> & { meta: PaginationMeta }>(
    '/candidate/interviews',
    { params: { page, pageSize: 20 }, signal },
  );
  return data;
}
