import { useContext, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { fetchPublicJobs } from '../api/jobs.api';
import { ApplyJobModal, type ApplyJobTarget } from '../components/common/ApplyJobModal';
import { ExpandableText } from '../components/common/ExpandableText';
import { ReportJobModal } from '../components/common/ReportJobModal';
import { AppLink } from '../components/Router';
import {
  ArrowUpRightIcon,
  BanknoteIcon,
  BriefcaseIcon,
  BuildingIcon,
  CheckCircleIcon,
  ClockIcon,
  ExternalLinkIcon,
  GlobeIcon,
  LayersIcon,
  MapPinIcon,
  SearchIcon,
  SlidersIcon,
  XIcon,
} from '../components/ui/Icons';
import { toSafeHttpUrl } from '../utils/url';
import { AuthContext } from '../features/auth/auth-context';
import type {
  JobItem,
  JobLevel,
  JobSort,
  JobType,
  PaginationMeta,
  QueryJobsParams,
} from '../types/models';
import {
  formatDate,
  formatSalary,
  JOB_LEVEL_LABELS,
  JOB_SORT_LABELS,
  JOB_TYPE_LABELS,
  LOCATION_OPTIONS,
} from '../utils/formatters';

const POPULAR_SKILLS = ['NodeJS', 'NestJS', 'React', 'TypeScript', 'PostgreSQL', 'Docker', 'AWS'];

function JobListSkeleton() {
  return (
    <div className="divide-y divide-slate-200/80" aria-busy="true" aria-label="Đang tải việc làm">
      {Array.from({ length: 6 }).map((_, idx) => (
        <div key={idx} className="animate-pulse p-4">
          <div className="flex items-start gap-3">
            <div className="h-11 w-11 shrink-0 rounded-lg bg-slate-200" />
            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="h-4 w-3/4 rounded bg-slate-200" />
              <div className="h-3.5 w-1/2 rounded bg-slate-100" />
              <div className="flex gap-2 pt-1">
                <div className="h-5 w-24 rounded bg-slate-100" />
                <div className="h-5 w-16 rounded bg-slate-100" />
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function JobDetailSkeleton() {
  return (
    <div className="animate-pulse p-8">
      <div className="flex items-start gap-4 border-b border-slate-200 pb-6">
        <div className="h-14 w-14 rounded-xl bg-slate-200" />
        <div className="flex-1 space-y-3">
          <div className="h-6 w-2/3 rounded bg-slate-200" />
          <div className="h-4 w-1/3 rounded bg-slate-100" />
        </div>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="h-16 rounded-lg bg-slate-200/70" />
        ))}
      </div>
      <div className="mt-8 space-y-3">
        <div className="h-4 w-1/4 rounded bg-slate-200" />
        <div className="h-3.5 w-full rounded bg-slate-100" />
        <div className="h-3.5 w-5/6 rounded bg-slate-100" />
        <div className="h-3.5 w-4/5 rounded bg-slate-100" />
      </div>
    </div>
  );
}

export function JobsSearchPage() {
  const navigate = useNavigate();
  const routerLocation = useLocation();
  const auth = useContext(AuthContext);
  const [searchParams] = useSearchParams();

  const initialKeyword = searchParams.get('keyword') ?? '';
  const initialSkills = searchParams.get('skills') ?? '';
  const initialLocation = searchParams.get('location') ?? '';
  const initialSelectedId = searchParams.get('selected');

  // Trạng thái form lọc
  const [keyword, setKeyword] = useState(initialKeyword);
  const [skills, setSkills] = useState(initialSkills);
  const [location, setLocation] = useState(initialLocation);
  const [jobType, setJobType] = useState<JobType | ''>('');
  const [level, setLevel] = useState<JobLevel | ''>('');
  const [salaryMin, setSalaryMin] = useState<string>('');
  const [salaryMax, setSalaryMax] = useState<string>('');
  const [sort, setSort] = useState<JobSort>('newest');
  const [pageSize, setPageSize] = useState<number>(10);
  const [showSalaryFilter, setShowSalaryFilter] = useState<boolean>(false);

  // Bộ lọc đang áp dụng
  const [appliedFilters, setAppliedFilters] = useState<QueryJobsParams>({
    page: 1,
    pageSize: 10,
    keyword: initialKeyword.trim() || undefined,
    skills: initialSkills.trim() || undefined,
    location: initialLocation.trim() || undefined,
    sort: 'newest',
  });
  const [reloadKey, setReloadKey] = useState<number>(0);

  // Dữ liệu trả về từ API
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Job đang được chọn trong Split-View (cột phải)
  const [selectedJobId, setSelectedJobId] = useState<string | null>(initialSelectedId);

  // Đồng bộ lại state khi URL search params thay đổi (điều hướng / Back / Forward)
  const searchParamsKey = searchParams.toString();
  const [prevSearchParamsKey, setPrevSearchParamsKey] = useState(searchParamsKey);
  if (searchParamsKey !== prevSearchParamsKey) {
    const nextKeyword = searchParams.get('keyword') ?? '';
    const nextSkills = searchParams.get('skills') ?? '';
    const nextLocation = searchParams.get('location') ?? '';
    const nextSelected = searchParams.get('selected');

    setPrevSearchParamsKey(searchParamsKey);
    setKeyword(nextKeyword);
    setSkills(nextSkills);
    setLocation(nextLocation);
    if (nextSelected !== null) {
      setSelectedJobId(nextSelected);
    }
    setAppliedFilters((prev) => ({
      ...prev,
      page: 1,
      keyword: nextKeyword.trim() || undefined,
      skills: nextSkills.trim() || undefined,
      location: nextLocation.trim() || undefined,
    }));
  }
  const [applyModalJob, setApplyModalJob] = useState<ApplyJobTarget | null>(null);
  const [appliedJobIds, setAppliedJobIds] = useState<Set<string>>(() => new Set());
  const [reportModalJob, setReportModalJob] = useState<{ id: string; title: string } | null>(null);
  const [reportedJobIds, setReportedJobIds] = useState<Set<string>>(() => new Set());
  const [applyFeedback, setApplyFeedback] = useState<{
    jobId: string;
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const handleOpenApply = (job: JobItem) => {
    if (appliedJobIds.has(job.id)) return;
    if (auth?.status === 'loading') return;

    if (!auth?.user) {
      navigate('/login', { state: { from: routerLocation } });
      return;
    }

    if (auth.user.role !== 'CANDIDATE') {
      setApplyFeedback({
        jobId: job.id,
        type: 'error',
        text: 'Chỉ tài khoản Ứng viên mới có thể nộp hồ sơ ứng tuyển.',
      });
      return;
    }

    setApplyFeedback(null);
    setApplyModalJob({
      id: job.id,
      title: job.title,
      companyName: job.company?.name,
    });
  };

  useEffect(() => {
    let cancelled = false;
    const fetchJobs = async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await fetchPublicJobs(appliedFilters);
        if (!cancelled) {
          setJobs(response.data);
          setMeta(response.meta);
          setSelectedJobId((prev) => {
            if (prev && response.data.some((j) => j.id === prev)) {
              return prev;
            }
            return response.data[0]?.id ?? null;
          });
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Không thể tải danh sách việc làm');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void fetchJobs();
    return () => {
      cancelled = true;
    };
  }, [appliedFilters, reloadKey]);

  const selectedJob = useMemo(
    () => jobs.find((j) => j.id === selectedJobId) ?? jobs[0] ?? null,
    [jobs, selectedJobId],
  );

  const hasActiveFilters = Boolean(
    keyword.trim() ||
    skills.trim() ||
    location ||
    jobType ||
    level ||
    salaryMin.trim() ||
    salaryMax.trim(),
  );

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const minVal = salaryMin.trim() !== '' ? Number(salaryMin) : '';
    const maxVal = salaryMax.trim() !== '' ? Number(salaryMax) : '';

    if (minVal !== '' && maxVal !== '' && minVal > maxVal) {
      setError('Mức lương tối thiểu không được lớn hơn mức lương tối đa');
      return;
    }

    setError(null);
    setAppliedFilters({
      page: 1,
      pageSize,
      keyword: keyword.trim() || undefined,
      skills: skills.trim() || undefined,
      location: location.trim() || undefined,
      jobType: jobType || undefined,
      level: level || undefined,
      salaryMin: minVal,
      salaryMax: maxVal,
      sort,
    });
  };

  const handleResetFilters = () => {
    setKeyword('');
    setSkills('');
    setLocation('');
    setJobType('');
    setLevel('');
    setSalaryMin('');
    setSalaryMax('');
    setSort('newest');
    setPageSize(10);
    setShowSalaryFilter(false);
    setError(null);
    setAppliedFilters({
      page: 1,
      pageSize: 10,
      sort: 'newest',
    });
  };

  const handleSkillTagClick = (skillName: string) => {
    const currentList = skills
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const exists = currentList.some((s) => s.toLowerCase() === skillName.toLowerCase());
    const nextList = exists
      ? currentList.filter((s) => s.toLowerCase() !== skillName.toLowerCase())
      : [...currentList, skillName];
    const nextSkills = nextList.join(', ');
    setSkills(nextSkills);
    setAppliedFilters((prev) => ({
      ...prev,
      page: 1,
      skills: nextSkills || undefined,
    }));
  };

  const handleLocationQuickChange = (nextLocation: string) => {
    setLocation(nextLocation);
    setAppliedFilters((prev) => ({
      ...prev,
      page: 1,
      location: nextLocation || undefined,
    }));
  };

  const handleJobTypeQuickChange = (nextType: JobType | '') => {
    setJobType(nextType);
    setAppliedFilters((prev) => ({
      ...prev,
      page: 1,
      jobType: nextType || undefined,
    }));
  };

  const handleLevelQuickChange = (nextLevel: JobLevel | '') => {
    setLevel(nextLevel);
    setAppliedFilters((prev) => ({
      ...prev,
      page: 1,
      level: nextLevel || undefined,
    }));
  };

  const handleSortChange = (nextSort: JobSort) => {
    setSort(nextSort);
    setAppliedFilters((prev) => ({
      ...prev,
      page: 1,
      sort: nextSort,
    }));
  };

  const handlePageSizeChange = (nextSize: number) => {
    setPageSize(nextSize);
    setAppliedFilters((prev) => ({
      ...prev,
      page: 1,
      pageSize: nextSize,
    }));
  };

  const handlePageChange = (nextPage: number) => {
    setAppliedFilters((prev) => ({
      ...prev,
      page: nextPage,
    }));
  };

  const handleSelectJob = (job: JobItem) => {
    setSelectedJobId(job.id);
    // Trên màn hình nhỏ (< 1024px) không có cột phải, điều hướng thẳng sang trang chi tiết
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      void navigate(`/jobs/${job.id}`);
    }
  };

  const activeSkillsSet = useMemo(
    () =>
      new Set(
        skills
          .split(',')
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
      ),
    [skills],
  );

  return (
    <div className="flex flex-1 flex-col bg-[#fafafa]">
      {/* Compact Horizontal Search & Filter Bar */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto w-full max-w-[1440px] px-4 py-3.5 sm:px-6">
          <form onSubmit={handleSearchSubmit} className="space-y-3">
            {/* Row 1: Unified High-Contrast Search Input */}
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
              <div className="grid flex-1 grid-cols-1 divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-300 bg-white focus-within:border-slate-900 focus-within:ring-2 focus-within:ring-slate-900/10 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                <label className="flex items-center gap-2.5 px-3 py-2">
                  <SearchIcon size={16} className="shrink-0 text-slate-400" />
                  <span className="sr-only">Từ khóa công việc</span>
                  <input
                    id="filter-keyword"
                    type="text"
                    className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                    placeholder="Chức danh, từ khóa, công ty..."
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                  />
                </label>

                <label className="flex items-center gap-2.5 px-3 py-2">
                  <MapPinIcon size={16} className="shrink-0 text-slate-400" />
                  <span className="sr-only">Địa điểm</span>
                  <select
                    id="filter-location"
                    className="w-full cursor-pointer bg-transparent text-sm text-slate-900 focus:outline-none"
                    value={location}
                    onChange={(e) => handleLocationQuickChange(e.target.value)}
                  >
                    <option value="">Tất cả địa điểm</option>
                    {LOCATION_OPTIONS.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex items-center gap-2.5 px-3 py-2">
                  <LayersIcon size={16} className="shrink-0 text-slate-400" />
                  <span className="sr-only">Kỹ năng</span>
                  <input
                    id="filter-skills"
                    type="text"
                    className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                    placeholder="Kỹ năng: React, NestJS..."
                    value={skills}
                    onChange={(e) => setSkills(e.target.value)}
                  />
                </label>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 lg:flex-none"
                >
                  <SearchIcon size={15} />
                  <span>Tìm việc</span>
                </button>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950"
                  >
                    <XIcon size={14} />
                    <span>Xóa lọc</span>
                  </button>
                )}
              </div>
            </div>

            {/* Row 2: Compact Filter Dropdowns + Popular Skills Chips */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Hình thức làm việc"
                  className={`h-8 cursor-pointer rounded-full border px-3 text-xs font-medium transition-colors focus:border-slate-900 focus:outline-none ${
                    jobType
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                  value={jobType}
                  onChange={(e) => handleJobTypeQuickChange(e.target.value as JobType | '')}
                >
                  <option value="" className="bg-white text-slate-900">
                    Hình thức làm việc
                  </option>
                  {(Object.keys(JOB_TYPE_LABELS) as JobType[]).map((typeKey) => (
                    <option key={typeKey} value={typeKey} className="bg-white text-slate-900">
                      {JOB_TYPE_LABELS[typeKey]}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Cấp bậc"
                  className={`h-8 cursor-pointer rounded-full border px-3 text-xs font-medium transition-colors focus:border-slate-900 focus:outline-none ${
                    level
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                  value={level}
                  onChange={(e) => handleLevelQuickChange(e.target.value as JobLevel | '')}
                >
                  <option value="" className="bg-white text-slate-900">
                    Cấp bậc
                  </option>
                  {(Object.keys(JOB_LEVEL_LABELS) as JobLevel[]).map((levelKey) => (
                    <option key={levelKey} value={levelKey} className="bg-white text-slate-900">
                      {JOB_LEVEL_LABELS[levelKey]}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setShowSalaryFilter((prev) => !prev)}
                  className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors ${
                    salaryMin || salaryMax || showSalaryFilter
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <SlidersIcon size={13} />
                  <span>
                    {salaryMin || salaryMax ? 'Đang lọc mức lương' : 'Khoảng lương (VNĐ)'}
                  </span>
                </button>

                <span className="hidden h-4 w-px bg-slate-200 md:inline-block" />

                <div className="hidden flex-wrap items-center gap-1.5 md:flex">
                  {POPULAR_SKILLS.map((sk) => {
                    const isActive = activeSkillsSet.has(sk.toLowerCase());
                    return (
                      <button
                        key={sk}
                        type="button"
                        onClick={() => handleSkillTagClick(sk)}
                        className={`h-7 cursor-pointer rounded-full border px-2.5 text-xs font-medium transition-colors ${
                          isActive
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        {sk}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs text-slate-500">
                <label htmlFor="sort-select" className="hidden sm:inline">
                  Sắp xếp:
                </label>
                <select
                  id="sort-select"
                  className="h-8 cursor-pointer rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-slate-900 focus:outline-none"
                  value={sort}
                  onChange={(e) => handleSortChange(e.target.value as JobSort)}
                >
                  {(Object.keys(JOB_SORT_LABELS) as JobSort[]).map((sortKey) => (
                    <option key={sortKey} value={sortKey}>
                      {JOB_SORT_LABELS[sortKey]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Optional inline Salary Range Drawer */}
            {showSalaryFilter && (
              <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2.5">
                <span className="text-xs font-semibold text-slate-700">Mức lương (VNĐ):</span>
                <input
                  id="filter-salaryMin"
                  type="number"
                  min={0}
                  step={1000000}
                  className="h-8 w-40 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                  placeholder="Tối thiểu (VD: 10000000)"
                  value={salaryMin}
                  onChange={(e) => setSalaryMin(e.target.value)}
                />
                <span className="text-xs text-slate-400">—</span>
                <input
                  id="filter-salaryMax"
                  type="number"
                  min={0}
                  step={1000000}
                  className="h-8 w-40 rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                  placeholder="Tối đa (VD: 35000000)"
                  value={salaryMax}
                  onChange={(e) => setSalaryMax(e.target.value)}
                />
                <button
                  type="submit"
                  className="h-8 cursor-pointer rounded-md bg-slate-900 px-3 text-xs font-medium text-white hover:bg-slate-800"
                >
                  Áp dụng
                </button>
              </div>
            )}
          </form>
        </div>
      </section>

      {/* Error banner */}
      {error && (
        <div className="mx-auto mt-3 w-full max-w-[1440px] px-4 sm:px-6">
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="cursor-pointer rounded-md border border-red-200 bg-white px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
            >
              Thử lại
            </button>
          </div>
        </div>
      )}

      {/* Split-View Master-Detail Workspace */}
      <div className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 lg:h-[calc(100vh-168px)] lg:grid-cols-[430px_1fr] lg:overflow-hidden xl:grid-cols-[470px_1fr]">
        {/* LEFT PANE: Master Job List */}
        <aside
          aria-label="Danh sách việc làm"
          className="rms-scroll flex flex-col border-slate-200 bg-white lg:h-full lg:overflow-y-auto lg:border-r"
        >
          {/* List Sticky Subheader */}
          <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur">
            <span className="text-xs font-medium text-slate-600">
              {loading ? (
                'Đang tìm kiếm...'
              ) : (
                <>
                  <strong className="font-semibold text-slate-950">{meta.total}</strong> việc làm
                  phù hợp
                </>
              )}
            </span>
            <label className="flex items-center gap-1.5 text-xs text-slate-500">
              <span>Hiển thị</span>
              <select
                className="cursor-pointer rounded border border-slate-200 bg-white px-1.5 py-0.5 text-xs font-medium text-slate-700 focus:border-slate-900 focus:outline-none"
                value={pageSize}
                onChange={(e) => handlePageSizeChange(Number(e.target.value))}
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </label>
          </div>

          {/* List Body */}
          {loading ? (
            <JobListSkeleton />
          ) : jobs.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
              <div className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                <SearchIcon size={22} />
              </div>
              <h3 className="text-base font-semibold text-slate-900">
                Không tìm thấy việc làm phù hợp
              </h3>
              <p className="mt-1 max-w-xs text-sm text-slate-500">
                Thử nới lỏng từ khóa, địa điểm hoặc khoảng lương để xem thêm kết quả.
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-4 cursor-pointer rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Đặt lại bộ lọc
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80">
              {jobs.map((job) => {
                const isSelected = selectedJob?.id === job.id;
                return (
                  <article
                    key={job.id}
                    onClick={() => handleSelectJob(job)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectJob(job);
                      }
                    }}
                    tabIndex={0}
                    role="button"
                    aria-pressed={isSelected}
                    className={`group cursor-pointer border-l-[3px] px-4 py-4 transition-colors focus:outline-none ${
                      isSelected
                        ? 'border-l-slate-900 bg-slate-50'
                        : 'border-l-transparent bg-white hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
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
                        <div className="flex items-start justify-between gap-2">
                          <h2 className="line-clamp-2 text-[15px] leading-snug font-semibold text-slate-950 group-hover:text-blue-700">
                            {job.title}
                          </h2>
                        </div>

                        <p className="mt-0.5 truncate text-[13px] font-medium text-slate-600">
                          {job.company?.name ?? 'Doanh nghiệp ẩn danh'}
                        </p>

                        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                            <BanknoteIcon size={13} />
                            {formatSalary(job.salaryMin, job.salaryMax)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPinIcon size={13} />
                            {job.location}
                          </span>
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap gap-1">
                            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                              {JOB_TYPE_LABELS[job.jobType]}
                            </span>
                            <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                              {JOB_LEVEL_LABELS[job.level]}
                            </span>
                            {job.skills.slice(0, 2).map((sk) => (
                              <span
                                key={sk}
                                className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600"
                              >
                                {sk}
                              </span>
                            ))}
                            {job.skills.length > 2 && (
                              <span className="rounded px-1.5 py-0.5 text-[11px] text-slate-400">
                                +{job.skills.length - 2}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-400">
                            {formatDate(job.approvedAt || job.createdAt)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Compact Bottom Pagination */}
          {!loading && meta.totalPages > 1 && (
            <div className="mt-auto flex items-center justify-between border-t border-slate-200 bg-white px-4 py-3 text-xs">
              <span className="text-slate-500">
                Trang <strong className="text-slate-900">{meta.page}</strong> / {meta.totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={meta.page <= 1}
                  onClick={() => handlePageChange(meta.page - 1)}
                  className="cursor-pointer rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Trước
                </button>
                <button
                  type="button"
                  disabled={meta.page >= meta.totalPages}
                  onClick={() => handlePageChange(meta.page + 1)}
                  className="cursor-pointer rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Sau
                </button>
              </div>
            </div>
          )}
        </aside>

        {/* RIGHT PANE: Instant Job Detail Preview (Desktop) */}
        <section
          aria-label="Chi tiết việc làm đang chọn"
          className="rms-scroll hidden bg-[#fafafa] lg:flex lg:h-full lg:flex-col lg:overflow-y-auto"
        >
          {loading ? (
            <JobDetailSkeleton />
          ) : !selectedJob ? (
            <div className="flex flex-1 flex-col items-center justify-center p-12 text-center text-slate-500">
              <div className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-400">
                <BriefcaseIcon size={20} />
              </div>
              <p className="text-sm font-medium text-slate-700">
                Chọn một tin tuyển dụng ở danh sách bên trái để xem chi tiết
              </p>
            </div>
          ) : (
            <div className="flex flex-1 flex-col">
              {/* Sticky Detail Header */}
              <div className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 px-8 py-5 backdrop-blur">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 items-start gap-4">
                    <div className="flex h-13 w-13 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white">
                      {selectedJob.company?.logoUrl ? (
                        <img
                          src={selectedJob.company.logoUrl}
                          alt={selectedJob.company.name}
                          className="h-full w-full object-contain p-1.5"
                        />
                      ) : (
                        <span className="text-lg font-bold text-slate-800">
                          {(selectedJob.company?.name || 'C').charAt(0).toUpperCase()}
                        </span>
                      )}
                    </div>

                    <div className="min-w-0">
                      <h1 className="text-xl leading-snug font-bold text-slate-950">
                        {selectedJob.title}
                      </h1>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
                        {selectedJob.company ? (
                          <AppLink
                            to={`/companies/${selectedJob.company.id}`}
                            className="inline-flex items-center gap-1 font-medium text-slate-800 hover:text-blue-700"
                          >
                            <span>{selectedJob.company.name}</span>
                            <ArrowUpRightIcon size={14} />
                          </AppLink>
                        ) : (
                          <span>Doanh nghiệp ẩn danh</span>
                        )}
                        <span className="text-slate-300">•</span>
                        <span>{selectedJob.location}</span>
                        <span className="text-slate-300">•</span>
                        <span className="text-xs text-slate-500">
                          Đăng ngày {formatDate(selectedJob.approvedAt || selectedJob.createdAt)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      disabled={appliedJobIds.has(selectedJob.id)}
                      onClick={() => handleOpenApply(selectedJob)}
                      className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-slate-900 px-5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {appliedJobIds.has(selectedJob.id) ? 'Đã ứng tuyển' : 'Ứng tuyển ngay'}
                    </button>
                    <AppLink
                      to={`/jobs/${selectedJob.id}`}
                      title="Mở trang chi tiết đầy đủ"
                      className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 no-underline transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950 hover:no-underline"
                    >
                      <ExternalLinkIcon size={15} />
                      <span>Mở trang</span>
                    </AppLink>
                    {auth?.user?.role === 'CANDIDATE' && (
                      <button
                        type="button"
                        disabled={reportedJobIds.has(selectedJob.id)}
                        onClick={() =>
                          setReportModalJob({ id: selectedJob.id, title: selectedJob.title })
                        }
                        className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-xs font-medium text-red-700 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {reportedJobIds.has(selectedJob.id) ? 'Đã báo cáo' : 'Báo cáo'}
                      </button>
                    )}
                  </div>
                </div>

                {applyFeedback && applyFeedback.jobId === selectedJob.id && (
                  <div
                    role={applyFeedback.type === 'error' ? 'alert' : 'status'}
                    className={`mt-4 flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs ${
                      applyFeedback.type === 'success'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-red-200 bg-red-50 text-red-900'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      {applyFeedback.type === 'success' && (
                        <CheckCircleIcon size={15} className="shrink-0 text-emerald-700" />
                      )}
                      <span>
                        {applyFeedback.text}{' '}
                        {applyFeedback.type === 'success' && (
                          <AppLink to="/candidate/applications" className="font-semibold underline">
                            Xem lịch sử ứng tuyển
                          </AppLink>
                        )}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setApplyFeedback(null)}
                      className="cursor-pointer rounded p-1 hover:bg-black/5"
                      aria-label="Đóng thông báo"
                    >
                      <XIcon size={14} />
                    </button>
                  </div>
                )}
              </div>

              {/* Detail Body */}
              <div className="mx-auto w-full max-w-3xl space-y-6 px-8 py-6">
                {/* Key Metadata Cards */}
                <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                  <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-slate-500 uppercase">
                      <BanknoteIcon size={13} className="text-emerald-600" />
                      <span>Mức lương</span>
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-emerald-700">
                      {formatSalary(selectedJob.salaryMin, selectedJob.salaryMax)}
                    </p>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-slate-500 uppercase">
                      <BriefcaseIcon size={13} className="text-slate-500" />
                      <span>Hình thức</span>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-slate-900">
                      {JOB_TYPE_LABELS[selectedJob.jobType]}
                    </p>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-slate-500 uppercase">
                      <LayersIcon size={13} className="text-slate-500" />
                      <span>Cấp bậc</span>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-slate-900">
                      {JOB_LEVEL_LABELS[selectedJob.level]}
                    </p>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-slate-500 uppercase">
                      <ClockIcon size={13} className="text-slate-500" />
                      <span>Hạn nộp</span>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-slate-900">
                      {formatDate(selectedJob.deadline)}
                    </p>
                  </div>
                </div>

                {/* Skills */}
                {selectedJob.skills.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <h2 className="text-sm font-semibold text-slate-950">Kỹ năng yêu cầu</h2>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {selectedJob.skills.map((sk) => {
                        const active = activeSkillsSet.has(sk.toLowerCase());
                        return (
                          <button
                            key={sk}
                            type="button"
                            onClick={() => handleSkillTagClick(sk)}
                            title={`Lọc theo kỹ năng ${sk}`}
                            className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                              active
                                ? 'border-slate-900 bg-slate-900 text-white'
                                : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-400 hover:bg-slate-100'
                            }`}
                          >
                            {sk}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Job Content Sections */}
                <div className="space-y-6 rounded-xl border border-slate-200 bg-white p-6">
                  <div>
                    <h2 className="text-base font-bold text-slate-950">Mô tả công việc</h2>
                    <div className="mt-3">
                      <ExpandableText
                        text={selectedJob.description}
                        maxLines={8}
                        resetKey={selectedJob.id}
                        className="text-sm leading-7 whitespace-pre-line text-slate-700"
                      />
                    </div>
                  </div>

                  {selectedJob.requirements && (
                    <div className="border-t border-slate-100 pt-5">
                      <h2 className="text-base font-bold text-slate-950">Yêu cầu ứng viên</h2>
                      <div className="mt-3">
                        <ExpandableText
                          text={selectedJob.requirements}
                          maxLines={8}
                          resetKey={selectedJob.id}
                          className="text-sm leading-7 whitespace-pre-line text-slate-700"
                        />
                      </div>
                    </div>
                  )}

                  {selectedJob.benefits && (
                    <div className="border-t border-slate-100 pt-5">
                      <h2 className="text-base font-bold text-slate-950">Quyền lợi & Phúc lợi</h2>
                      <div className="mt-3">
                        <ExpandableText
                          text={selectedJob.benefits}
                          maxLines={8}
                          resetKey={selectedJob.id}
                          className="text-sm leading-7 whitespace-pre-line text-slate-700"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Company Mini Card */}
                {selectedJob.company && (
                  <div className="rounded-xl border border-slate-200 bg-white p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600">
                          <BuildingIcon size={18} />
                        </div>
                        <div>
                          <h2 className="text-sm font-bold text-slate-950">
                            {selectedJob.company.name}
                          </h2>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                            {selectedJob.company.industry && (
                              <span>{selectedJob.company.industry}</span>
                            )}
                            {selectedJob.company.size && <span>• {selectedJob.company.size}</span>}
                            {selectedJob.company.address && (
                              <span>• {selectedJob.company.address}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <AppLink
                        to={`/companies/${selectedJob.company.id}`}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 no-underline hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950 hover:no-underline"
                      >
                        <span>Xem công ty</span>
                        <ArrowUpRightIcon size={13} />
                      </AppLink>
                    </div>

                    {selectedJob.company.website && toSafeHttpUrl(selectedJob.company.website) && (
                      <div className="mt-3 border-t border-slate-100 pt-3">
                        <a
                          href={toSafeHttpUrl(selectedJob.company.website)!}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-950"
                        >
                          <GlobeIcon size={13} />
                          <span>{selectedJob.company.website}</span>
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      <ApplyJobModal
        isOpen={!!applyModalJob}
        job={applyModalJob}
        onClose={() => setApplyModalJob(null)}
        onSuccess={(_created, appliedJobId) => {
          setAppliedJobIds((prev) => {
            const next = new Set(prev);
            next.add(appliedJobId);
            return next;
          });
          setApplyFeedback({
            jobId: appliedJobId,
            type: 'success',
            text: 'Đã nộp hồ sơ ứng tuyển thành công!',
          });
        }}
      />
      <ReportJobModal
        isOpen={!!reportModalJob}
        job={reportModalJob}
        onClose={() => setReportModalJob(null)}
        onSuccess={(reportedJobId) => {
          setReportedJobIds((prev) => {
            const next = new Set(prev);
            next.add(reportedJobId);
            return next;
          });
          setApplyFeedback({
            jobId: reportedJobId,
            type: 'success',
            text: 'Cảm ơn bạn đã báo cáo tin tuyển dụng. Quản trị viên sẽ xem xét sớm nhất.',
          });
          setReportModalJob(null);
        }}
        onAlreadyReported={(reportedJobId) => {
          setReportedJobIds((prev) => {
            const next = new Set(prev);
            next.add(reportedJobId);
            return next;
          });
          setReportModalJob(null);
        }}
      />
    </div>
  );
}
