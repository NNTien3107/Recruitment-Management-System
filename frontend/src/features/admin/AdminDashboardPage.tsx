import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import {
  ArrowUpRightIcon,
  BriefcaseIcon,
  FileTextIcon,
  UsersIcon,
} from '../../components/ui/Icons';
import { api } from '../../lib/api';
import { getErrorMessage } from '../../lib/errors';
import type { ApiResponse } from '../../lib/types';
import { useAuth } from '../auth/auth-context';

interface AdminOverview {
  userCount: number;
  jobCount: number;
  applicationCount: number | null;
}

const numberFormat = new Intl.NumberFormat('vi-VN');

export function AdminDashboardPage() {
  const { user } = useAuth();
  const overview = useQuery({
    queryKey: ['admin', user?.id, 'dashboard'],
    enabled: Boolean(user),
    staleTime: 0,
    queryFn: async ({ signal }) => {
      const { data } = await api.get<ApiResponse<AdminOverview>>('/admin/dashboard', { signal });
      return data.data;
    },
  });

  if (!user) return null;

  return (
    <section className="space-y-6" aria-labelledby="admin-dashboard-title">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Quản trị hệ thống
          </p>
          <h1 id="admin-dashboard-title" className="mt-1 text-2xl font-bold text-slate-950">
            Tổng quan hệ thống
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/admin/jobs"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white no-underline hover:bg-slate-800 hover:no-underline"
          >
            <span>Duyệt tin tuyển dụng</span>
            <ArrowUpRightIcon size={14} />
          </Link>
          <Link
            to="/admin/users"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 no-underline hover:border-slate-300 hover:bg-slate-50 hover:no-underline"
          >
            <span>Quản lý người dùng</span>
          </Link>
        </div>
      </div>

      {overview.isPending && (
        <div className="grid gap-4 sm:grid-cols-3" role="status">
          <span className="sr-only">Đang tải số liệu…</span>
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white p-5"
            >
              <div className="h-3.5 w-24 rounded bg-slate-200" />
              <div className="mt-4 h-8 w-20 rounded bg-slate-200" />
            </div>
          ))}
        </div>
      )}

      {overview.isError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4">
          <p role="alert" className="text-sm text-red-700">
            {getErrorMessage(overview.error)}
          </p>
          <Button size="sm" variant="secondary" onClick={() => void overview.refetch()}>
            Tải lại
          </Button>
        </div>
      )}

      {overview.isSuccess && (
        <dl className="grid gap-4 sm:grid-cols-3">
          {[
            {
              label: 'Người dùng',
              value: overview.data.userCount,
              icon: <UsersIcon size={18} />,
              to: '/admin/users',
            },
            {
              label: 'Tin tuyển dụng',
              value: overview.data.jobCount,
              icon: <BriefcaseIcon size={18} />,
              to: '/admin/jobs',
            },
            {
              label: 'Đơn ứng tuyển',
              value: overview.data.applicationCount,
              icon: <FileTextIcon size={18} />,
              to: null,
            },
          ].map(({ label, value, icon, to }) => (
            <div
              key={label}
              className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
            >
              <div className="flex items-center justify-between">
                <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  {label}
                </dt>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  {icon}
                </span>
              </div>
              <div className="flex items-end justify-between gap-2">
                <dd
                  className={
                    value === null
                      ? 'text-sm font-medium text-slate-500'
                      : 'text-3xl font-bold tracking-tight text-slate-950 tabular-nums'
                  }
                >
                  {value === null ? 'Chưa có dữ liệu' : numberFormat.format(value)}
                </dd>
                {to && (
                  <Link
                    to={to}
                    className="inline-flex items-center gap-0.5 text-xs font-medium text-slate-500 no-underline hover:text-slate-950 hover:no-underline"
                  >
                    Chi tiết
                    <ArrowUpRightIcon size={13} />
                  </Link>
                )}
              </div>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
