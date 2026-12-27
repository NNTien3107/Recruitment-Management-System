import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import type { ApplicationStatus } from '../../api/applicationApi';
import { StatusBadge } from '../../components/common/StatusBadge';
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
  applicationCount: number;
  applicationsByStatus: { status: ApplicationStatus; count: number }[];
  applicationsByMonth: { month: string; count: number }[];
}

const numberFormat = new Intl.NumberFormat('vi-VN');
const percentageFormat = new Intl.NumberFormat('vi-VN', {
  style: 'percent',
  maximumFractionDigits: 1,
});
const monthFormat = new Intl.DateTimeFormat('vi-VN', {
  month: '2-digit',
  year: 'numeric',
  timeZone: 'UTC',
});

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
        <>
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
              <dd className="text-3xl font-bold tracking-tight text-slate-950 tabular-nums">
                {numberFormat.format(overview.data.applicationCount)}
              </dd>
            </div>
          </dl>
          <ApplicationMetrics overview={overview.data} />
        </>
      )}
    </section>
  );
}

function ApplicationMetrics({ overview }: { overview: RecruiterOverview }) {
  const { applicationCount, applicationsByStatus, applicationsByMonth } = overview;
  const maxMonthlyCount = Math.max(1, ...applicationsByMonth.map(({ count }) => count));

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section
        className="rounded-xl border border-slate-200 bg-white p-5"
        aria-labelledby="application-status-title"
      >
        <h2 id="application-status-title" className="font-semibold text-slate-950">
          Đơn ứng tuyển theo trạng thái
        </h2>
        <table className="mt-3 w-full text-sm">
          <thead className="border-b border-slate-200 text-slate-600">
            <tr>
              <th scope="col" className="pb-2 text-left font-medium">
                Trạng thái
              </th>
              <th scope="col" className="pb-2 text-right font-medium">
                Số đơn
              </th>
              <th scope="col" className="pb-2 text-right font-medium">
                Tỷ lệ
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 tabular-nums">
            {applicationsByStatus.map(({ status, count }) => (
              <tr key={status}>
                <th scope="row" className="py-2 text-left">
                  <StatusBadge status={status} />
                </th>
                <td className="text-right">{numberFormat.format(count)}</td>
                <td className="text-right">
                  {percentageFormat.format(applicationCount > 0 ? count / applicationCount : 0)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section
        className="rounded-xl border border-slate-200 bg-white p-5"
        aria-labelledby="application-month-title"
      >
        <h2 id="application-month-title" className="font-semibold text-slate-950">
          Đơn ứng tuyển trong 6 tháng gần nhất
        </h2>
        <dl className="mt-4 space-y-3 text-sm tabular-nums">
          {applicationsByMonth.map(({ month, count }) => (
            <div key={month} className="grid grid-cols-[5rem_1fr] items-center gap-3">
              <dt className="text-slate-600">
                <time dateTime={month}>
                  {monthFormat.format(new Date(`${month}-01T00:00:00Z`))}
                </time>
              </dt>
              <dd className="grid grid-cols-[1fr_3rem] items-center gap-3">
                <div aria-hidden="true" className="h-2 rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-blue-600"
                    style={{ width: `${(count / maxMonthlyCount) * 100}%` }}
                  />
                </div>
                <span className="text-right font-semibold text-slate-900">
                  {numberFormat.format(count)}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
