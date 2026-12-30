import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { fetchPublicJobs } from '../api/jobs.api';
import {
  ArrowUpRightIcon,
  BanknoteIcon,
  BriefcaseIcon,
  BuildingIcon,
  CheckCircleIcon,
  MapPinIcon,
  SearchIcon,
} from '../components/ui/Icons';
import { useAuth } from '../features/auth/auth-context';
import type { JobItem } from '../types/models';
import {
  formatDate,
  formatSalary,
  JOB_LEVEL_LABELS,
  JOB_TYPE_LABELS,
  LOCATION_OPTIONS,
} from '../utils/formatters';

const POPULAR_SKILLS = ['NodeJS', 'NestJS', 'React', 'TypeScript', 'PostgreSQL', 'Docker', 'AWS'];

function LatestJobsSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
      {Array.from({ length: 6 }).map((_, idx) => (
        <div key={idx} className="animate-pulse rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-start gap-3">
            <div className="h-11 w-11 shrink-0 rounded-lg bg-slate-200" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-3/4 rounded bg-slate-200" />
              <div className="h-3.5 w-1/2 rounded bg-slate-100" />
            </div>
          </div>
          <div className="mt-4 flex gap-2">
            <div className="h-5 w-24 rounded bg-slate-100" />
            <div className="h-5 w-20 rounded bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function HomePage() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [keyword, setKeyword] = useState('');
  const [location, setLocation] = useState('');

  const [latestJobs, setLatestJobs] = useState<JobItem[]>([]);
  const [totalJobs, setTotalJobs] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loadLatest = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await fetchPublicJobs({ page: 1, pageSize: 6, sort: 'newest' });
        if (!cancelled) {
          setLatestJobs(res.data);
          setTotalJobs(res.meta.total);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error
              ? err.message
              : 'Không thể tải danh sách việc làm mới nhất. Vui lòng thử lại sau.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadLatest();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleQuickSearch = (e: FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (keyword.trim()) params.set('keyword', keyword.trim());
    if (location.trim()) params.set('location', location.trim());
    const qs = params.toString();
    void navigate(qs ? `/jobs?${qs}` : '/jobs');
  };

  const handleSkillClick = (skill: string) => {
    const params = new URLSearchParams({ skills: skill });
    void navigate(`/jobs?${params.toString()}`);
  };

  const recruiterTarget =
    user?.role === 'RECRUITER' ? '/recruiter/jobs' : user ? '/jobs' : '/register';

  return (
    <div className="space-y-12 py-4 sm:py-6">
      {/* Hero Section */}
      <section className="rounded-2xl border border-slate-200 bg-white px-6 py-10 sm:px-10 sm:py-14">
        <div className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600">
            <CheckCircleIcon size={13} className="text-emerald-600" />
            <span>Tin tuyển dụng được kiểm duyệt minh bạch</span>
          </div>

          <h1 className="mt-5 text-3xl leading-tight font-extrabold tracking-tight text-slate-950 sm:text-4xl lg:text-[42px]">
            Tìm công việc phù hợp,
            <br className="hidden sm:inline" /> nhanh và trực quan hơn.
          </h1>

          <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">
            Khám phá cơ hội việc làm từ các doanh nghiệp uy tín với trải nghiệm lọc nhanh và xem chi
            tiết tức thì trên cùng một màn hình.
          </p>

          {/* Quick Search Bar */}
          <form
            onSubmit={handleQuickSearch}
            className="mx-auto mt-8 flex max-w-2xl flex-col gap-2 sm:flex-row"
          >
            <div className="grid flex-1 grid-cols-1 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-slate-900 focus-within:ring-2 focus-within:ring-slate-900/10 sm:grid-cols-[1.4fr_1fr] sm:divide-x sm:divide-y-0">
              <label className="flex items-center gap-2.5 px-3.5 py-2.5">
                <SearchIcon size={16} className="shrink-0 text-slate-400" />
                <span className="sr-only">Từ khóa việc làm</span>
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="Vị trí, kỹ năng hoặc công ty..."
                  className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
              </label>

              <label className="flex items-center gap-2.5 px-3.5 py-2.5">
                <MapPinIcon size={16} className="shrink-0 text-slate-400" />
                <span className="sr-only">Địa điểm</span>
                <select
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full cursor-pointer bg-transparent text-sm text-slate-900 focus:outline-none"
                >
                  <option value="">Tất cả địa điểm</option>
                  {LOCATION_OPTIONS.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <button
              type="submit"
              className="inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-slate-900 px-6 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
            >
              <SearchIcon size={15} />
              <span>Tìm việc</span>
            </button>
          </form>

          {/* Popular Skills */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <span className="text-xs font-medium text-slate-400">Kỹ năng phổ biến:</span>
            {POPULAR_SKILLS.map((skill) => (
              <button
                key={skill}
                type="button"
                onClick={() => handleSkillClick(skill)}
                className="cursor-pointer rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-slate-900 hover:bg-slate-900 hover:text-white"
              >
                {skill}
              </button>
            ))}
          </div>
        </div>

        {/* Architectural Stats Strip */}
        <dl className="mx-auto mt-10 grid max-w-3xl grid-cols-1 divide-y divide-slate-200 border-t border-slate-200 pt-8 text-center sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="py-3 sm:py-0">
            <dt className="text-xs font-medium text-slate-500">Việc làm đang mở</dt>
            <dd className="mt-1 text-2xl font-bold text-slate-950 tabular-nums">
              {totalJobs === null ? '—' : new Intl.NumberFormat('vi-VN').format(totalJobs)}
            </dd>
          </div>
          <div className="py-3 sm:py-0">
            <dt className="text-xs font-medium text-slate-500">Trạng thái tin đăng</dt>
            <dd className="mt-1 text-2xl font-bold text-slate-950">100% duyệt</dd>
          </div>
          <div className="py-3 sm:py-0">
            <dt className="text-xs font-medium text-slate-500">Trải nghiệm tìm kiếm</dt>
            <dd className="mt-1 text-2xl font-bold text-slate-950">Split-View</dd>
          </div>
        </dl>
      </section>

      {/* Latest Jobs Showcase */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
              Cập nhật mới nhất
            </p>
            <h2 className="mt-1 text-2xl font-bold text-slate-950">Việc làm nổi bật</h2>
          </div>
          <Link
            to="/jobs"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 no-underline transition-colors hover:border-slate-900 hover:bg-slate-900 hover:text-white hover:no-underline"
          >
            <span>Xem tất cả việc làm</span>
            <ArrowUpRightIcon size={14} />
          </Link>
        </div>

        {loading ? (
          <LatestJobsSkeleton />
        ) : loadError ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-8 text-center">
            <p className="text-sm font-medium text-red-700">{loadError}</p>
            <Link
              to="/jobs"
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white no-underline hover:bg-slate-800 hover:no-underline"
            >
              Mở trang tìm kiếm việc làm
            </Link>
          </div>
        ) : latestJobs.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-700">
              Chưa có tin tuyển dụng nào được hiển thị.
            </p>
            <Link
              to="/jobs"
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white no-underline hover:bg-slate-800 hover:no-underline"
            >
              Mở trang tìm kiếm việc làm
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {latestJobs.map((job) => (
              <Link
                key={job.id}
                to={`/jobs?selected=${encodeURIComponent(job.id)}`}
                className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 no-underline transition-all hover:border-slate-900 hover:shadow-sm hover:no-underline"
              >
                <div>
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                      {job.company?.logoUrl ? (
                        <img
                          src={job.company.logoUrl}
                          alt={job.company.name}
                          className="h-full w-full object-contain p-1"
                        />
                      ) : (
                        <span className="text-sm font-bold text-slate-700">
                          {(job.company?.name || 'C').charAt(0).toUpperCase()}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3 className="line-clamp-2 text-[15px] leading-snug font-semibold text-slate-950 group-hover:text-blue-700">
                        {job.title}
                      </h3>
                      <p className="mt-0.5 truncate text-xs font-medium text-slate-500">
                        {job.company?.name ?? 'Doanh nghiệp ẩn danh'}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                      <BanknoteIcon size={13} />
                      {formatSalary(job.salaryMin, job.salaryMax)}
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <MapPinIcon size={13} />
                      {job.location}
                    </span>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <div className="flex flex-wrap gap-1.5">
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      {JOB_TYPE_LABELS[job.jobType]}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      {JOB_LEVEL_LABELS[job.level]}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {formatDate(job.approvedAt || job.createdAt)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Dual Role CTA */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
          <div>
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-900">
              <BriefcaseIcon size={18} />
            </span>
            <h3 className="mt-4 text-lg font-bold text-slate-950">Dành cho Ứng viên</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Lọc việc làm theo kỹ năng, mức lương, cấp bậc và xem nhanh mô tả công việc ngay trong
              không gian Split-View không cần chuyển trang.
            </p>
          </div>
          <div className="mt-6">
            <Link
              to="/jobs"
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white no-underline hover:bg-slate-800 hover:no-underline"
            >
              <span>Khám phá việc làm</span>
              <ArrowUpRightIcon size={14} />
            </Link>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-950 p-6 text-white sm:p-8">
          <div>
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white">
              <BuildingIcon size={18} />
            </span>
            <h3 className="mt-4 text-lg font-bold text-white">Dành cho Nhà tuyển dụng</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Xây dựng hồ sơ doanh nghiệp chuyên nghiệp, đăng tin tuyển dụng và theo dõi quy trình
              duyệt tin tập trung trên một nền tảng.
            </p>
          </div>
          <div className="mt-6">
            <Link
              to={recruiterTarget}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-4 py-2.5 text-xs font-semibold text-slate-950 no-underline hover:bg-slate-100 hover:no-underline"
            >
              <span>{user?.role === 'RECRUITER' ? 'Quản lý tin đăng' : 'Bắt đầu tuyển dụng'}</span>
              <ArrowUpRightIcon size={14} />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
