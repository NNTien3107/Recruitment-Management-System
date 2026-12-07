import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import {
  ArrowUpRightIcon,
  BriefcaseIcon,
  BuildingIcon,
  FileTextIcon,
} from '../../components/ui/Icons';
import { api } from '../../lib/api';
import { getErrorMessage } from '../../lib/errors';
import type { ApiResponse } from '../../lib/types';
import { useAuth } from '../auth/auth-context';

interface RecruiterOverview {
  jobCount: number;
  applicationCount: number | null;
}

const numberFormat = new Intl.NumberFormat('vi-VN');

export function RecruiterDashboardPage() {
  const { user } = useAuth();
  const overview = useQuery({
    queryKey: ['recruiter', user?.id, 'dashboard'],
    enabled: Boolean(user),
    staleTime: 0,
    queryFn: async ({ signal }) => {
      const { data } = await api.get<ApiResponse<RecruiterOverview>>('/jobs/my-overview', {
        signal,
      });
      return data.data;
    },
  });

  if (!user) return null;

  return (
    <section className="space-y-6" aria-labelledby="recruiter-dashboard-title">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Không gian nhà tuyển dụng
          </p>
          <h1 id="recruiter-dashboard-title" className="mt-1 text-2xl font-bold text-slate-950">
            Tổng quan tuyển dụng
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/recruiter/jobs"
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white no-underline hover:bg-slate-800 hover:no-underline"
          >
            <span>Quản lý tin đăng</span>
            <ArrowUpRightIcon size={14} />
          </Link>
          <Link
            to="/recruiter/company"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 no-underline hover:border-slate-300 hover:bg-slate-50 hover:no-underline"
          >
            <BuildingIcon size={14} />
            <span>Hồ sơ công ty</span>
          </Link>
        </div>
      </div>

      {overview.isPending && (
        <div className="grid gap-4 sm:grid-cols-2" role="status">
          <span className="sr-only">Đang tải số liệu…</span>
          {Array.from({ length: 2 }).map((_, idx) => (
            <div
              key={idx}
              className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white p-5"
            >
              <div className="h-3.5 w-36 rounded bg-slate-200" />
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
        <dl className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300">
            <div className="flex items-center justify-between">
              <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                Tin tuyển dụng của công ty bạn
              </dt>
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                <BriefcaseIcon size={18} />
              </span>
            </div>
            <div className="flex items-end justify-between">
              <dd className="text-3xl font-bold tracking-tight text-slate-950 tabular-nums">
                {numberFormat.format(overview.data.jobCount)}
              </dd>
              <Link
                to="/recruiter/jobs"
                className="inline-flex items-center gap-0.5 text-xs font-medium text-slate-500 no-underline hover:text-slate-950 hover:no-underline"
              >
                Xem danh sách
                <ArrowUpRightIcon size={13} />
              </Link>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300">
            <div className="flex items-center justify-between">
              <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                Đơn ứng tuyển
              </dt>
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                <FileTextIcon size={18} />
              </span>
            </div>
            {overview.data.applicationCount === null ? (
              <dd className="text-sm text-slate-500">
                Thống kê chi tiết đơn ứng tuyển sẽ hiển thị khi có dữ liệu.
              </dd>
            ) : (
              <dd className="text-3xl font-bold tracking-tight text-slate-950 tabular-nums">
                {numberFormat.format(overview.data.applicationCount)}
              </dd>
            )}
          </div>
        </dl>
      )}
    </section>
  );
}
