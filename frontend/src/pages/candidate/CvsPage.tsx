import axios from 'axios';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { cvApi } from '../../api/cvApi';
import type { CvItem } from '../../api/cvApi';
import { Modal } from '../../components/common/Modal';
import { getErrorMessage } from '../../lib/errors';

function resolveErrorText(err: unknown): string {
  if (axios.isAxiosError(err)) {
    return getErrorMessage(err);
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'Đã có lỗi xảy ra, vui lòng thử lại';
}

export const CvsPage: React.FC = () => {
  const [cvs, setCvs] = useState<CvItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [confirmDeleteCv, setConfirmDeleteCv] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Upload Form states
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [cvName, setCvName] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadCvs = useCallback(async () => {
    try {
      setLoading(true);
      const data = await cvApi.getCvs();
      setCvs(data);
    } catch (err: unknown) {
      setMessage({ type: 'error', text: `Lỗi tải danh sách CV: ${resolveErrorText(err)}` });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadCvs);
  }, [loadCvs]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];

      // Kiểm tra dung lượng client <= 5MB
      if (file.size > 5 * 1024 * 1024) {
        setMessage({ type: 'error', text: 'Kích thước file không được vượt quá 5MB' });
        setSelectedFile(null);
        e.target.value = '';
        return;
      }

      // Kiểm tra định dạng đuôi file (chỉ nhận PDF hoặc DOCX theo UC08 / FR-09)
      const hasExtension = file.name.includes('.');
      const ext = hasExtension ? file.name.split('.').pop()?.toLowerCase() : '';
      if (ext !== 'pdf' && ext !== 'docx') {
        setMessage({
          type: 'error',
          text: 'Chỉ chấp nhận file định dạng PDF hoặc DOCX',
        });
        setSelectedFile(null);
        e.target.value = '';
        return;
      }

      setMessage(null);
      setSelectedFile(file);
      if (!cvName.trim()) {
        // Tự động gợi ý tên từ tên file tiếng Việt (chuẩn hóa NFC)
        setCvName(file.name.normalize('NFC').replace(/\.[^/.]+$/, ''));
      }
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setMessage({ type: 'error', text: 'Vui lòng chọn file CV trước khi tải lên' });
      return;
    }

    try {
      setUploading(true);
      setMessage(null);
      await cvApi.uploadCv(selectedFile, cvName.trim() || undefined, isDefault);
      setMessage({ type: 'success', text: 'Tải lên CV thành công!' });
      setSelectedFile(null);
      setCvName('');
      setIsDefault(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      await loadCvs();
    } catch (err: unknown) {
      setMessage({ type: 'error', text: `Lỗi khi upload CV: ${resolveErrorText(err)}` });
    } finally {
      setUploading(false);
    }
  };

  const handleSetDefault = async (id: string) => {
    try {
      setMessage(null);
      await cvApi.setDefault(id);
      await loadCvs();
    } catch (err: unknown) {
      setMessage({ type: 'error', text: `Không thể đặt làm mặc định: ${resolveErrorText(err)}` });
    }
  };

  const handleDownload = async (cv: CvItem) => {
    try {
      setDownloadingId(cv.id);
      setMessage(null);
      await cvApi.downloadCv(cv.id, cv.originalName);
    } catch (err: unknown) {
      setMessage({ type: 'error', text: `Không thể tải xuống CV: ${resolveErrorText(err)}` });
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDelete = (id: string, name: string) => {
    setConfirmDeleteCv({ id, name });
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteCv) return;
    try {
      setDeleting(true);
      setMessage(null);
      await cvApi.deleteCv(confirmDeleteCv.id);
      setMessage({ type: 'success', text: 'Đã xóa CV thành công' });
      setConfirmDeleteCv(null);
      await loadCvs();
    } catch (err: unknown) {
      setMessage({ type: 'error', text: `Không thể xóa CV: ${resolveErrorText(err)}` });
    } finally {
      setDeleting(false);
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div style={{ maxWidth: '950px', margin: '32px auto', padding: '0 20px' }}>
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ fontSize: '26px', fontWeight: '700', color: '#111827', margin: '0 0 6px 0' }}>
          Upload và quản lý CV
        </h1>
        <p style={{ color: '#6b7280', fontSize: '14px', margin: 0 }}>
          Hỗ trợ định dạng PDF, DOCX (tối đa 5MB). File được lưu trữ bảo mật và mã hóa tên ngẫu
          nhiên.
        </p>
      </div>

      {message && (
        <div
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

      {/* Form Upload */}
      <div
        style={{
          backgroundColor: '#ffffff',
          padding: '24px',
          borderRadius: '12px',
          border: '1px solid #e5e7eb',
          marginBottom: '32px',
          boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
        }}
      >
        <h2 style={{ fontSize: '18px', fontWeight: '600', color: '#111827', marginTop: 0 }}>
          Tải lên CV mới
        </h2>

        <form onSubmit={handleUpload}>
          <div
            style={{
              border: '2px dashed #cbd5e1',
              borderRadius: '10px',
              padding: '24px',
              textAlign: 'center',
              backgroundColor: '#f8fafc',
              cursor: 'pointer',
              marginBottom: '16px',
            }}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              id="cv-file-input"
              type="file"
              accept=".pdf,.docx"
              onChange={handleFileChange}
              style={{ display: 'none' }}
            />
            <div style={{ fontSize: '32px', marginBottom: '8px' }}>📄</div>
            <div style={{ fontSize: '15px', fontWeight: '500', color: '#334155' }}>
              {selectedFile ? (
                <span style={{ color: '#2563eb' }}>{selectedFile.name}</span>
              ) : (
                'Nhấn vào đây để chọn file CV từ máy tính'
              )}
            </div>
            <div style={{ fontSize: '13px', color: '#64748b', marginTop: '4px' }}>
              Chỉ chấp nhận file PDF hoặc DOCX (tối đa 5MB)
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr auto',
              gap: '16px',
              alignItems: 'center',
            }}
          >
            <input
              type="text"
              placeholder="Tên gợi nhớ cho CV (VD: CV Tiếng Anh 2026)"
              value={cvName}
              onChange={(e) => setCvName(e.target.value)}
              style={{
                padding: '10px 14px',
                borderRadius: '8px',
                border: '1px solid #d1d5db',
                fontSize: '14px',
                outline: 'none',
              }}
            />

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '14px',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
              />
              Đặt làm CV mặc định
            </label>
          </div>

          <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="submit"
              disabled={!selectedFile || uploading}
              style={{
                backgroundColor: '#2563eb',
                color: '#ffffff',
                border: 'none',
                padding: '10px 24px',
                borderRadius: '8px',
                fontSize: '14px',
                fontWeight: '600',
                cursor: !selectedFile || uploading ? 'not-allowed' : 'pointer',
                opacity: !selectedFile || uploading ? 0.6 : 1,
              }}
            >
              {uploading ? 'Đang tải lên...' : 'Tải lên CV'}
            </button>
          </div>
        </form>
      </div>

      {/* Danh sách CV */}
      <div>
        <h2 style={{ fontSize: '20px', fontWeight: '600', color: '#111827', marginBottom: '16px' }}>
          Danh sách CV đã lưu ({cvs.length})
        </h2>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '40px', color: '#6b7280' }}>
            Đang tải danh sách CV...
          </div>
        ) : cvs.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '48px',
              backgroundColor: '#f9fafb',
              borderRadius: '12px',
              border: '1px solid #e5e7eb',
              color: '#6b7280',
            }}
          >
            Bạn chưa có CV nào trong hệ thống. Hãy tải lên CV đầu tiên để bắt đầu ứng tuyển!
          </div>
        ) : (
          <div style={{ display: 'grid', gap: '16px' }}>
            {cvs.map((cv) => (
              <div
                key={cv.id}
                style={{
                  backgroundColor: '#ffffff',
                  padding: '18px 24px',
                  borderRadius: '12px',
                  border: `1px solid ${cv.isDefault ? '#93c5fd' : '#e5e7eb'}`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  boxShadow: cv.isDefault
                    ? '0 2px 6px rgba(59,130,246,0.1)'
                    : '0 1px 3px rgba(0,0,0,0.05)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                  <div
                    style={{
                      width: '44px',
                      height: '44px',
                      borderRadius: '8px',
                      backgroundColor: cv.mimeType?.includes('pdf') ? '#fee2e2' : '#dbeafe',
                      color: cv.mimeType?.includes('pdf') ? '#dc2626' : '#2563eb',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '14px',
                      fontWeight: 'bold',
                    }}
                  >
                    {cv.mimeType?.includes('pdf') ? 'PDF' : 'DOCX'}
                  </div>

                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{ fontSize: '16px', fontWeight: '600', color: '#111827' }}>
                        {cv.name}
                      </span>
                      {cv.isDefault && (
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: '600',
                            backgroundColor: '#dbeafe',
                            color: '#1d4ed8',
                            padding: '2px 8px',
                            borderRadius: '12px',
                          }}
                        >
                          CV Mặc định
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '13px', color: '#6b7280', marginTop: '4px' }}>
                      {cv.originalName} • {formatFileSize(cv.fileSize)} • Ngày tải:{' '}
                      {new Date(cv.createdAt).toLocaleDateString('vi-VN')}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  {!cv.isDefault && (
                    <button
                      type="button"
                      onClick={() => void handleSetDefault(cv.id)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '6px',
                        border: '1px solid #d1d5db',
                        backgroundColor: '#ffffff',
                        fontSize: '13px',
                        color: '#374151',
                        cursor: 'pointer',
                      }}
                    >
                      Đặt làm mặc định
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={downloadingId === cv.id}
                    onClick={() => void handleDownload(cv)}
                    style={{
                      padding: '6px 14px',
                      borderRadius: '6px',
                      backgroundColor: '#eff6ff',
                      color: '#2563eb',
                      border: '1px solid #bfdbfe',
                      fontSize: '13px',
                      fontWeight: '500',
                      cursor: downloadingId === cv.id ? 'not-allowed' : 'pointer',
                      opacity: downloadingId === cv.id ? 0.7 : 1,
                    }}
                  >
                    {downloadingId === cv.id ? 'Đang tải...' : 'Tải về'}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDelete(cv.id, cv.name)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '6px',
                      border: '1px solid #fee2e2',
                      backgroundColor: '#fef2f2',
                      fontSize: '13px',
                      color: '#dc2626',
                      cursor: 'pointer',
                    }}
                  >
                    Xóa
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {confirmDeleteCv && (
        <Modal
          isOpen
          title="Xác nhận xóa CV"
          onClose={() => {
            if (!deleting) setConfirmDeleteCv(null);
          }}
        >
          <p style={{ marginTop: 0, color: '#374151', fontSize: '14px' }}>
            Bạn có chắc chắn muốn xóa CV <strong>&ldquo;{confirmDeleteCv.name}&rdquo;</strong>?
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: 20 }}>
            <button
              type="button"
              disabled={deleting}
              onClick={() => setConfirmDeleteCv(null)}
              style={{
                padding: '8px 14px',
                borderRadius: '6px',
                border: '1px solid #d1d5db',
                backgroundColor: '#fff',
                cursor: 'pointer',
              }}
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleConfirmDelete()}
              style={{
                padding: '8px 14px',
                borderRadius: '6px',
                border: 'none',
                backgroundColor: '#dc2626',
                color: '#fff',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {deleting ? 'Đang xóa...' : 'Xác nhận xóa'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
};
