import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applicationApi, type ApplicationItem } from '../../api/applicationApi';
import { ApplicationHistoryPage } from './ApplicationHistoryPage';

vi.mock('../../api/applicationApi', () => ({
  applicationApi: {
    getMyApplications: vi.fn(),
    getMyApplicationDetail: vi.fn(),
    applyJob: vi.fn(),
    withdrawApplication: vi.fn(),
  },
}));

vi.mock('../../api/cvApi', () => ({
  cvApi: {
    getCvs: vi.fn(),
  },
}));

const mockApplications: ApplicationItem[] = [
  {
    id: 'app-active-1',
    candidateId: 'cand-1',
    jobId: 'job-1',
    cvId: 'cv-1',
    status: 'APPLIED',
    createdAt: '2026-11-20T10:00:00Z',
    updatedAt: '2026-11-20T10:00:00Z',
    job: {
      id: 'job-1',
      title: 'Senior Frontend Developer',
      status: 'APPROVED',
      deadline: '2026-12-31T00:00:00Z',
    },
    cv: {
      id: 'cv-1',
      candidateId: 'cand-1',
      name: 'CV Frontend 2026',
      fileKey: 'uploads/cv1.pdf',
      originalName: 'cv_frontend.pdf',
      mimeType: 'application/pdf',
      fileSize: 102400,
      isDefault: true,
      createdAt: '2026-11-01T00:00:00Z',
      updatedAt: '2026-11-01T00:00:00Z',
    },
    statusHistory: [
      {
        id: 'hist-1',
        fromStatus: null,
        toStatus: 'APPLIED',
        changedById: 'cand-1',
        note: 'Nộp hồ sơ ứng tuyển',
        createdAt: '2026-11-20T10:00:00Z',
      },
    ],
  },
  {
    id: 'app-terminal-2',
    candidateId: 'cand-1',
    jobId: 'job-2',
    cvId: 'cv-1',
    status: 'WITHDRAWN',
    createdAt: '2026-11-15T09:00:00Z',
    updatedAt: '2026-11-16T14:00:00Z',
    job: {
      id: 'job-2',
      title: 'DevOps Engineer',
      status: 'APPROVED',
      deadline: '2026-12-31T00:00:00Z',
    },
    cv: {
      id: 'cv-1',
      candidateId: 'cand-1',
      name: 'CV Frontend 2026',
      fileKey: 'uploads/cv1.pdf',
      originalName: 'cv_frontend.pdf',
      mimeType: 'application/pdf',
      fileSize: 102400,
      isDefault: true,
      createdAt: '2026-11-01T00:00:00Z',
      updatedAt: '2026-11-01T00:00:00Z',
    },
  },
  {
    id: 'app-rejected-3',
    candidateId: 'cand-1',
    jobId: 'job-3',
    cvId: 'cv-1',
    status: 'REJECTED',
    createdAt: '2026-11-10T09:00:00Z',
    updatedAt: '2026-11-12T14:00:00Z',
    job: {
      id: 'job-3',
      title: 'Fullstack Developer',
      status: 'APPROVED',
    },
  },
];

describe('ApplicationHistoryPage (UC10, UC11)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(applicationApi.getMyApplications).mockResolvedValue({
      data: mockApplications,
      meta: {
        page: 1,
        pageSize: 10,
        total: 3,
        totalPages: 1,
      },
    });
  });

  it('hiển thị danh sách đơn ứng tuyển và chỉ hiện nút Rút đơn cho đơn hợp lệ (UC11)', async () => {
    render(<ApplicationHistoryPage />);

    expect(screen.getByText('Đang tải lịch sử ứng tuyển...')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Senior Frontend Developer')).toBeInTheDocument();
      expect(screen.getByText('DevOps Engineer')).toBeInTheDocument();
      expect(screen.getByText('Fullstack Developer')).toBeInTheDocument();
    });

    // Nút "Rút đơn" chỉ hiển thị 1 cái cho đơn APPLIED (không hiển thị cho WITHDRAWN và REJECTED)
    const withdrawButtons = screen.getAllByRole('button', { name: 'Rút đơn' });
    expect(withdrawButtons).toHaveLength(1);

    // Đơn đã WITHDRAWN hiển thị text "Đã rút đơn"
    expect(screen.getAllByText('Đã rút đơn').length).toBeGreaterThanOrEqual(1);
    // Đơn REJECTED hiển thị text "Đã kết thúc"
    expect(screen.getByText('Đã kết thúc')).toBeInTheDocument();
  });

  it('mở modal xác nhận rút đơn, nhập lý do và gửi yêu cầu rút đơn thành công', async () => {
    const user = userEvent.setup();
    const updatedApp: ApplicationItem = {
      ...mockApplications[0],
      status: 'WITHDRAWN',
    };
    vi.mocked(applicationApi.withdrawApplication).mockResolvedValue(updatedApp);

    render(<ApplicationHistoryPage />);

    await waitFor(() => {
      expect(screen.getByText('Senior Frontend Developer')).toBeInTheDocument();
    });

    // Bấm nút "Rút đơn"
    const withdrawBtn = screen.getByRole('button', { name: 'Rút đơn' });
    await user.click(withdrawBtn);

    // Kiểm tra modal xác nhận hiển thị
    expect(screen.getByText('Xác nhận rút đơn ứng tuyển (UC11)')).toBeInTheDocument();
    expect(
      screen.getByText(/Bạn có chắc chắn muốn rút đơn ứng tuyển cho vị trí/i),
    ).toBeInTheDocument();

    // Nhập lý do rút đơn
    const textarea = screen.getByPlaceholderText(/Ví dụ: Đã nhận được cơ hội việc làm khác/i);
    await user.type(textarea, 'Tìm được việc khác phù hợp');

    // Bấm xác nhận rút đơn
    const confirmBtn = screen.getByRole('button', { name: 'Xác nhận rút đơn' });
    await user.click(confirmBtn);

    // Kiểm tra API withdrawApplication được gọi với đúng tham số
    await waitFor(() => {
      expect(applicationApi.withdrawApplication).toHaveBeenCalledWith(
        'app-active-1',
        'Tìm được việc khác phù hợp',
      );
    });

    // Kiểm tra thông báo thành công hiển thị
    await waitFor(() => {
      expect(screen.getByText(/Rút đơn ứng tuyển cho vị trí .* thành công/i)).toBeInTheDocument();
    });

    // Danh sách được load lại
    expect(applicationApi.getMyApplications).toHaveBeenCalledTimes(2);
  });

  it('hiển thị thông báo lỗi khi API rút đơn thất bại', async () => {
    const user = userEvent.setup();
    vi.mocked(applicationApi.withdrawApplication).mockRejectedValue(
      new Error('Đơn ứng tuyển này đã được rút trước đó'),
    );

    render(<ApplicationHistoryPage />);

    await waitFor(() => {
      expect(screen.getByText('Senior Frontend Developer')).toBeInTheDocument();
    });

    // Bấm nút "Rút đơn"
    const withdrawBtn = screen.getByRole('button', { name: 'Rút đơn' });
    await user.click(withdrawBtn);

    // Bấm xác nhận rút đơn
    const confirmBtn = screen.getByRole('button', { name: 'Xác nhận rút đơn' });
    await user.click(confirmBtn);

    // Kiểm tra thông báo lỗi
    await waitFor(() => {
      expect(
        screen.getByText(/Không thể rút đơn ứng tuyển: Đơn ứng tuyển này đã được rút trước đó/i),
      ).toBeInTheDocument();
    });
  });
});
