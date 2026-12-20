import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState, type FormEvent } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  fetchAdminReports,
  REPORT_REASON_LABELS,
  REPORT_STATUS_LABELS,
  resolveAdminJobReports,
  type AdminReportedJobGroup,
} from '../api/reports.api';
import { Modal } from '../components/common/Modal';
import { Pagination } from '../components/Pagination';
import { AppLink } from '../components/Router';
import type { PaginationMeta, ReportReason, ReportStatus } from '../types/models';
import { formatDate, JOB_STATUS_LABELS } from '../utils/formatters';

const takedownSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(5, 'Lý do gỡ tin phải có ít nhất 5 ký tự')
    .max(500, 'Lý do gỡ tin tối đa 500 ký tự'),
});

type TakedownFormValues = z.infer<typeof takedownSchema>;

export function AdminReportsPage() {
  const [statusFilter, setStatusFilter] = useState<ReportStatus>('OPEN');
  const [keywordInput, setKeywordInput] = useState<string>('');
  const [appliedKeyword, setAppliedKeyword] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [reloadKey, setReloadKey] = useState<number>(0);

  const [items, setItems] = useState<AdminReportedJobGroup[]>([]);
  const [meta, setMeta] = useState<PaginationMeta>({
    page: 1,
    pageSize: 10,
    total: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);
  const [takedownTarget, setTakedownTarget] = useState<AdminReportedJobGroup | null>(null);
  const [dismissTarget, setDismissTarget] = useState<AdminReportedJobGroup | null>(null);
  const [submittingDismiss, setSubmittingDismiss] = useState<boolean>(false);

  const {
    register,
    handleSubmit,
    reset: resetTakedownForm,
    formState: { errors: takedownErrors, isSubmitting: submittingTakedown },
  } = useForm<TakedownFormValues>({
    resolver: zodResolver(takedownSchema),
    defaultValues: { reason: '' },
  });

  useEffect(() => {
    let cancelled = false;

    const loadReports = async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetchAdminReports({
          page,
          pageSize: 10,
          status: statusFilter,
          keyword: appliedKeyword || undefined,
        });
        if (!cancelled) {
          setItems(res.data);
          setMeta(res.meta);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error ? err.message : 'Không thể tải danh sách báo cáo tin vi phạm',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void loadReports();
    return () => {
      cancelled = true;
    };
  }, [page, statusFilter, appliedKeyword, reloadKey]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    setPage(1);
    setAppliedKeyword(keywordInput.trim());
  };

  const handleTakedownSubmit = async (values: TakedownFormValues) => {
    if (!takedownTarget) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await resolveAdminJobReports(takedownTarget.jobId, {
        action: 'TAKEDOWN',
        reason: values.reason.trim(),
      });
      setSuccessMsg(
        `Đã gỡ tin "${takedownTarget.job.title}" và đánh dấu các báo cáo là Đã xử lý.`,
      );
      setTakedownTarget(null);
      resetTakedownForm();
      setReloadKey((k) => k + 1);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể gỡ tin tuyển dụng');
    }
  };

  const handleConfirmDismiss = async () => {
    if (!dismissTarget) return;
    setSubmittingDismiss(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const result = await resolveAdminJobReports(dismissTarget.jobId, {
        action: 'DISMISS',
      });
      const extraText = result.restored
        ? result.trustGranted
          ? ' Tin đã được khôi phục về APPROVED và công ty đã đạt lại trạng thái Tin cậy.'
          : ' Tin đã được khôi phục về trạng thái APPROVED.'
        : '';
      setSuccessMsg(`Đã bỏ qua các báo cáo cho tin "${dismissTarget.job.title}".${extraText}`);
      setDismissTarget(null);
      setReloadKey((k) => k + 1);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể bỏ qua báo cáo');
    } finally {
      setSubmittingDismiss(false);
    }
  };

  return (
    <div className="rms-container rms-page-section">
      <div className="rms-page-header">
        <div>
          <h1 className="rms-page-title">Hàng đợi báo cáo tin vi phạm</h1>
          <p className="rms-page-subtitle">
            Xem xét các tin tuyển dụng bị ứng viên báo cáo, gỡ tin vi phạm hoặc bỏ qua báo cáo không
            hợp lệ (UC29).
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="rms-alert rms-alert-error" role="alert">
          <span>{errorMsg}</span>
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
          <span>{successMsg}</span>
          <button
            type="button"
            className="rms-btn rms-btn-outline rms-btn-sm"
            onClick={() => setSuccessMsg(null)}
          >
            Đóng
          </button>
        </div>
      )}

      {/* Bộ lọc trạng thái & tìm kiếm */}
      <section className="rms-card" style={{ marginBottom: '20px' }}>
        <form
          onSubmit={handleSearch}
          style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}
        >
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {(['OPEN', 'RESOLVED', 'DISMISSED'] as ReportStatus[]).map((status) => (
              <button
                key={status}
                type="button"
                className={`rms-btn rms-btn-sm ${
                  statusFilter === status ? 'rms-btn-primary' : 'rms-btn-outline'
                }`}
                onClick={() => {
                  setStatusFilter(status);
                  setPage(1);
                }}
              >
                {REPORT_STATUS_LABELS[status]}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '8px', flex: 1, minWidth: '240px' }}>
            <input
              type="text"
              className="rms-input"
              placeholder="Tìm theo tiêu đề tin hoặc tên công ty..."
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
            />
            <button type="submit" className="rms-btn rms-btn-primary rms-btn-sm">
              Tìm kiếm
            </button>
          </div>
        </form>
      </section>

      {/* Danh sách tin bị báo cáo */}
      {loading ? (
        <div className="rms-loading-state">Đang tải danh sách báo cáo...</div>
      ) : items.length === 0 ? (
        <div className="rms-empty-state">
          <h2>Không có báo cáo nào</h2>
          <p>
            Hiện không có tin tuyển dụng nào có báo cáo ở trạng thái{' '}
            <strong>{REPORT_STATUS_LABELS[statusFilter]}</strong>.
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {items.map((group) => {
            const isExpanded = expandedJobId === group.jobId;
            const reasonEntries = Object.entries(group.reasonCounts) as [ReportReason, number][];

            return (
              <article key={group.jobId} className="rms-card">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '16px',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ flex: 1, minWidth: '260px' }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        flexWrap: 'wrap',
                        marginBottom: '6px',
                      }}
                    >
                      <h2 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}>
                        <AppLink to={`/jobs/${group.job.id}`}>{group.job.title}</AppLink>
                      </h2>
                      <span className="rms-badge rms-badge-neutral">
                        {JOB_STATUS_LABELS[group.job.status]}
                      </span>
                      {group.isAutoHidden && (
                        <span
                          className="rms-badge"
                          style={{
                            backgroundColor: '#fef2f2',
                            color: '#b91c1c',
                            border: '1px solid #fecaca',
                          }}
                        >
                          Bị tự ẩn do báo cáo
                        </span>
                      )}
                      <span className="rms-badge rms-badge-info">
                        {group.reportCount} báo cáo ({REPORT_STATUS_LABELS[statusFilter]})
                      </span>
                    </div>

                    <div style={{ fontSize: '14px', color: '#475569', marginBottom: '8px' }}>
                      Công ty: <strong>{group.job.company.name}</strong>
                      {group.job.company.isTrusted && (
                        <span style={{ marginLeft: '8px', color: '#15803d', fontWeight: 600 }}>
                          • Công ty tin cậy
                        </span>
                      )}
                      <span style={{ marginLeft: '8px' }}>
                        • Vi phạm: {group.job.company.violationCount}
                      </span>
                      {group.latestReportAt && (
                        <span style={{ marginLeft: '8px' }}>
                          • Báo cáo gần nhất: {formatDate(group.latestReportAt)}
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {reasonEntries.map(([reason, count]) => (
                        <span key={reason} className="rms-badge rms-badge-neutral">
                          {REPORT_REASON_LABELS[reason]}: {count}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="rms-btn rms-btn-outline rms-btn-sm"
                      onClick={() => setExpandedJobId(isExpanded ? null : group.jobId)}
                    >
                      {isExpanded ? 'Ẩn chi tiết' : `Xem ${group.reportCount} báo cáo`}
                    </button>

                    {statusFilter === 'OPEN' && (
                      <>
                        <button
                          type="button"
                          className="rms-btn rms-btn-outline rms-btn-sm"
                          onClick={() => setDismissTarget(group)}
                        >
                          Bỏ qua báo cáo
                        </button>
                        <button
                          type="button"
                          className="rms-btn rms-btn-danger rms-btn-sm"
                          onClick={() => {
                            resetTakedownForm({ reason: '' });
                            setTakedownTarget(group);
                          }}
                        >
                          Gỡ tin
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div
                    style={{
                      marginTop: '14px',
                      paddingTop: '14px',
                      borderTop: '1px solid #e2e8f0',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    }}
                  >
                    {group.reports.map((report) => (
                      <div
                        key={report.id}
                        style={{
                          backgroundColor: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          borderRadius: '8px',
                          padding: '10px 14px',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: '8px',
                            flexWrap: 'wrap',
                            fontSize: '13px',
                            marginBottom: '4px',
                          }}
                        >
                          <div>
                            <strong>{report.reporter.fullName}</strong> ({report.reporter.email}) —{' '}
                            <span style={{ color: '#b91c1c', fontWeight: 600 }}>
                              {REPORT_REASON_LABELS[report.reason]}
                            </span>
                          </div>
                          <span style={{ color: '#64748b' }}>{formatDate(report.createdAt)}</span>
                        </div>
                        {report.description ? (
                          <p style={{ margin: 0, fontSize: '14px', color: '#1e293b' }}>
                            {report.description}
                          </p>
                        ) : (
                          <p style={{ margin: 0, fontSize: '13px', color: '#94a3b8' }}>
                            (Không có mô tả chi tiết)
                          </p>
                        )}
                        {report.resolvedBy && report.resolvedAt && (
                          <div style={{ fontSize: '12px', color: '#64748b', marginTop: '6px' }}>
                            Xử lý bởi {report.resolvedBy.fullName} lúc{' '}
                            {formatDate(report.resolvedAt)}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {meta.totalPages > 1 && (
        <div style={{ marginTop: '20px' }}>
          <Pagination meta={meta} onPageChange={(nextPage) => setPage(nextPage)} />
        </div>
      )}

      {/* Modal Gỡ tin (TAKEDOWN) */}
      <Modal
        isOpen={Boolean(takedownTarget)}
        onClose={() => {
          if (submittingTakedown) return;
          setTakedownTarget(null);
          resetTakedownForm();
        }}
        title="Xác nhận gỡ tin tuyển dụng"
      >
        {takedownTarget && (
          <form onSubmit={(e) => void handleSubmit(handleTakedownSubmit)(e)} noValidate>
            <p style={{ fontSize: '14px', color: '#334155', marginBottom: '12px' }}>
              Tin <strong>{takedownTarget.job.title}</strong> ({takedownTarget.job.company.name}) sẽ
              chuyển sang trạng thái <strong>REJECTED</strong>, tăng số lần vi phạm của công ty và
              thu hồi trạng thái tin cậy.
            </p>
            <div style={{ marginBottom: '16px' }}>
              <label
                htmlFor="takedown-reason"
                style={{ display: 'block', fontWeight: 600, fontSize: '14px', marginBottom: '6px' }}
              >
                Lý do gỡ tin <span style={{ color: '#dc2626' }}>*</span>
              </label>
              <textarea
                id="takedown-reason"
                className="rms-input"
                rows={4}
                placeholder="Nhập lý do gỡ tin rõ ràng (5–500 ký tự) để gửi thông báo cho nhà tuyển dụng..."
                disabled={submittingTakedown}
                {...register('reason')}
              />
              {takedownErrors.reason && (
                <p style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>
                  {takedownErrors.reason.message}
                </p>
              )}
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="rms-btn rms-btn-outline"
                disabled={submittingTakedown}
                onClick={() => {
                  setTakedownTarget(null);
                  resetTakedownForm();
                }}
              >
                Hủy
              </button>
              <button
                type="submit"
                className="rms-btn rms-btn-danger"
                disabled={submittingTakedown}
              >
                {submittingTakedown ? 'Đang gỡ tin...' : 'Xác nhận gỡ tin'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal Bỏ qua báo cáo (DISMISS) */}
      <Modal
        isOpen={Boolean(dismissTarget)}
        onClose={() => {
          if (submittingDismiss) return;
          setDismissTarget(null);
        }}
        title="Xác nhận bỏ qua báo cáo"
      >
        {dismissTarget && (
          <div>
            <p style={{ fontSize: '14px', color: '#334155', marginBottom: '16px' }}>
              Toàn bộ <strong>{dismissTarget.reportCount}</strong> báo cáo đang mở của tin{' '}
              <strong>{dismissTarget.job.title}</strong> sẽ được đánh dấu là{' '}
              <strong>Đã bỏ qua</strong>.
              {dismissTarget.isAutoHidden && (
                <>
                  {' '}
                  Vì tin này đang bị tự ẩn do báo cáo, tin sẽ được khôi phục lại trạng thái{' '}
                  <strong>APPROVED</strong> và hệ thống sẽ tự động tính lại độ tin cậy cho công ty.
                </>
              )}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="rms-btn rms-btn-outline"
                disabled={submittingDismiss}
                onClick={() => setDismissTarget(null)}
              >
                Hủy
              </button>
              <button
                type="button"
                className="rms-btn rms-btn-primary"
                disabled={submittingDismiss}
                onClick={() => void handleConfirmDismiss()}
              >
                {submittingDismiss ? 'Đang xử lý...' : 'Xác nhận bỏ qua'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
