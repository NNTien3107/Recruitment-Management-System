import { api } from '../../lib/api';
import type { ApiResponse } from '../../lib/types';
import type { AuditLog } from './types';

export interface AuditLogFilters {
  action: string;
  from: string; // yyyy-mm-dd (giờ địa phương), rỗng nếu không lọc
  to: string;
}

export async function fetchAuditLogs(params: AuditLogFilters & { page: number; pageSize: number }) {
  const { action, from, to, page, pageSize } = params;
  const res = await api.get<ApiResponse<AuditLog[]>>('/admin/audit-logs', {
    params: {
      page,
      pageSize,
      action: action || undefined,
      // Đổi ngày địa phương sang mốc thời gian ISO để lọc đúng theo múi giờ người dùng
      from: from ? new Date(`${from}T00:00:00`).toISOString() : undefined,
      to: to ? new Date(`${to}T23:59:59.999`).toISOString() : undefined,
    },
  });
  return res.data;
}
