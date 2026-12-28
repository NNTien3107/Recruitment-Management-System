import axios from 'axios';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useInRouterContext, useSearchParams } from 'react-router-dom';
import { applicationApi } from '../../api/applicationApi';
import type { ApplicationItem, ApplicationStatus } from '../../api/applicationApi';
import type { EducationItem, ExperienceItem } from '../../api/candidateApi';
import { fetchRecruiterJobs } from '../../api/jobs.api';
import { Modal } from '../../components/common/Modal';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Pagination } from '../../components/Pagination';
import { getErrorMessage } from '../../lib/errors';
import type { JobItem, PaginationMeta } from '../../types/models';
import { JOB_STATUS_LABELS } from '../../utils/formatters';

const PAGE_SIZE = 10;
const SEARCH_DEBOUNCE_MS = 400;
const JOBS_FETCH_PAGE_SIZE = 50;
const MAX_JOBS_PAGES = 10;

function resolveErrorText(err: unknown): string {
  if (axios.isAxiosError(err)) {
    return getErrorMessage(err);
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'Đã có lỗi xảy ra, vui lòng thử lại';
}

// Các trạng thái tiếp theo hợp lệ dành cho Nhà tuyển dụng (UC18 - H3: không bao gồm WITHDRAWN)
const ALLOWED_TRANSITIONS: Record<ApplicationStatus, ApplicationStatus[]> = {
  APPLIED: ['REVIEWING', 'REJECTED'],
  REVIEWING: ['INTERVIEW_SCHEDULED', 'REJECTED'],
  INTERVIEW_SCHEDULED: ['OFFERED', 'REVIEWING', 'REJECTED'],
  OFFERED: ['ACCEPTED', 'REJECTED'],
  ACCEPTED: [],
  REJECTED: [],
  WITHDRAWN: [],
};

const STATUS_LABELS: Record<ApplicationStatus, string> = {
  APPLIED: 'Đã nộp đơn',
  REVIEWING: 'Đang xem xét hồ sơ',
  INTERVIEW_SCHEDULED: 'Lên lịch phỏng vấn',
  OFFERED: 'Gửi lời mời nhận việc (Offer)',
  ACCEPTED: 'Chấp nhận offer / Trúng tuyển',
  REJECTED: 'Từ chối ứng viên',
  WITHDRAWN: 'Đã rút đơn',
};

interface JobApplicantsContentProps {
  initialJobId: string;
  onSyncJobIdToUrl?: (nextJobId: string) => void;
}

const JobApplicantsContent: React.FC<JobApplicantsContentProps> = ({
  initialJobId,
  onSyncJobIdToUrl,
}) => {
  const inRouter = useInRouterContext();

  // Danh sách tin tuyển dụng của chính Recruiter (M6)
  const [recruiterJobs, setRecruiterJobs] = useState<JobItem[]>([]);
  const [jobsLoading, setJobsLoading] = useState<boolean>(true);
  const [jobsError, setJobsError] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string>('');

  // Danh sách ứng viên & phân trang (M7)
  const [applicants, setApplicants] = useState<ApplicationItem[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    pageSize: PAGE_SIZE,
    total: 0,
    totalPages: 0,
  });
  const [page, setPage] = useState<number>(1);
  const [loading, setLoading] = useState(false);
  const [downloadingAppId, setDownloadingAppId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | ''>('');
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Detail Modal state (UC17)
  const [selectedApp, setSelectedApp] = useState<ApplicationItem | null>(null);

  // Status Change Modal state (UC18)
  const [statusModalApp, setStatusModalApp] = useState<ApplicationItem | null>(null);
  const [targetStatus, setTargetStatus] = useState<ApplicationStatus | ''>('');
  const [statusNote, setStatusNote] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Tải danh sách tin tuyển dụng thuộc sở hữu của Recruiter hiện tại
  const loadRecruiterJobs = useCallback(async () => {
    setJobsLoading(true);
    setJobsError(null);
    try {
      const firstPage = await fetchRecruiterJobs({
        page: 1,
        pageSize: JOBS_FETCH_PAGE_SIZE,
      });
      let allJobs = [...firstPage.data];
      const totalPages = Math.min(firstPage.meta?.totalPages ?? 1, MAX_JOBS_PAGES);

      for (let p = 2; p <= totalPages; p++) {
        const nextRes = await fetchRecruiterJobs({
          page: p,
          pageSize: JOBS_FETCH_PAGE_SIZE,
        });
        allJobs = allJobs.concat(nextRes.data);
      }

      setRecruiterJobs(allJobs);

      if (initialJobId) {
        const ownedJob = allJobs.find((j) => j.id === initialJobId);
        if (ownedJob) {
          setJobId(ownedJob.id);
        } else {
          setJobId('');
          setMessage({
            type: 'error',
            text: 'Tin tuyển dụng được chọn không tồn tại hoặc không thuộc quyền quản lý của bạn.',
          });
        }
      }
    } catch (err: unknown) {
      setJobsError(resolveErrorText(err));
      setRecruiterJobs([]);
    } finally {
      setJobsLoading(false);
    }
  }, [initialJobId]);

  useEffect(() => {
    void Promise.resolve().then(loadRecruiterJobs);
  }, [loadRecruiterJobs]);

  // Debounce từ khóa tìm kiếm ứng viên (L9)
  useEffect(() => {
    const trimmed = keyword.trim();
    if (trimmed === appliedKeyword) {
      return;
    }

    const timerId = window.setTimeout(() => {
      setPage(1);
      setAppliedKeyword(trimmed);
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [keyword, appliedKeyword]);

  const latestRequestRef = useRef(0);

  const loadApplicants = useCallback(async () => {
    const requestId = ++latestRequestRef.current;
    if (!jobId) {
      setApplicants([]);
      setMeta({ page: 1, pageSize: PAGE_SIZE, total: 0, totalPages: 0 });
      return;
    }

    try {
      setLoading(true);
      const res = await applicationApi.getJobApplications(jobId, {
        page,
        pageSize: PAGE_SIZE,
        status: statusFilter || undefined,
        keyword: appliedKeyword || undefined,
      });

      if (requestId !== latestRequestRef.current) return;

      if (res.meta.totalPages > 0 && page > res.meta.totalPages) {
        setPage(res.meta.totalPages);
        return;
      }

      setApplicants(res.data);
      setMeta(res.meta);
    } catch (err: unknown) {
      if (requestId !== latestRequestRef.current) return;
      setMessage({
        type: 'error',
        text: `Không thể tải danh sách ứng viên: ${resolveErrorText(err)}`,
      });
      setApplicants([]);
      setMeta({ page: 1, pageSize: PAGE_SIZE, total: 0, totalPages: 0 });
    } finally {
      if (requestId === latestRequestRef.current) {
        setLoading(false);
      }
    }
  }, [jobId, page, statusFilter, appliedKeyword]);

  useEffect(() => {
    if (jobId) {
      void Promise.resolve().then(loadApplicants);
    }
  }, [jobId, loadApplicants]);

  const handleSelectJob = (nextJobId: string) => {
    setMessage(null);
    setPage(1);
    setJobId(nextJobId);
    if (!nextJobId) {
      setApplicants([]);
      setMeta({ page: 1, pageSize: PAGE_SIZE, total: 0, totalPages: 0 });
    }
    onSyncJobIdToUrl?.(nextJobId);
  };

  const handleManualSearch = () => {
    const trimmed = keyword.trim();
    if (trimmed !== appliedKeyword) {
      setPage(1);
      setAppliedKeyword(trimmed);
    } else if (page !== 1) {
      setPage(1);
    } else if (jobId) {
      setMessage(null);
      void loadApplicants();
    }
  };

  const handleViewDetail = async (app: ApplicationItem) => {
    setSelectedApp(app);
    try {
      const detail = await applicationApi.getRecruiterApplicationDetail(app.id);
      setSelectedApp(detail);
    } catch (err: unknown) {
      setMessage({
        type: 'error',
        text: `Không thể tải chi tiết mới nhất của hồ sơ ứng viên: ${resolveErrorText(err)}`,
      });
    }
  };

  const handleDownloadCv = async (app: ApplicationItem) => {
    try {
      setDownloadingAppId(app.id);
      setMessage(null);
      await applicationApi.downloadApplicantCv(app.id, app.cv?.originalName);
    } catch (err: unknown) {
      setMessage({ type: 'error', text: `Không thể tải CV ứng viên: ${resolveErrorText(err)}` });
    } finally {
      setDownloadingAppId(null);
    }
  };

  const handleOpenStatusModal = (app: ApplicationItem) => {
    setStatusModalApp(app);
    const nextOptions = ALLOWED_TRANSITIONS[app.status] || [];
    setTargetStatus(nextOptions[0] || '');
    setStatusNote('');
  };

  const handleStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusModalApp || !targetStatus) return;

    try {
      setUpdatingStatus(true);
      await applicationApi.updateStatus(statusModalApp.id, {
        status: targetStatus as ApplicationStatus,
        note: statusNote,
      });
      setMessage({
        type: 'success',
        text: `Đã cập nhật trạng thái đơn sang "${STATUS_LABELS[targetStatus as ApplicationStatus]}" thành công!`,
      });
      setStatusModalApp(null);
      await loadApplicants();
    } catch (err: unknown) {
      setMessage({
        type: 'error',
        text: `Lỗi khi đổi trạng thái: ${resolveErrorText(err)}`,
      });
    } finally {
      setUpdatingStatus(false);
    }
  };

  const selectedProfile = selectedApp?.candidate?.candidateProfile;
  const selectedExperience: ExperienceItem[] = Array.isArray(selectedProfile?.experience)
    ? selectedProfile.experience
    : [];
  const selectedEducation: EducationItem[] = Array.isArray(selectedProfile?.education)
    ? selectedProfile.education
    : [];

  return (
    <div style={{ maxWidth: '1150px', margin: '32px auto', padding: '0 20px' }}>
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: '26px', fontWeight: '700', color: '#111827', margin: '0 0 6px 0' }}>
          Quản lý ứng viên phía Nhà tuyển dụng
        </h1>
        <p style={{ color: '#6b7280', fontSize: '14px', margin: 0 }}>
          Xem danh sách ứng viên theo tin tuyển dụng, xem chi tiết hồ sơ, tải file CV và chuyển đổi
          trạng thái hồ sơ.
        </p>
      </div>

      {message && (
        <div
          role={message.type === 'error' ? 'alert' : 'status'}
          style={{
            padding: '12px 16px',
            borderRadius: '8px',
            marginBottom: '20px',
            fontSize: '14px',
            backgroundColor: message.type === 'success' ? '#f0fdf4' : '#fef2f2',
            color: message.type === 'success' ? '#166534' : '#991b1b',
            border: `1px solid ${message.type === 'success' ? '#bbf7d0' : '#fecaca'}`,
          }}
        >
          {message.text}
        </div>
      )}

      {jobsError && (
        <div
          role="alert"
          style={{
            padding: '12px 16px',
            borderRadius: '8px',
            marginBottom: '20px',
            fontSize: '14px',
            backgroundColor: '#fef2f2',
            color: '#991b1b',
            border: '1px solid #fecaca',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
          }}
        >
          <span>Không thể tải danh sách tin tuyển dụng: {jobsError}</span>
          <button
            type="button"
            onClick={() => void loadRecruiterJobs()}
            style={{
              padding: '6px 12px',
              borderRadius: '6px',
              border: '1px solid #fca5a5',
              backgroundColor: '#ffffff',
              color: '#991b1b',
              cursor: 'pointer',
              fontSize: '13px',
              fontWeight: 500,
            }}
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Thanh chọn Tin tuyển dụng và Bộ lọc ứng viên */}
      <div
        style={{
          backgroundColor: '#ffffff',
          padding: '20px',
          borderRadius: '12px',
          border: '1px solid #e5e7eb',
          marginBottom: '24px',
          boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
        }}
      >
        <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr auto auto', gap: '12px' }}>
          <div>
            <label
              htmlFor="recruiter-job-select"
              style={{
                display: 'block',
                fontSize: '13px',
                fontWeight: '500',
                color: '#4b5563',
                marginBottom: '4px',
              }}
            >
              Tin tuyển dụng *
            </label>
            <select
              id="recruiter-job-select"
              aria-label="Chọn tin tuyển dụng"
              disabled={jobsLoading || recruiterJobs.length === 0}
              value={jobId}
              onChange={(e) => handleSelectJob(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: '6px',
                border: '1px solid #d1d5db',
                fontSize: '14px',
                backgroundColor: '#ffffff',
                height: '38px',
                boxSizing: 'border-box',
              }}
            >
              <option value="">
                {jobsLoading
                  ? 'Đang tải danh sách tin...'
                  : recruiterJobs.length === 0
                    ? 'Chưa có tin tuyển dụng nào'
                    : '-- Chọn tin tuyển dụng --'}
              </option>
              {recruiterJobs.map((job) => (
                <option key={job.id} value={job.id}>
                  {job.title} ({JOB_STATUS_LABELS[job.status] ?? job.status})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="applicant-keyword-input"
              style={{
                display: 'block',
                fontSize: '13px',
                fontWeight: '500',
                color: '#4b5563',
                marginBottom: '4px',
              }}
            >
              Tìm kiếm ứng viên
            </label>
            <input
              id="applicant-keyword-input"
              type="text"
              maxLength={100}
              disabled={!jobId}
              placeholder="Tên hoặc email ứng viên..."
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleManualSearch();
                }
              }}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: '6px',
                border: '1px solid #d1d5db',
                fontSize: '14px',
                height: '38px',
                boxSizing: 'border-box',
              }}
            />
          </div>

          <div>
            <label
              htmlFor="applicant-status-filter"
              style={{
                display: 'block',
                fontSize: '13px',
                fontWeight: '500',
                color: '#4b5563',
                marginBottom: '4px',
              }}
            >
              Trạng thái
            </label>
            <select
              id="applicant-status-filter"
              aria-label="Lọc trạng thái ứng viên"
              disabled={!jobId}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as ApplicationStatus | '');
                setPage(1);
              }}
              style={{
                padding: '8px 12px',
                borderRadius: '6px',
                border: '1px solid #d1d5db',
                fontSize: '14px',
                backgroundColor: '#ffffff',
                height: '38px',
              }}
            >
              <option value="">Tất cả</option>
              <option value="APPLIED">Đã nộp đơn</option>
              <option value="REVIEWING">Đang xem xét</option>
              <option value="INTERVIEW_SCHEDULED">Lịch phỏng vấn</option>
              <option value="OFFERED">Đã gửi Offer</option>
              <option value="ACCEPTED">Trúng tuyển</option>
              <option value="REJECTED">Từ chối</option>
              <option value="WITHDRAWN">Đã rút đơn</option>
            </select>
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-end' }}>
            <button
              type="button"
              disabled={!jobId || loading}
              onClick={handleManualSearch}
              style={{
                backgroundColor: '#2563eb',
                color: '#ffffff',
                border: 'none',
                padding: '8px 20px',
                borderRadius: '6px',
                fontSize: '14px',
                fontWeight: '500',
                height: '38px',
                cursor: !jobId || loading ? 'not-allowed' : 'pointer',
                opacity: !jobId || loading ? 0.65 : 1,
              }}
            >
              Tải danh sách
            </button>
          </div>
        </div>
      </div>

      {/* Bảng ứng viên */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e5e7eb',
          overflow: 'hidden',
          boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
        }}
      >
        {jobsLoading ? (
          <div style={{ textAlign: 'center', padding: '48px', color: '#6b7280' }}>
            Đang tải danh sách tin tuyển dụng...
          </div>
        ) : recruiterJobs.length === 0 && !jobsError ? (
          <div style={{ textAlign: 'center', padding: '48px', color: '#6b7280' }}>
            <p style={{ margin: '0 0 12px 0' }}>
              Doanh nghiệp của bạn chưa đăng tin tuyển dụng nào.
            </p>
            {inRouter ? (
              <Link
                to="/recruiter/jobs"
                style={{ color: '#2563eb', fontWeight: 600, textDecoration: 'none' }}
              >
                Đi tới trang Quản lý tin tuyển dụng →
              </Link>
            ) : (
              <a
                href="/recruiter/jobs"
                style={{ color: '#2563eb', fontWeight: 600, textDecoration: 'none' }}
              >
                Đi tới trang Quản lý tin tuyển dụng →
              </a>
            )}
          </div>
        ) : !jobId ? (
          <div style={{ textAlign: 'center', padding: '48px', color: '#6b7280' }}>
            Vui lòng chọn một tin tuyển dụng ở trên để xem danh sách ứng viên.
          </div>
        ) : loading ? (
          <div style={{ textAlign: 'center', padding: '48px', color: '#6b7280' }}>
            Đang tải dữ liệu ứng viên...
          </div>
        ) : applicants.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px', color: '#6b7280' }}>
            Chưa có ứng viên nào nộp hồ sơ cho tin tuyển dụng này hoặc không tìm thấy dữ liệu.
          </div>
        ) : (
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              textAlign: 'left',
              fontSize: '14px',
            }}
          >
            <thead
              style={{
                backgroundColor: '#f9fafb',
                borderBottom: '1px solid #e5e7eb',
                color: '#4b5563',
              }}
            >
              <tr>
                <th style={{ padding: '14px 20px' }}>Ứng viên</th>
                <th style={{ padding: '14px 20px' }}>Chức danh hồ sơ</th>
                <th style={{ padding: '14px 20px' }}>Ngày nộp</th>
                <th style={{ padding: '14px 20px' }}>CV đính kèm</th>
                <th style={{ padding: '14px 20px' }}>Trạng thái</th>
                <th style={{ padding: '14px 20px', textAlign: 'right' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {applicants.map((app) => (
                <tr key={app.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                  <td style={{ padding: '16px 20px' }}>
                    <div style={{ fontWeight: '600', color: '#111827' }}>
                      {app.candidate?.fullName || 'Ứng viên'}
                    </div>
                    <div style={{ fontSize: '13px', color: '#6b7280', marginTop: '2px' }}>
                      {app.candidate?.email}
                    </div>
                  </td>
                  <td style={{ padding: '16px 20px', color: '#4b5563' }}>
                    {app.candidate?.candidateProfile?.title || 'Chưa cập nhật'}
                  </td>
                  <td style={{ padding: '16px 20px', color: '#6b7280' }}>
                    {new Date(app.createdAt).toLocaleDateString('vi-VN')}
                  </td>
                  <td style={{ padding: '16px 20px' }}>
                    <button
                      type="button"
                      disabled={downloadingAppId === app.id}
                      onClick={() => void handleDownloadCv(app)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        color: '#2563eb',
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        fontSize: '14px',
                        fontWeight: '500',
                        cursor: downloadingAppId === app.id ? 'not-allowed' : 'pointer',
                        opacity: downloadingAppId === app.id ? 0.7 : 1,
                      }}
                    >
                      📄 {downloadingAppId === app.id ? 'Đang tải...' : 'Tải CV'}
                    </button>
                  </td>
                  <td style={{ padding: '16px 20px' }}>
                    <StatusBadge status={app.status} />
                  </td>
                  <td style={{ padding: '16px 20px', textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: '8px' }}>
                      <button
                        type="button"
                        onClick={() => void handleViewDetail(app)}
                        style={{
                          backgroundColor: '#eff6ff',
                          color: '#2563eb',
                          border: '1px solid #bfdbfe',
                          padding: '6px 12px',
                          borderRadius: '6px',
                          fontSize: '13px',
                          fontWeight: '500',
                          cursor: 'pointer',
                        }}
                      >
                        Hồ sơ
                      </button>

                      {ALLOWED_TRANSITIONS[app.status]?.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleOpenStatusModal(app)}
                          style={{
                            backgroundColor: '#f3f4f6',
                            color: '#374151',
                            border: '1px solid #d1d5db',
                            padding: '6px 12px',
                            borderRadius: '6px',
                            fontSize: '13px',
                            fontWeight: '500',
                            cursor: 'pointer',
                          }}
                        >
                          Đổi trạng thái
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {!loading && jobId && meta.totalPages > 1 && (
        <div style={{ marginTop: '20px' }}>
          <Pagination meta={meta} onPageChange={(nextPage) => setPage(nextPage)} />
        </div>
      )}

      {/* Modal Chi tiết hồ sơ ứng viên (UC17) */}
      {selectedApp && (
        <Modal
          isOpen={!!selectedApp}
          onClose={() => setSelectedApp(null)}
          title="Chi tiết hồ sơ ứng viên"
          maxWidth="700px"
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              marginBottom: '20px',
            }}
          >
            <div>
              <div style={{ fontSize: '20px', fontWeight: '700', color: '#111827' }}>
                {selectedApp.candidate?.fullName}
              </div>
              {selectedProfile?.title && (
                <div
                  style={{
                    fontSize: '14px',
                    fontWeight: '600',
                    color: '#2563eb',
                    marginTop: '2px',
                  }}
                >
                  {selectedProfile.title}
                </div>
              )}
              <div style={{ fontSize: '14px', color: '#6b7280', marginTop: '2px' }}>
                {selectedApp.candidate?.email} • {selectedProfile?.phone || 'Chưa có SĐT'}
              </div>
              {selectedProfile?.address && (
                <div style={{ fontSize: '13px', color: '#6b7280', marginTop: '2px' }}>
                  Địa chỉ: {selectedProfile.address}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={downloadingAppId === selectedApp.id}
              onClick={() => void handleDownloadCv(selectedApp)}
              style={{
                backgroundColor: '#2563eb',
                color: '#fff',
                border: 'none',
                padding: '8px 16px',
                borderRadius: '8px',
                fontSize: '13px',
                fontWeight: '600',
                cursor: downloadingAppId === selectedApp.id ? 'not-allowed' : 'pointer',
                opacity: downloadingAppId === selectedApp.id ? 0.7 : 1,
              }}
            >
              {downloadingAppId === selectedApp.id ? 'Đang tải CV...' : 'Tải CV ứng viên'}
            </button>
          </div>

          {selectedProfile?.bio && (
            <div
              style={{
                backgroundColor: '#f9fafb',
                padding: '14px',
                borderRadius: '8px',
                marginBottom: '16px',
              }}
            >
              <div
                style={{
                  fontSize: '12px',
                  fontWeight: '600',
                  color: '#6b7280',
                  textTransform: 'uppercase',
                }}
              >
                Giới thiệu bản thân
              </div>
              <p
                style={{
                  margin: '6px 0 0 0',
                  fontSize: '14px',
                  color: '#374151',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {selectedProfile.bio}
              </p>
            </div>
          )}

          {/* Kỹ năng */}
          {Array.isArray(selectedProfile?.skills) && selectedProfile.skills.length > 0 && (
            <div style={{ marginBottom: '16px' }}>
              <div
                style={{
                  fontSize: '13px',
                  fontWeight: '600',
                  color: '#4b5563',
                  marginBottom: '8px',
                }}
              >
                Kỹ năng chuyên môn
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {selectedProfile.skills.map((skill) => (
                  <span
                    key={skill}
                    style={{
                      backgroundColor: '#e0f2fe',
                      color: '#0369a1',
                      padding: '3px 8px',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Kinh nghiệm làm việc */}
          {selectedExperience.length > 0 && (
            <div style={{ marginBottom: '16px' }}>
              <div
                style={{
                  fontSize: '13px',
                  fontWeight: '600',
                  color: '#4b5563',
                  marginBottom: '8px',
                }}
              >
                Kinh nghiệm làm việc
              </div>
              <div style={{ display: 'grid', gap: '8px' }}>
                {selectedExperience.map((exp, idx) => (
                  <div
                    key={`${exp.company}-${idx}`}
                    style={{
                      backgroundColor: '#f9fafb',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: '1px solid #e5e7eb',
                    }}
                  >
                    <div style={{ fontSize: '14px', fontWeight: '600', color: '#111827' }}>
                      {exp.position} — {exp.company}
                    </div>
                    <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '2px' }}>
                      {[exp.startDate, exp.endDate].filter(Boolean).join(' - ')}
                    </div>
                    {exp.description && (
                      <div
                        style={{
                          fontSize: '13px',
                          color: '#374151',
                          marginTop: '4px',
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {exp.description}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quá trình học vấn */}
          {selectedEducation.length > 0 && (
            <div style={{ marginBottom: '16px' }}>
              <div
                style={{
                  fontSize: '13px',
                  fontWeight: '600',
                  color: '#4b5563',
                  marginBottom: '8px',
                }}
              >
                Quá trình học vấn
              </div>
              <div style={{ display: 'grid', gap: '8px' }}>
                {selectedEducation.map((edu, idx) => (
                  <div
                    key={`${edu.school}-${idx}`}
                    style={{
                      backgroundColor: '#f9fafb',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: '1px solid #e5e7eb',
                    }}
                  >
                    <div style={{ fontSize: '14px', fontWeight: '600', color: '#111827' }}>
                      {edu.school}
                    </div>
                    {(edu.degree || edu.major) && (
                      <div style={{ fontSize: '13px', color: '#374151', marginTop: '2px' }}>
                        {[edu.degree, edu.major].filter(Boolean).join(' • ')}
                      </div>
                    )}
                    {(edu.startDate || edu.endDate) && (
                      <div style={{ fontSize: '12px', color: '#6b7280', marginTop: '2px' }}>
                        Niên khóa: {[edu.startDate, edu.endDate].filter(Boolean).join(' - ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Cover Letter */}
          {selectedApp.coverLetter && (
            <div
              style={{
                backgroundColor: '#fefce8',
                padding: '14px',
                borderRadius: '8px',
                marginBottom: '20px',
                border: '1px solid #fef08a',
              }}
            >
              <div
                style={{
                  fontSize: '12px',
                  fontWeight: '600',
                  color: '#a16207',
                  textTransform: 'uppercase',
                }}
              >
                Thư ngỏ / Lời nhắn ứng tuyển
              </div>
              <p
                style={{
                  margin: '6px 0 0 0',
                  fontSize: '14px',
                  color: '#713f12',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {selectedApp.coverLetter}
              </p>
            </div>
          )}

          {/* Lịch sử trạng thái */}
          <div>
            <div
              style={{
                fontSize: '14px',
                fontWeight: '600',
                color: '#374151',
                marginBottom: '12px',
              }}
            >
              Tiến trình xử lý hồ sơ
            </div>
            <div style={{ paddingLeft: '16px', borderLeft: '2px solid #e5e7eb' }}>
              {selectedApp.statusHistory?.map((h, i) => (
                <div key={h.id || i} style={{ marginBottom: '14px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <StatusBadge status={h.toStatus} />
                    <span style={{ fontSize: '12px', color: '#6b7280' }}>
                      {new Date(h.createdAt).toLocaleString('vi-VN')}
                    </span>
                  </div>
                  {h.note && (
                    <div style={{ fontSize: '13px', color: '#4b5563', marginTop: '4px' }}>
                      Ghi chú: {h.note}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </Modal>
      )}

      {/* Modal Cập nhật trạng thái (UC18) */}
      {statusModalApp && (
        <Modal
          isOpen={!!statusModalApp}
          onClose={() => setStatusModalApp(null)}
          title="Cập nhật trạng thái ứng viên"
        >
          <form onSubmit={(e) => void handleStatusSubmit(e)}>
            <div style={{ marginBottom: '16px' }}>
              <div style={{ fontSize: '14px', color: '#4b5563', marginBottom: '4px' }}>
                Ứng viên: <strong>{statusModalApp.candidate?.fullName}</strong>
              </div>
              <div style={{ fontSize: '14px', color: '#4b5563' }}>
                Trạng thái hiện tại: <StatusBadge status={statusModalApp.status} />
              </div>
            </div>

            <div style={{ marginBottom: '16px' }}>
              <label
                htmlFor="recruiter-target-status-select"
                style={{
                  display: 'block',
                  fontSize: '14px',
                  fontWeight: '500',
                  color: '#374151',
                  marginBottom: '6px',
                }}
              >
                Chuyển sang trạng thái tiếp theo *
              </label>
              <select
                id="recruiter-target-status-select"
                required
                value={targetStatus}
                onChange={(e) => setTargetStatus(e.target.value as ApplicationStatus)}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  border: '1px solid #d1d5db',
                  fontSize: '14px',
                  backgroundColor: '#ffffff',
                  boxSizing: 'border-box',
                }}
              >
                {ALLOWED_TRANSITIONS[statusModalApp.status]?.map((st) => (
                  <option key={st} value={st}>
                    {STATUS_LABELS[st]} ({st})
                  </option>
                ))}
              </select>
            </div>

            <div style={{ marginBottom: '20px' }}>
              <label
                htmlFor="recruiter-status-note"
                style={{
                  display: 'block',
                  fontSize: '14px',
                  fontWeight: '500',
                  color: '#374151',
                  marginBottom: '6px',
                }}
              >
                Ghi chú / Lý do thay đổi (được lưu vào lịch sử)
              </label>
              <textarea
                id="recruiter-status-note"
                rows={3}
                maxLength={500}
                placeholder="VD: Đã hoàn thành phỏng vấn kỹ thuật vòng 1, hẹn lịch vòng 2..."
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  border: '1px solid #d1d5db',
                  fontSize: '14px',
                  resize: 'vertical',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setStatusModalApp(null)}
                style={{
                  padding: '8px 16px',
                  borderRadius: '6px',
                  border: '1px solid #d1d5db',
                  backgroundColor: '#fff',
                  cursor: 'pointer',
                }}
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={updatingStatus}
                style={{
                  padding: '8px 20px',
                  borderRadius: '6px',
                  border: 'none',
                  backgroundColor: '#2563eb',
                  color: '#fff',
                  fontWeight: '600',
                  cursor: updatingStatus ? 'not-allowed' : 'pointer',
                }}
              >
                {updatingStatus ? 'Đang cập nhật...' : 'Xác nhận chuyển trạng thái'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};

const JobApplicantsWithRouter: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialJobId = searchParams.get('jobId') || '';

  const handleSyncJobIdToUrl = useCallback(
    (nextJobId: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (nextJobId) {
            next.set('jobId', nextJobId);
          } else {
            next.delete('jobId');
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  return (
    <JobApplicantsContent initialJobId={initialJobId} onSyncJobIdToUrl={handleSyncJobIdToUrl} />
  );
};

export const JobApplicantsPage: React.FC = () => {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return <JobApplicantsWithRouter />;
  }
  const fallbackJobId = new URLSearchParams(window.location.search).get('jobId') || '';
  return <JobApplicantsContent initialJobId={fallbackJobId} />;
};
