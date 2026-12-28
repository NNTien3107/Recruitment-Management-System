import { useEffect, useState, type FormEvent } from 'react';
import {
  approveAdminJob,
  fetchAdminCompanies,
  fetchAdminJobs,
  fetchAdminUsers,
  lockAdminUser,
  rejectAdminJob,
  takedownAdminJob,
  trustAdminCompany,
  unlockAdminUser,
  untrustAdminCompany,
  type AdminCompanyItem,
  type AdminUserItem,
} from '../api/admin.api';
import { Modal } from '../components/common/Modal';
import { Pagination } from '../components/Pagination';
import { AppLink } from '../components/Router';
import type { ApprovalSource, JobItem, JobStatus, PaginationMeta, Role } from '../types/models';
import {
  formatDate,
  formatSalary,
  JOB_LEVEL_LABELS,
  JOB_STATUS_LABELS,
  JOB_TYPE_LABELS,
} from '../utils/formatters';

interface AdminPageProps {
  initialTab?: 'jobs' | 'companies' | 'users';
}

const APPROVAL_SOURCE_LABELS: Record<ApprovalSource, string> = {
  ADMIN: '👤 Admin duyệt',
  AUTO_TRUSTED: '⚡ Tự động duyệt',
};

const ROLE_LABELS: Record<Role, string> = {
  CANDIDATE: 'Ứng viên (Candidate)',
  RECRUITER: 'Nhà tuyển dụng (Recruiter)',
  ADMIN: 'Quản trị viên (Admin)',
};

