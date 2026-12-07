import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cvApi, type CvItem } from '../../api/cvApi';
import { CvsPage } from './CvsPage';

vi.mock('../../api/cvApi', () => ({
  cvApi: {
    getCvs: vi.fn(),
    uploadCv: vi.fn(),
    setDefault: vi.fn(),
    deleteCv: vi.fn(),
    downloadCv: vi.fn(),
  },
}));

const mockCvs: CvItem[] = [
  {
    id: 'cv-1',
    candidateId: 'cand-1',
    name: 'Hồ sơ Backend 2026',
    fileKey: 'cvs/uuid-1.pdf',
    originalName: 'Nguyễn Văn A - Hồ sơ.pdf',
    mimeType: 'application/pdf',
    fileSize: 204800,
    isDefault: true,
    createdAt: '2026-11-20T08:00:00Z',
    updatedAt: '2026-11-20T08:00:00Z',
  },
];

describe('CvsPage (UC08)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(cvApi.getCvs).mockResolvedValue(mockCvs);
  });

  it('tải xuống CV thông qua hàm cvApi.downloadCv có xác thực token thay vì link tĩnh', async () => {
    const user = userEvent.setup();
    vi.mocked(cvApi.downloadCv).mockResolvedValue(undefined);

    render(<CvsPage />);

    await waitFor(() => {
      expect(screen.getByText('Hồ sơ Backend 2026')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Tải về' }));

    await waitFor(() => {
      expect(cvApi.downloadCv).toHaveBeenCalledWith('cv-1', 'Nguyễn Văn A - Hồ sơ.pdf');
    });
  });

  it('từ chối file .doc và chấp nhận file .pdf/.docx có tên tiếng Việt', async () => {
    const { container } = render(<CvsPage />);

    await waitFor(() => {
      expect(screen.getByText('Hồ sơ Backend 2026')).toBeInTheDocument();
    });

    const fileInput = container.querySelector('#cv-file-input') as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    // Thử chọn file .doc không còn được hỗ trợ
    const invalidDoc = new File(['dummy'], 'Ho_so_cu.doc', { type: 'application/msword' });
    fireEvent.change(fileInput, { target: { files: [invalidDoc] } });

    expect(screen.getByText('Chỉ chấp nhận file định dạng PDF hoặc DOCX')).toBeInTheDocument();

    // Chọn file .pdf tiếng Việt hợp lệ
    const validPdf = new File(['%PDF-1.4'], 'Trần Thị B - Hồ sơ 2026.pdf', {
      type: 'application/pdf',
    });
    fireEvent.change(fileInput, { target: { files: [validPdf] } });

    expect(screen.getByDisplayValue('Trần Thị B - Hồ sơ 2026')).toBeInTheDocument();
  });
});
