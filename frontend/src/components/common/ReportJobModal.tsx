import { zodResolver } from '@hookform/resolvers/zod';
import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ApiError } from '../../api/client';
import { REPORT_REASON_LABELS, reportJob } from '../../api/reports.api';
import type { ReportReason } from '../../types/models';
import { Modal } from './Modal';

const REPORT_REASONS: ReportReason[] = [
  'SCAM',
  'MISLEADING',
  'DUPLICATE',
  'INAPPROPRIATE',
  'OTHER',
];

const reportJobSchema = z.object({
  reason: z.enum(['SCAM', 'MISLEADING', 'DUPLICATE', 'INAPPROPRIATE', 'OTHER'], {
    message: 'Vui lòng chọn lý do báo cáo',
  }),
  description: z
    .string()
    .trim()
    .max(1000, 'Mô tả chi tiết tối đa 1000 ký tự')
    .optional(),
});

type ReportJobFormValues = z.infer<typeof reportJobSchema>;

export interface ReportJobTarget {
  id: string;
  title: string;
  companyName?: string | null;
}

interface ReportJobModalProps {
  isOpen: boolean;
  job: ReportJobTarget | null;
  onClose: () => void;
  onSuccess?: (jobId: string) => void;
  onAlreadyReported?: (jobId: string) => void;
}

export const ReportJobModal: React.FC<ReportJobModalProps> = ({
  isOpen,
  job,
  onClose,
  onSuccess,
  onAlreadyReported,
}) => {
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ReportJobFormValues>({
    resolver: zodResolver(reportJobSchema),
    defaultValues: {
      reason: 'SCAM',
      description: '',
    },
  });

  if (!isOpen || !job) {
    return null;
  }

  const handleClose = () => {
    if (isSubmitting) return;
    setSubmitError(null);
    reset();
    onClose();
  };

  const onSubmit = async (values: ReportJobFormValues) => {
    setSubmitError(null);
    try {
      const description = values.description?.trim();
      await reportJob(job.id, {
        reason: values.reason,
        ...(description ? { description } : {}),
      });
      reset();
      onSuccess?.(job.id);
      onClose();
    } catch (err: unknown) {
      if (err instanceof ApiError && err.statusCode === 409) {
        onAlreadyReported?.(job.id);
        setSubmitError(err.message || 'Bạn đã báo cáo tin tuyển dụng này trước đó.');
        return;
      }
      setSubmitError(
        err instanceof Error ? err.message : 'Không thể gửi báo cáo, vui lòng thử lại.',
      );
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={handleClose} title="Báo cáo tin tuyển dụng vi phạm">
      <div
        style={{
          backgroundColor: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: '8px',
          padding: '12px 16px',
          marginBottom: '16px',
        }}
      >
        <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 500 }}>Tin bị báo cáo</div>
        <div style={{ fontSize: '15px', fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
          {job.title}
        </div>
        {job.companyName && (
          <div style={{ fontSize: '13px', color: '#475569', marginTop: '2px' }}>
            {job.companyName}
          </div>
        )}
      </div>

      {submitError && (
        <div
          role="alert"
          style={{
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#b91c1c',
            borderRadius: '8px',
            padding: '10px 14px',
            fontSize: '13px',
            marginBottom: '14px',
          }}
        >
          {submitError}
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} noValidate>
        <div style={{ marginBottom: '14px' }}>
          <label
            htmlFor="report-reason"
            style={{ display: 'block', fontWeight: 600, fontSize: '14px', marginBottom: '6px' }}
          >
            Lý do báo cáo <span style={{ color: '#dc2626' }}>*</span>
          </label>
          <select
            id="report-reason"
            className="rms-input"
            disabled={isSubmitting}
            {...register('reason')}
          >
            {REPORT_REASONS.map((reason) => (
              <option key={reason} value={reason}>
                {REPORT_REASON_LABELS[reason]}
              </option>
            ))}
          </select>
          {errors.reason && (
            <p style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>
              {errors.reason.message}
            </p>
          )}
        </div>

        <div style={{ marginBottom: '18px' }}>
          <label
            htmlFor="report-description"
            style={{ display: 'block', fontWeight: 600, fontSize: '14px', marginBottom: '6px' }}
          >
            Mô tả thêm (tùy chọn)
          </label>
          <textarea
            id="report-description"
            className="rms-input"
            rows={4}
            placeholder="Cung cấp thông tin chi tiết giúp Admin xác minh nhanh hơn (ví dụ: yêu cầu đóng phí, sai mức lương...)"
            disabled={isSubmitting}
            {...register('description')}
          />
          {errors.description && (
            <p style={{ color: '#dc2626', fontSize: '12px', marginTop: '4px' }}>
              {errors.description.message}
            </p>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
          <button
            type="button"
            className="rms-btn rms-btn-outline"
            disabled={isSubmitting}
            onClick={handleClose}
          >
            Hủy
          </button>
          <button
            type="submit"
            className="rms-btn rms-btn-danger"
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Đang gửi báo cáo...' : 'Gửi báo cáo'}
          </button>
        </div>
      </form>
    </Modal>
  );
};