export function AdminPage({ initialTab = 'jobs' }: AdminPageProps) {
  const [activeTab, setActiveTab] = useState<'jobs' | 'companies' | 'users'>(initialTab);

  // Thông báo chung
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // ==================== State Tab 1: Kiểm duyệt Tin tuyển dụng (UC23) ====================
  const [jobStatusFilter, setJobStatusFilter] = useState<JobStatus | ''>('PENDING');
  const [jobKeywordInput, setJobKeywordInput] = useState<string>('');
  const [appliedJobKeyword, setAppliedJobKeyword] = useState<string>('');
  const [jobsPage, setJobsPage] = useState<number>(1);
  const [jobsReloadKey, setJobsReloadKey] = useState<number>(0);

  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [jobsMeta, setJobsMeta] = useState<PaginationMeta>({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 0,
  });
  const [loadingJobs, setLoadingJobs] = useState<boolean>(false);
  const [processingJobId, setProcessingJobId] = useState<string | null>(null);

  // Modal từ chối hoặc gỡ tin kèm lý do (UC23, UC29)
  const [rejectingJob, setRejectingJob] = useState<JobItem | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');
  const [takingDownJob, setTakingDownJob] = useState<JobItem | null>(null);
  const [takedownReason, setTakedownReason] = useState<string>('');

  // ==================== State Tab 2: Quản lý Công ty tin cậy (UC29) ====================
  const [companyTrustFilter, setCompanyTrustFilter] = useState<'true' | 'false' | ''>('');
  const [companyKeywordInput, setCompanyKeywordInput] = useState<string>('');
  const [appliedCompanyKeyword, setAppliedCompanyKeyword] = useState<string>('');
  const [companiesPage, setCompaniesPage] = useState<number>(1);
  const [companiesReloadKey, setCompaniesReloadKey] = useState<number>(0);

  const [companies, setCompanies] = useState<AdminCompanyItem[]>([]);
  const [companiesMeta, setCompaniesMeta] = useState<PaginationMeta>({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 0,
  });
  const [loadingCompanies, setLoadingCompanies] = useState<boolean>(false);
  const [processingCompanyId, setProcessingCompanyId] = useState<string | null>(null);
  const [confirmCompanyTrust, setConfirmCompanyTrust] = useState<AdminCompanyItem | null>(null);
  const [confirmUserLock, setConfirmUserLock] = useState<AdminUserItem | null>(null);

  // ==================== State Tab 3: Quản lý Người dùng (UC21, UC22) ====================
  const [userRoleFilter, setUserRoleFilter] = useState<Role | ''>('');
  const [userLockFilter, setUserLockFilter] = useState<'true' | 'false' | ''>('');
  const [userKeywordInput, setUserKeywordInput] = useState<string>('');
  const [appliedUserKeyword, setAppliedUserKeyword] = useState<string>('');
  const [usersPage, setUsersPage] = useState<number>(1);
  const [usersReloadKey, setUsersReloadKey] = useState<number>(0);

  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [usersMeta, setUsersMeta] = useState<PaginationMeta>({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 0,
  });
  const [loadingUsers, setLoadingUsers] = useState<boolean>(false);
  const [processingUserId, setProcessingUserId] = useState<string | null>(null);

  // Tải danh sách tin tuyển dụng cho Admin (UC23)
  useEffect(() => {
    if (activeTab !== 'jobs') return;
    let cancelled = false;

    const loadJobs = async () => {
      setLoadingJobs(true);
      setErrorMsg(null);
      try {
        const res = await fetchAdminJobs({
          page: jobsPage,
          pageSize: 10,
          status: jobStatusFilter,
          keyword: appliedJobKeyword || undefined,
        });
        if (!cancelled) {
          setJobs(res.data);
          setJobsMeta(res.meta);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Không thể tải danh sách tin tuyển dụng',
          );
        }
      } finally {
        if (!cancelled) setLoadingJobs(false);
      }
    };

    void loadJobs();
    return () => {
      cancelled = true;
    };
  }, [activeTab, jobsPage, jobStatusFilter, appliedJobKeyword, jobsReloadKey]);

  // Tải danh sách người dùng cho Admin (UC21)
  useEffect(() => {
    if (activeTab !== 'users') return;
    let cancelled = false;

    const loadUsers = async () => {
      setLoadingUsers(true);
      setErrorMsg(null);
      try {
        const res = await fetchAdminUsers({
          page: usersPage,
          pageSize: 10,
          role: userRoleFilter,
          isLocked: userLockFilter,
          keyword: appliedUserKeyword || undefined,
        });
        if (!cancelled) {
          setUsers(res.data);
          setUsersMeta(res.meta);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải danh sách người dùng');
        }
      } finally {
        if (!cancelled) setLoadingUsers(false);
      }
    };

    void loadUsers();
    return () => {
      cancelled = true;
    };
  }, [activeTab, usersPage, userRoleFilter, userLockFilter, appliedUserKeyword, usersReloadKey]);

  // Tải danh sách công ty cho Admin quản lý độ tin cậy (UC29)
  useEffect(() => {
    if (activeTab !== 'companies') return;
    let cancelled = false;

    const loadCompanies = async () => {
      setLoadingCompanies(true);
      setErrorMsg(null);
      try {
        const res = await fetchAdminCompanies({
          page: companiesPage,
          pageSize: 10,
          isTrusted: companyTrustFilter,
          keyword: appliedCompanyKeyword || undefined,
        });
        if (!cancelled) {
          setCompanies(res.data);
          setCompaniesMeta(res.meta);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Không thể tải danh sách công ty');
        }
      } finally {
        if (!cancelled) setLoadingCompanies(false);
      }
    };

    void loadCompanies();
    return () => {
      cancelled = true;
    };
  }, [activeTab, companiesPage, companyTrustFilter, appliedCompanyKeyword, companiesReloadKey]);

  const handleCompanySearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setCompaniesPage(1);
    setAppliedCompanyKeyword(companyKeywordInput.trim());
  };

  const handleJobSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setJobsPage(1);
    setAppliedJobKeyword(jobKeywordInput.trim());
  };

  const handleUserSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setUsersPage(1);
    setAppliedUserKeyword(userKeywordInput.trim());
  };

  const handleApproveJob = async (job: JobItem) => {
    setProcessingJobId(job.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await approveAdminJob(job.id);
      setSuccessMsg(`Đã duyệt tin tuyển dụng "${job.title}" (hiển thị công khai)!`);
      setJobsReloadKey((k) => k + 1);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Duyệt tin tuyển dụng thất bại');
    } finally {
      setProcessingJobId(null);
    }
  };

  const handleOpenRejectModal = (job: JobItem) => {
    setTakingDownJob(null);
    setRejectingJob(job);
    setRejectReason('');
    setErrorMsg(null);
  };

  const handleOpenTakedownModal = (job: JobItem) => {
    setRejectingJob(null);
    setTakingDownJob(job);
    setTakedownReason('');
    setErrorMsg(null);
  };

  const handleConfirmTakedownJob = async (e: FormEvent) => {
    e.preventDefault();
    if (!takingDownJob) return;
    const trimmed = takedownReason.trim();
    if (trimmed.length < 5) {
      setErrorMsg('Lý do gỡ tin phải có ít nhất 5 ký tự.');
      return;
    }

    setProcessingJobId(takingDownJob.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await takedownAdminJob(takingDownJob.id, trimmed);
      setSuccessMsg(
        `Đã gỡ tin tuyển dụng "${takingDownJob.title}" và cập nhật trạng thái tin cậy của công ty.`,
      );
      setTakingDownJob(null);
      setTakedownReason('');
      setJobsReloadKey((k) => k + 1);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gỡ tin tuyển dụng thất bại');
    } finally {
      setProcessingJobId(null);
    }
  };

  const handleToggleCompanyTrust = async (company: AdminCompanyItem) => {
    setProcessingCompanyId(company.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      if (company.isTrusted) {
        await untrustAdminCompany(company.id);
        setSuccessMsg(`Đã tắt và khóa trạng thái Công ty tin cậy của "${company.name}".`);
      } else {
        await trustAdminCompany(company.id);
        setSuccessMsg(`Đã bật trạng thái Công ty tin cậy cho "${company.name}".`);
      }
      setCompaniesReloadKey((k) => k + 1);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Cập nhật trạng thái tin cậy thất bại');
    } finally {
      setProcessingCompanyId(null);
    }
  };

  const handleConfirmRejectJob = async (e: FormEvent) => {
    e.preventDefault();
    if (!rejectingJob) return;
    const trimmed = rejectReason.trim();
    if (trimmed.length < 5) {
      setErrorMsg('Lý do từ chối phải có ít nhất 5 ký tự.');
      return;
    }

    setProcessingJobId(rejectingJob.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await rejectAdminJob(rejectingJob.id, trimmed);
      setSuccessMsg(`Đã từ chối tin tuyển dụng "${rejectingJob.title}" kèm lý do.`);
      setRejectingJob(null);
      setRejectReason('');
      setJobsReloadKey((k) => k + 1);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Từ chối tin tuyển dụng thất bại');
    } finally {
      setProcessingJobId(null);
    }
  };

  const handleToggleUserLock = async (targetUser: AdminUserItem) => {
    setProcessingUserId(targetUser.id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      if (targetUser.isLocked) {
        await unlockAdminUser(targetUser.id);
        setSuccessMsg(`Đã mở khóa tài khoản "${targetUser.email}".`);
      } else {
        await lockAdminUser(targetUser.id);
        setSuccessMsg(
          `Đã khóa tài khoản "${targetUser.email}" và đăng xuất các phiên đang hoạt động.`,
        );
      }
      setUsersReloadKey((k) => k + 1);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Cập nhật trạng thái tài khoản thất bại');
    } finally {
      setProcessingUserId(null);
    }
  };

  const getJobStatusBadgeClass = (status: JobStatus): string => {
    switch (status) {
      case 'APPROVED':
        return 'rms-badge rms-badge-status-approved';
      case 'PENDING':
        return 'rms-badge rms-badge-status-pending';
      case 'REJECTED':
        return 'rms-badge rms-badge-status-rejected';
      case 'CLOSED':
        return 'rms-badge rms-badge-status-closed';
      case 'DRAFT':
      default:
        return 'rms-badge rms-badge-status-draft';
    }
  };

  return (
    <div className="rms-page">
      <div className="rms-container rms-page-section">
        <div className="rms-page-header">
          <div>
            <h1 className="rms-page-title">Quản trị hệ thống</h1>
            <p className="rms-muted">
              Kiểm duyệt tin tuyển dụng, quản lý công ty tin cậy và tài khoản người dùng
            </p>
          </div>

          <div className="rms-header-actions">
            <button
              type="button"
              className={`rms-btn ${activeTab === 'jobs' ? 'rms-btn-primary' : 'rms-btn-outline'}`}
              onClick={() => {
                setActiveTab('jobs');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
            >
              Duyệt tin tuyển dụng
            </button>
            <button
              type="button"
              className={`rms-btn ${activeTab === 'companies' ? 'rms-btn-primary' : 'rms-btn-outline'}`}
              onClick={() => {
                setActiveTab('companies');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
            >
              Công ty tin cậy
            </button>
            <button
              type="button"
              className={`rms-btn ${activeTab === 'users' ? 'rms-btn-primary' : 'rms-btn-outline'}`}
              onClick={() => {
                setActiveTab('users');
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
            >
              Quản lý người dùng
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="rms-alert rms-alert-error" role="alert">
            <span>⚠️ {errorMsg}</span>
            <button
              type="button"
              className="rms-btn rms-btn-outline rms-btn-sm"
              onClick={() => setErrorMsg(null)}
            >
              Đóng
            </button>
          </div>
        )}

        {successMsg && (
          <div className="rms-alert rms-alert-success" role="status">
            <span>✅ {successMsg}</span>
            <button
              type="button"
              className="rms-btn rms-btn-outline rms-btn-sm"
              onClick={() => setSuccessMsg(null)}
            >
              Đóng
            </button>
          </div>
        )}

        {/* ==================== TAB 1: KIỂM DUYỆT TIN TUYỂN DỤNG (UC23) ==================== */}
        {activeTab === 'jobs' && (
          <div>
            <section className="rms-card" style={{ marginBottom: 20 }}>
              <form onSubmit={handleJobSearchSubmit} className="rms-filter-bar">
                <div className="rms-form-group" style={{ flex: 2, minWidth: 220 }}>
                  <label className="rms-label" htmlFor="admin-job-keyword">
                    Tìm theo tiêu đề hoặc công ty
                  </label>
                  <input
                    id="admin-job-keyword"
                    type="text"
                    className="rms-input"
                    placeholder="Nhập tiêu đề tin hoặc tên công ty..."
                    value={jobKeywordInput}
                    onChange={(e) => setJobKeywordInput(e.target.value)}
                  />
                </div>

                <div className="rms-form-group" style={{ flex: 1, minWidth: 180 }}>
                  <label className="rms-label" htmlFor="admin-job-status">
                    Trạng thái tin
                  </label>
                  <select
                    id="admin-job-status"
                    className="rms-select"
                    value={jobStatusFilter}
                    onChange={(e) => {
                      setJobStatusFilter(e.target.value as JobStatus | '');
                      setJobsPage(1);
                    }}
                  >
                    <option value="">Tất cả trạng thái</option>
                    <option value="PENDING">⏳ Chờ duyệt (PENDING)</option>
                    <option value="APPROVED">✅ Đã duyệt (APPROVED)</option>
                    <option value="REJECTED">❌ Bị từ chối (REJECTED)</option>
                    <option value="DRAFT">📝 Bản nháp (DRAFT)</option>
                    <option value="CLOSED">🔒 Đã đóng (CLOSED)</option>
                  </select>
                </div>

                <div className="rms-form-actions" style={{ alignSelf: 'flex-end' }}>
                  <button type="submit" className="rms-btn rms-btn-primary">
                    🔍 Lọc tin
                  </button>
                </div>
              </form>
            </section>

            {/* Hộp thoại nhập lý do từ chối tin (FR-33) */}
            {rejectingJob && (
              <section
                className="rms-card"
                style={{
                  marginBottom: 20,
                  border: '2px solid #ef4444',
                  backgroundColor: '#fef2f2',
                }}
              >
                <h3 className="rms-card-title" style={{ color: '#b91c1c' }}>
                  ❌ Từ chối tin tuyển dụng: {rejectingJob.title}
                </h3>
                <form onSubmit={handleConfirmRejectJob}>
                  <div className="rms-form-group">
                    <label className="rms-label" htmlFor="reject-reason-input">
                      Lý do từ chối (bắt buộc, 5 - 500 ký tự) *
                    </label>
                    <textarea
                      id="reject-reason-input"
                      className="rms-textarea"
                      rows={3}
                      required
                      minLength={5}
                      maxLength={500}
                      placeholder="Nhập lý do cụ thể để Nhà tuyển dụng chỉnh sửa lại tin..."
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                    />
                  </div>
                  <div className="rms-form-actions" style={{ marginTop: 12 }}>
                    <button
                      type="submit"
                      className="rms-btn rms-btn-danger"
                      disabled={processingJobId === rejectingJob.id}
                    >
                      {processingJobId === rejectingJob.id
                        ? 'Đang xử lý...'
                        : 'Xác nhận Từ chối tin'}
                    </button>
                    <button
                      type="button"
                      className="rms-btn rms-btn-outline"
                      disabled={processingJobId === rejectingJob.id}
                      onClick={() => setRejectingJob(null)}
                    >
                      Hủy bỏ
                    </button>
                  </div>
                </form>
              </section>
            )}

            {/* Hộp thoại nhập lý do gỡ tin đã duyệt / bị báo cáo (UC29) */}
            {takingDownJob && (
              <section
                className="rms-card"
                style={{
                  marginBottom: 20,
                  border: '2px solid #dc2626',
                  backgroundColor: '#fef2f2',
                }}
              >
                <h3 className="rms-card-title" style={{ color: '#991b1b' }}>
                  🚫 Gỡ tin tuyển dụng: {takingDownJob.title}
                </h3>
                <p className="rms-muted" style={{ marginBottom: 12 }}>
                  Tin sẽ chuyển về trạng thái Bị từ chối, toàn bộ báo cáo đang mở sẽ được đóng và
                  công ty sẽ mất trạng thái tin cậy (tăng số lần vi phạm).
                </p>
                <form onSubmit={(e) => void handleConfirmTakedownJob(e)}>
                  <div className="rms-form-group">
                    <label className="rms-label" htmlFor="takedown-reason-input">
                      Lý do gỡ tin (bắt buộc, 5 - 500 ký tự) *
                    </label>
                    <textarea
                      id="takedown-reason-input"
                      className="rms-textarea"
                      rows={3}
                      required
                      minLength={5}
                      maxLength={500}
                      placeholder="Nhập lý do gỡ tin cụ thể để gửi thông báo cho Nhà tuyển dụng..."
                      value={takedownReason}
                      onChange={(e) => setTakedownReason(e.target.value)}
                    />
                  </div>
                  <div className="rms-form-actions" style={{ marginTop: 12 }}>
                    <button
                      type="submit"
                      className="rms-btn rms-btn-danger"
                      disabled={processingJobId === takingDownJob.id}
                    >
                      {processingJobId === takingDownJob.id ? 'Đang xử lý...' : 'Xác nhận Gỡ tin'}
                    </button>
                    <button
                      type="button"
                      className="rms-btn rms-btn-outline"
                      disabled={processingJobId === takingDownJob.id}
                      onClick={() => setTakingDownJob(null)}
                    >
                      Hủy bỏ
                    </button>
                  </div>
                </form>
              </section>
            )}

            {loadingJobs ? (
              <div className="rms-loading-state">Đang tải danh sách tin tuyển dụng...</div>
            ) : jobs.length === 0 ? (
              <div className="rms-empty-state">
                <h3>Không có tin tuyển dụng nào khớp với bộ lọc</h3>
                <p>Hãy thử chuyển bộ lọc trạng thái sang "Tất cả trạng thái".</p>
              </div>
            ) : (
              <div className="rms-job-list">
                {jobs.map((job) => (
                  <article key={job.id} className="rms-job-card">
                    <div className="rms-job-card-main">
                      <div className="rms-job-card-info">
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            flexWrap: 'wrap',
                          }}
                        >
                          <span className={getJobStatusBadgeClass(job.status)}>
                            {JOB_STATUS_LABELS[job.status]}
                          </span>
                          {job.approvalSource && (
                            <span
                              className={`rms-badge ${
                                job.approvalSource === 'AUTO_TRUSTED'
                                  ? 'rms-badge-purple'
                                  : 'rms-badge-info'
                              }`}
                            >
                              {APPROVAL_SOURCE_LABELS[job.approvalSource]}
                            </span>
                          )}
                          {job.hiddenByReportsAt && (
                            <span className="rms-badge rms-badge-status-rejected">
                              🚩 Bị tự ẩn do báo cáo
                            </span>
                          )}
                          {(job.openReportsCount ?? 0) > 0 && (
                            <span className="rms-badge rms-badge-status-pending">
                              ⚠️ {job.openReportsCount} báo cáo đang mở
                            </span>
                          )}
                          <h3 className="rms-job-card-title" style={{ margin: 0 }}>
                            {job.title}
                          </h3>
                        </div>

                        <p className="rms-job-card-company" style={{ marginTop: 6 }}>
                          🏢 Công ty:{' '}
                          {job.company ? (
                            <AppLink to={`/companies/${job.company.id}`}>
                              <strong>{job.company.name}</strong>
                            </AppLink>
                          ) : (
                            'Không rõ'
                          )}
                        </p>

                        <div className="rms-job-card-meta">
                          <span className="rms-badge rms-badge-salary">
                            💰 {formatSalary(job.salaryMin, job.salaryMax)}
                          </span>
                          <span className="rms-badge rms-badge-location">📍 {job.location}</span>
                          <span className="rms-badge rms-badge-info">
                            {JOB_TYPE_LABELS[job.jobType]}
                          </span>
                          <span className="rms-badge rms-badge-purple">
                            {JOB_LEVEL_LABELS[job.level]}
                          </span>
                          <span className="rms-badge rms-badge-neutral">
                            📅 Ngày tạo: {formatDate(job.createdAt)}
                          </span>
                        </div>

                        {job.rejectReason && (
                          <div
                            style={{
                              marginTop: 8,
                              padding: '8px 12px',
                              borderRadius: 6,
                              backgroundColor: '#fee2e2',
                              color: '#991b1b',
                              fontSize: 13,
                            }}
                          >
                            <strong>Lý do từ chối:</strong> {job.rejectReason}
                          </div>
                        )}
                      </div>

                      <div className="rms-job-card-actions">
                        {job.status === 'PENDING' && (
                          <>
                            <button
                              type="button"
                              className="rms-btn rms-btn-primary rms-btn-sm"
                              disabled={processingJobId === job.id}
                              onClick={() => void handleApproveJob(job)}
                            >
                              {processingJobId === job.id ? 'Đang duyệt...' : '✅ Duyệt tin'}
                            </button>
                            <button
                              type="button"
                              className="rms-btn rms-btn-danger rms-btn-sm"
                              disabled={processingJobId === job.id}
                              onClick={() => handleOpenRejectModal(job)}
                            >
                              ❌ Từ chối
                            </button>
                            {job.hiddenByReportsAt && (
                              <button
                                type="button"
                                className="rms-btn rms-btn-danger rms-btn-sm"
                                disabled={processingJobId === job.id}
                                onClick={() => handleOpenTakedownModal(job)}
                              >
                                🚫 Gỡ tin
                              </button>
                            )}
                          </>
                        )}
                        {job.status === 'APPROVED' && (
                          <>
                            <AppLink
                              to={`/jobs/${job.id}`}
                              className="rms-btn rms-btn-outline rms-btn-sm"
                            >
                              👁 Xem tin công khai
                            </AppLink>
                            <button
                              type="button"
                              className="rms-btn rms-btn-danger rms-btn-sm"
                              disabled={processingJobId === job.id}
                              onClick={() => handleOpenTakedownModal(job)}
                            >
                              🚫 Gỡ tin
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}

            <Pagination meta={jobsMeta} onPageChange={(nextPage) => setJobsPage(nextPage)} />
          </div>
        )}

        {/* ==================== TAB 2: QUẢN LÝ CÔNG TY TIN CẬY (UC29) ==================== */}
        {activeTab === 'companies' && (
          <div>
            <section className="rms-card" style={{ marginBottom: 20 }}>
              <form onSubmit={handleCompanySearchSubmit} className="rms-filter-bar">
                <div className="rms-form-group" style={{ flex: 2, minWidth: 220 }}>
                  <label className="rms-label" htmlFor="admin-company-keyword">
                    Tìm theo tên công ty hoặc chủ sở hữu
                  </label>
                  <input
                    id="admin-company-keyword"
                    type="text"
                    className="rms-input"
                    placeholder="Nhập tên công ty, họ tên hoặc email nhà tuyển dụng..."
                    value={companyKeywordInput}
                    onChange={(e) => setCompanyKeywordInput(e.target.value)}
                  />
                </div>

                <div className="rms-form-group" style={{ flex: 1, minWidth: 180 }}>
                  <label className="rms-label" htmlFor="admin-company-trusted">
                    Trạng thái tin cậy
                  </label>
                  <select
                    id="admin-company-trusted"
                    className="rms-select"
                    value={companyTrustFilter}
                    onChange={(e) => {
                      setCompanyTrustFilter(e.target.value as 'true' | 'false' | '');
                      setCompaniesPage(1);
                    }}
                  >
                    <option value="">Tất cả công ty</option>
                    <option value="true">🛡️ Công ty tin cậy</option>
                    <option value="false">⏳ Chưa tin cậy</option>
                  </select>
                </div>

                <div className="rms-form-actions" style={{ alignSelf: 'flex-end' }}>
                  <button type="submit" className="rms-btn rms-btn-primary">
                    🔍 Lọc công ty
                  </button>
                </div>
              </form>
            </section>

            {loadingCompanies ? (
              <div className="rms-loading-state">Đang tải danh sách công ty...</div>
            ) : companies.length === 0 ? (
              <div className="rms-empty-state">
                <h3>Không tìm thấy công ty nào</h3>
                <p>Hãy thử thay đổi từ khóa hoặc bộ lọc trạng thái tin cậy.</p>
              </div>
            ) : (
              <div className="rms-job-list">
                {companies.map((c) => (
                  <article key={c.id} className="rms-job-card">
                    <div className="rms-job-card-main">
                      <div className="rms-job-card-info">
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            flexWrap: 'wrap',
                          }}
                        >
                          <span
                            className={`rms-badge ${
                              c.isTrusted
                                ? 'rms-badge-status-approved'
                                : c.trustLocked
                                  ? 'rms-badge-status-rejected'
                                  : 'rms-badge-neutral'
                            }`}
                          >
                            {c.isTrusted
                              ? '🛡️ Tin cậy'
                              : c.trustLocked
                                ? '🔒 Khóa tin cậy'
                                : 'Chưa tin cậy'}
                          </span>
                          <h3 className="rms-job-card-title" style={{ margin: 0 }}>
                            <AppLink to={`/companies/${c.id}`}>{c.name}</AppLink>
                          </h3>
                        </div>

                        {c.owner && (
                          <p className="rms-job-card-company" style={{ marginTop: 6 }}>
                            👤 Nhà tuyển dụng: <strong>{c.owner.fullName}</strong> ({c.owner.email})
                          </p>
                        )}

                        <div className="rms-job-card-meta">
                          <span className="rms-badge rms-badge-info">
                            ✅ Tin sạch: {c.cleanJobCount}
                          </span>
                          <span
                            className={`rms-badge ${
                              c.violationCount > 0
                                ? 'rms-badge-status-rejected'
                                : 'rms-badge-neutral'
                            }`}
                          >
                            ⚠️ Vi phạm: {c.violationCount}
                          </span>
                          {c._count && (
                            <span className="rms-badge rms-badge-neutral">
                              📄 Tổng tin: {c._count.jobs}
                            </span>
                          )}
                          {c.trustedAt && c.isTrusted && (
                            <span className="rms-badge rms-badge-neutral">
                              🕒 Tin cậy từ: {formatDate(c.trustedAt)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="rms-job-card-actions">
                        <button
                          type="button"
                          className={`rms-btn rms-btn-sm ${
                            c.isTrusted ? 'rms-btn-danger' : 'rms-btn-primary'
                          }`}
                          disabled={processingCompanyId === c.id}
                          onClick={() => setConfirmCompanyTrust(c)}
                        >
                          {processingCompanyId === c.id
                            ? 'Đang xử lý...'
                            : c.isTrusted
                              ? '🔒 Tắt tin cậy'
                              : '🛡️ Bật tin cậy'}
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}

            <Pagination
              meta={companiesMeta}
              onPageChange={(nextPage) => setCompaniesPage(nextPage)}
            />
          </div>
        )}

        {/* ==================== TAB 3: QUẢN LÝ NGƯỜI DÙNG (UC21 · UC22) ==================== */}
        {activeTab === 'users' && (
          <div>
            <section className="rms-card" style={{ marginBottom: 20 }}>
              <form onSubmit={handleUserSearchSubmit} className="rms-filter-bar">
                <div className="rms-form-group" style={{ flex: 2, minWidth: 220 }}>
                  <label className="rms-label" htmlFor="admin-user-keyword">
                    Tìm theo Email hoặc Họ tên
                  </label>
                  <input
                    id="admin-user-keyword"
                    type="text"
                    className="rms-input"
                    placeholder="Nhập email hoặc họ tên người dùng..."
                    value={userKeywordInput}
                    onChange={(e) => setUserKeywordInput(e.target.value)}
                  />
                </div>

                <div className="rms-form-group" style={{ flex: 1, minWidth: 160 }}>
                  <label className="rms-label" htmlFor="admin-user-role">
                    Vai trò
                  </label>
                  <select
                    id="admin-user-role"
                    className="rms-select"
                    value={userRoleFilter}
                    onChange={(e) => {
                      setUserRoleFilter(e.target.value as Role | '');
                      setUsersPage(1);
                    }}
                  >
                    <option value="">Tất cả vai trò</option>
                    <option value="CANDIDATE">Ứng viên (CANDIDATE)</option>
                    <option value="RECRUITER">Nhà tuyển dụng (RECRUITER)</option>
                    <option value="ADMIN">Quản trị viên (ADMIN)</option>
                  </select>
                </div>

                <div className="rms-form-group" style={{ flex: 1, minWidth: 160 }}>
                  <label className="rms-label" htmlFor="admin-user-locked">
                    Trạng thái khóa
                  </label>
                  <select
                    id="admin-user-locked"
                    className="rms-select"
                    value={userLockFilter}
                    onChange={(e) => {
                      setUserLockFilter(e.target.value as 'true' | 'false' | '');
                      setUsersPage(1);
                    }}
                  >
                    <option value="">Tất cả</option>
                    <option value="false">🟢 Đang hoạt động</option>
                    <option value="true">🔴 Đã bị khóa</option>
                  </select>
                </div>

                <div className="rms-form-actions" style={{ alignSelf: 'flex-end' }}>
                  <button type="submit" className="rms-btn rms-btn-primary">
                    🔍 Lọc người dùng
                  </button>
                </div>
              </form>
            </section>

            {loadingUsers ? (
              <div className="rms-loading-state">Đang tải danh sách người dùng...</div>
            ) : users.length === 0 ? (
              <div className="rms-empty-state">
                <h3>Không tìm thấy người dùng nào</h3>
                <p>Hãy thử thay đổi từ khóa hoặc bộ lọc vai trò.</p>
              </div>
            ) : (
              <div className="rms-job-list">
                {users.map((u) => (
                  <article key={u.id} className="rms-job-card">
                    <div className="rms-job-card-main">
                      <div className="rms-job-card-info">
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            flexWrap: 'wrap',
                          }}
                        >
                          <span
                            className={`rms-badge ${
                              u.isLocked ? 'rms-badge-status-rejected' : 'rms-badge-status-approved'
                            }`}
                          >
                            {u.isLocked ? '🔴 Đã khóa' : '🟢 Đang hoạt động'}
                          </span>
                          <span className="rms-badge rms-badge-info">{ROLE_LABELS[u.role]}</span>
                          <h3 className="rms-job-card-title" style={{ margin: 0 }}>
                            {u.fullName}
                          </h3>
                        </div>

                        <p className="rms-job-card-company" style={{ marginTop: 6 }}>
                          ✉️ Email: <strong>{u.email}</strong>
                          {u.company && (
                            <>
                              {' '}
                              · 🏢 Công ty:{' '}
                              <AppLink to={`/companies/${u.company.id}`}>
                                <strong>{u.company.name}</strong>
                              </AppLink>
                            </>
                          )}
                        </p>

                        <div className="rms-job-card-meta">
                          <span className="rms-badge rms-badge-neutral">
                            📅 Ngày tham gia: {formatDate(u.createdAt)}
                          </span>
                        </div>
                      </div>

                      <div className="rms-job-card-actions">
                        {u.role !== 'ADMIN' ? (
                          <button
                            type="button"
                            className={`rms-btn rms-btn-sm ${
                              u.isLocked ? 'rms-btn-primary' : 'rms-btn-danger'
                            }`}
                            disabled={processingUserId === u.id}
                            onClick={() => setConfirmUserLock(u)}
                          >
                            {processingUserId === u.id
                              ? 'Đang xử lý...'
                              : u.isLocked
                                ? '🔓 Mở khóa tài khoản'
                                : '🔒 Khóa tài khoản'}
                          </button>
                        ) : (
                          <span className="rms-badge rms-badge-neutral">Tài khoản Admin</span>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}

            <Pagination meta={usersMeta} onPageChange={(nextPage) => setUsersPage(nextPage)} />
          </div>
        )}
      </div>

      {confirmCompanyTrust && (
        <Modal
          isOpen
          title={
            confirmCompanyTrust.isTrusted
              ? 'Xác nhận tắt Công ty tin cậy'
              : 'Xác nhận bật Công ty tin cậy'
          }
          onClose={() => {
            if (!processingCompanyId) setConfirmCompanyTrust(null);
          }}
        >
          <p style={{ marginTop: 0 }}>
            {confirmCompanyTrust.isTrusted
              ? `Bạn có chắc muốn tắt và khóa trạng thái Công ty tin cậy của "${confirmCompanyTrust.name}"?`
              : `Bạn có chắc muốn bật trạng thái Công ty tin cậy cho "${confirmCompanyTrust.name}"? Các tin mới sẽ được tự động duyệt.`}
          </p>
          <div className="rms-form-actions" style={{ justifyContent: 'flex-end', marginTop: 20 }}>
            <button
              type="button"
              className="rms-btn rms-btn-outline"
              disabled={processingCompanyId === confirmCompanyTrust.id}
              onClick={() => setConfirmCompanyTrust(null)}
            >
              Hủy bỏ
            </button>
            <button
              type="button"
              className={`rms-btn ${confirmCompanyTrust.isTrusted ? 'rms-btn-danger' : 'rms-btn-primary'}`}
              disabled={processingCompanyId === confirmCompanyTrust.id}
              onClick={() => {
                const target = confirmCompanyTrust;
                setConfirmCompanyTrust(null);
                void handleToggleCompanyTrust(target);
              }}
            >
              Xác nhận
            </button>
          </div>
        </Modal>
      )}

      {confirmUserLock && (
        <Modal
          isOpen
          title={
            confirmUserLock.isLocked ? 'Xác nhận mở khóa tài khoản' : 'Xác nhận khóa tài khoản'
          }
          onClose={() => {
            if (!processingUserId) setConfirmUserLock(null);
          }}
        >
          <p style={{ marginTop: 0 }}>
            {confirmUserLock.isLocked
              ? `Bạn có chắc muốn mở khóa tài khoản "${confirmUserLock.email}"?`
              : `Bạn có chắc muốn khóa tài khoản "${confirmUserLock.email}" và thu hồi toàn bộ phiên đăng nhập đang hoạt động?`}
          </p>
          <div className="rms-form-actions" style={{ justifyContent: 'flex-end', marginTop: 20 }}>
            <button
              type="button"
              className="rms-btn rms-btn-outline"
              disabled={processingUserId === confirmUserLock.id}
              onClick={() => setConfirmUserLock(null)}
            >
              Hủy bỏ
            </button>
            <button
              type="button"
              className={`rms-btn ${confirmUserLock.isLocked ? 'rms-btn-primary' : 'rms-btn-danger'}`}
              disabled={processingUserId === confirmUserLock.id}
              onClick={() => {
                const target = confirmUserLock;
                setConfirmUserLock(null);
                void handleToggleUserLock(target);
              }}
            >
              Xác nhận
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
