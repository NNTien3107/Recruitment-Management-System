import axios from 'axios';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useInRouterContext } from 'react-router-dom';
import { applicationApi, type ApplicationItem } from '../../api/applicationApi';
import { cvApi, type CvItem } from '../../api/cvApi';
import { getErrorMessage } from '../../lib/errors';
import { Modal } from './Modal';

export interface ApplyJobTarget {
  id: string;
  title: string;
  companyName?: string | null;
}

interface ApplyJobModalProps {
  isOpen: boolean;
  job: ApplyJobTarget | null;
  onClose: () => void;
  onSuccess?: (application: ApplicationItem, jobId: string) => void;
}

function resolveErrorText(err: unknown): string {
  if (axios.isAxiosError(err)) {
    return getErrorMessage(err);
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'Không thể nộp hồ sơ ứng tuyển, vui lòng thử lại.';
}

interface ApplyJobModalBodyProps {
  job: ApplyJobTarget;
  onClose: () => void;
  onSuccess?: (application: ApplicationItem, jobId: string) => void;
}

const ApplyJobModalBody: React.FC<ApplyJobModalBodyProps> = ({ job, onClose, onSuccess }) => {
  const inRouter = useInRouterContext();
  const [cvList, setCvList] = useState<CvItem[]>([]);
  const [loadingCvs, setLoadingCvs] = useState(true);
  const [cvLoadError, setCvLoadError] = useState<string | null>(null);
  const [selectedCvId, setSelectedCvId] = useState('');
  const [coverLetter, setCoverLetter] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submittingRef = useRef(false);

  const loadCandidateCvs = useCallback(async () => {
    setLoadingCvs(true);
    setCvLoadError(null);
    try {
      const cvs = await cvApi.getCvs();
      setCvList(cvs);
      const preferredCv = cvs.find((cv) => cv.isDefault) ?? cvs[0];
      setSelectedCvId(preferredCv ? preferredCv.id : '');
    } catch (err: unknown) {
      setCvLoadError(resolveErrorText(err));
      setCvList([]);
      setSelectedCvId('');
    } finally {
      setLoadingCvs(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadCandidateCvs);
  }, [loadCandidateCvs]);

  const handleClose = () => {
    if (submittingRef.current) return;
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;

    if (!selectedCvId) {
      setSubmitError('Vui lòng chọn một CV để nộp hồ sơ ứng tuyển.');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const trimmedCoverLetter = coverLetter.trim();
      const created = await applicationApi.applyJob({
        jobId: job.id,
        cvId: selectedCvId,
        ...(trimmedCoverLetter ? { coverLetter: trimmedCoverLetter } : {}),
      });
      onSuccess?.(created, job.id);
      onClose();
    } catch (err: unknown) {
      setSubmitError(resolveErrorText(err));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Modal isOpen={true} onClose={handleClose} title="Nộp hồ sơ ứng tuyển">
      <div
        style={{
          backgroundColor: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: '8px',
          padding: '12px 16px',
          marginBottom: '16px',
        }}
      >
        <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 500 }}>
          Vị trí ứng tuyển
        </div>
        <div style={{ fontSize: '16px', fontWeight: 700, color: '#0f172a', marginTop: '2px' }}>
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
            padding: '10px 14px',
            borderRadius: '8px',
            marginBottom: '16px',
            fontSize: '13px',
            backgroundColor: '#fef2f2',
            color: '#991b1b',
            border: '1px solid #fecaca',
          }}
        >
          {submitError}
        </div>
      )}

      {loadingCvs ? (
        <div role="status" style={{ padding: '24px 0', textAlign: 'center', color: '#6b7280' }}>
          Đang tải danh sách CV của bạn...
        </div>
      ) : cvLoadError ? (
        <div style={{ padding: '12px 0' }}>
          <div
            role="alert"
            style={{
              padding: '10px 14px',
              borderRadius: '8px',
              marginBottom: '12px',
              fontSize: '13px',
              backgroundColor: '#fef2f2',
              color: '#991b1b',
              border: '1px solid #fecaca',
            }}
          >
            Không thể tải danh sách CV: {cvLoadError}
          </div>
          <button
            type="button"
            onClick={() => void loadCandidateCvs()}
            style={{
              padding: '8px 16px',
              borderRadius: '6px',
              border: '1px solid #d1d5db',
              backgroundColor: '#ffffff',
              color: '#374151',
              cursor: 'pointer',
              fontSize: '13px',
              fontWeight: 500,
            }}
          >
            Thử lại
          </button>
        </div>
      ) : cvList.length === 0 ? (
        <div>
          <div
            style={{
              padding: '14px 16px',
              borderRadius: '8px',
              backgroundColor: '#fffbeb',
              border: '1px solid #fde68a',
              color: '#92400e',
              fontSize: '14px',
              marginBottom: '16px',
            }}
          >
            Bạn chưa có CV nào trong hệ thống. Vui lòng tải lên ít nhất một CV (PDF hoặc DOCX)
            trước khi ứng tuyển.
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button
              type="button"
              onClick={handleClose}
              style={{
                padding: '10px 18px',
                borderRadius: '8px',
                border: '1px solid #d1d5db',
                backgroundColor: '#fff',
                color: '#374151',
                cursor: 'pointer',
              }}
            >
              Đóng
            </button>
            {inRouter ? (
              <Link
                to="/candidate/cvs"
                onClick={handleClose}
                style={{
                  padding: '10px 18px',
                  borderRadius: '8px',
                  backgroundColor: '#2563eb',
                  color: '#fff',
                  fontWeight: 600,
                  textDecoration: 'none',
                  fontSize: '14px',
                }}
              >
                Đi tới Quản lý CV
              </Link>
            ) : (
              <a
                href="/candidate/cvs"
                style={{
                  padding: '10px 18px',
                  borderRadius: '8px',
                  backgroundColor: '#2563eb',
                  color: '#fff',
                  fontWeight: 600,
                  textDecoration: 'none',
                  fontSize: '14px',
                }}
              >
                Đi tới Quản lý CV
              </a>
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)}>
          <div style={{ marginBottom: '16px' }}>
            <label
              htmlFor="apply-cv-select"
              style={{
                display: 'block',
                fontSize: '14px',
                fontWeight: 500,
                color: '#374151',
                marginBottom: '6px',
              }}
            >
              Chọn CV ứng tuyển *
            </label>
            <select
              id="apply-cv-select"
              required
              disabled={submitting}
              value={selectedCvId}
              onChange={(e) => setSelectedCvId(e.target.value)}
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
              {cvList.map((cv) => (
                <option key={cv.id} value={cv.id}>
                  {cv.name} {cv.isDefault ? '(Mặc định)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div style={{ marginBottom: '20px' }}>
            <label
              htmlFor="apply-cover-letter"
              style={{
                display: 'block',
                fontSize: '14px',
                fontWeight: 500,
                color: '#374151',
                marginBottom: '6px',
              }}
            >
              Thư giới thiệu (Cover Letter - tùy chọn)
            </label>
            <textarea
              id="apply-cover-letter"
              rows={4}
              maxLength={2000}
              disabled={submitting}
              placeholder="Nêu bật kinh nghiệm và lý do bạn phù hợp với vị trí này..."
              value={coverLetter}
              onChange={(e) => setCoverLetter(e.target.value)}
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
              disabled={submitting}
              onClick={handleClose}
              style={{
                padding: '10px 18px',
                borderRadius: '8px',
                border: '1px solid #d1d5db',
                backgroundColor: '#fff',
                color: '#374151',
                cursor: submitting ? 'not-allowed' : 'pointer',
              }}
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedCvId}
              style={{
                padding: '10px 22px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#2563eb',
                color: '#fff',
                fontWeight: 600,
                cursor: submitting || !selectedCvId ? 'not-allowed' : 'pointer',
                opacity: submitting || !selectedCvId ? 0.7 : 1,
              }}
            >
              {submitting ? 'Đang gửi hồ sơ...' : 'Nộp hồ sơ'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
};

export const ApplyJobModal: React.FC<ApplyJobModalProps> = ({
  isOpen,
  job,
  onClose,
  onSuccess,
}) => {
  if (!isOpen || !job) {
    return null;
  }
  return <ApplyJobModalBody key={job.id} job={job} onClose={onClose} onSuccess={onSuccess} />;
};
