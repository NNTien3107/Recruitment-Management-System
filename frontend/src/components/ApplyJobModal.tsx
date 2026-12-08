import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { applicationApi } from '../api/applicationApi';
import { cvApi, type CvItem } from '../api/cvApi';
import { getErrorMessage } from '../lib/errors';
import { CheckCircleIcon, FileTextIcon, XIcon } from './ui/Icons';

interface ApplyJobModalProps {
  jobId: string;
  jobTitle: string;
  companyName?: string;
  onClose: () => void;
  onApplied?: () => void;
}

export function ApplyJobModal({
  jobId,
  jobTitle,
  companyName,
  onClose,
  onApplied,
}: ApplyJobModalProps) {
  const [cvs, setCvs] = useState<CvItem[]>([]);
  const [loadingCvs, setLoadingCvs] = useState(true);
  const [selectedCvId, setSelectedCvId] = useState('');
  const [coverLetter, setCoverLetter] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const loadCvs = async () => {
      setLoadingCvs(true);
      setError(null);
      try {
        const list = await cvApi.getCvs();
        if (!cancelled) {
          setCvs(list);
          const defaultCv = list.find((c) => c.isDefault) ?? list[0];
          if (defaultCv) {
            setSelectedCvId(defaultCv.id);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setError(getErrorMessage(err));
        }
      } finally {
        if (!cancelled) {
          setLoadingCvs(false);
        }
      }
    };

    void loadCvs();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedCvId) {
      setError('Vui lòng chọn một CV để ứng tuyển');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await applicationApi.applyJob({
        jobId,
        cvId: selectedCvId,
        coverLetter: coverLetter.trim() || undefined,
      });
      setSuccess(true);
      onApplied?.();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="apply-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="min-w-0">
            <h2 id="apply-modal-title" className="text-lg font-bold text-slate-950">
              Ứng tuyển vị trí
            </h2>
            <p className="mt-0.5 truncate text-sm font-medium text-slate-700">{jobTitle}</p>
            {companyName && <p className="text-xs text-slate-500">{companyName}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hộp thoại"
            className="cursor-pointer rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <XIcon size={18} />
          </button>
        </div>

        {success ? (
          <div className="py-6 text-center">
            <div className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <CheckCircleIcon size={24} />
            </div>
            <h3 className="text-base font-bold text-slate-950">Nộp hồ sơ thành công!</h3>
            <p className="mt-1 text-sm text-slate-600">
              Hồ sơ của bạn đã được gửi tới nhà tuyển dụng. Bạn có thể theo dõi trạng thái trong mục
              Lịch sử ứng tuyển.
            </p>
            <div className="mt-6 flex items-center justify-center gap-2.5">
              <Link
                to="/candidate/applications"
                onClick={onClose}
                className="inline-flex items-center rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white no-underline hover:bg-slate-800 hover:no-underline"
              >
                Xem lịch sử ứng tuyển
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Đóng
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
              >
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="apply-cv-select"
                className="block text-xs font-semibold text-slate-700"
              >
                Chọn CV ứng tuyển <span className="text-red-600">*</span>
              </label>

              {loadingCvs ? (
                <p className="mt-2 text-xs text-slate-500">Đang tải danh sách CV của bạn...</p>
              ) : cvs.length === 0 ? (
                <div className="mt-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4 text-center">
                  <div className="mx-auto mb-2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-400">
                    <FileTextIcon size={18} />
                  </div>
                  <p className="text-xs font-medium text-slate-700">
                    Bạn chưa tải lên CV nào trong hồ sơ.
                  </p>
                  <Link
                    to="/candidate/cvs"
                    onClick={onClose}
                    className="mt-2 inline-flex items-center rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white no-underline hover:bg-slate-800 hover:no-underline"
                  >
                    Đi tới trang Quản lý CV
                  </Link>
                </div>
              ) : (
                <select
                  id="apply-cv-select"
                  required
                  value={selectedCvId}
                  onChange={(e) => setSelectedCvId(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                >
                  {cvs.map((cv) => (
                    <option key={cv.id} value={cv.id}>
                      {cv.name} ({cv.originalName}){cv.isDefault ? ' — Mặc định' : ''}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label
                htmlFor="apply-cover-letter"
                className="block text-xs font-semibold text-slate-700"
              >
                Thư giới thiệu (không bắt buộc)
              </label>
              <textarea
                id="apply-cover-letter"
                rows={4}
                maxLength={2000}
                value={coverLetter}
                onChange={(e) => setCoverLetter(e.target.value)}
                placeholder="Giới thiệu ngắn gọn về kinh nghiệm và lý do bạn phù hợp với vị trí này..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="cursor-pointer rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submitting || loadingCvs || cvs.length === 0}
                className="cursor-pointer rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? 'Đang gửi hồ sơ...' : 'Nộp hồ sơ ứng tuyển'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
