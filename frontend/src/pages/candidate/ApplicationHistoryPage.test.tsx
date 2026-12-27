import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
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
    render(
      <MemoryRouter>
        <ApplicationHistoryPage />
      </MemoryRouter>,
    );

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

    render(
      <MemoryRouter>
        <ApplicationHistoryPage />
      </MemoryRouter>,
    );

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

    render(
      <MemoryRouter>
        <ApplicationHistoryPage />
      </MemoryRouter>,
    );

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

  it('hỗ trợ phân trang danh sách lịch sử ứng tuyển và đặt lại về trang 1 khi đổi bộ lọc (M7)', async () => {
    const user = userEvent.setup();
    vi.mocked(applicationApi.getMyApplications)
      .mockResolvedValueOnce({
        data: [mockApplications[0]],
        meta: { page: 1, pageSize: 10, total: 25, totalPages: 3 },
      })
      .mockResolvedValueOnce({
        data: [mockApplications[1]],
        meta: { page: 2, pageSize: 10, total: 25, totalPages: 3 },
      })
      .mockResolvedValueOnce({
        data: [mockApplications[0]],
        meta: { page: 1, pageSize: 10, total: 5, totalPages: 1 },
      });

    render(
      <MemoryRouter>
        <ApplicationHistoryPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Senior Frontend Developer')).toBeInTheDocument();
    });

    expect(applicationApi.getMyApplications).toHaveBeenNthCalledWith(1, {
      page: 1,
      pageSize: 10,
      status: undefined,
      keyword: undefined,
    });

    // Chuyển sang trang 2 qua component Pagination
    await user.click(screen.getByRole('button', { name: '2' }));

    await waitFor(() => {
      expect(applicationApi.getMyApplications).toHaveBeenNthCalledWith(2, {
        page: 2,
        pageSize: 10,
        status: undefined,
        keyword: undefined,
      });
      expect(screen.getByText('DevOps Engineer')).toBeInTheDocument();
    });

    // Đổi bộ lọc trạng thái -> tự động quay về trang 1
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Lọc theo trạng thái ứng tuyển' }),
      'APPLIED',
    );

    await waitFor(() => {
      expect(applicationApi.getMyApplications).toHaveBeenNthCalledWith(3, {
        page: 1,
        pageSize: 10,
        status: 'APPLIED',
        keyword: undefined,
      });
    });
  });

  it('debounce tìm kiếm từ khóa để không gọi API trên từng phím gõ (L9)', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ApplicationHistoryPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(applicationApi.getMyApplications).toHaveBeenCalledTimes(1);
    });

    const searchInput = screen.getByPlaceholderText('Tìm theo tiêu đề việc làm...');
    await user.type(searchInput, 'Backend');

    // Ngay sau khi gõ nhiều ký tự, chưa gọi thêm API trước khi hết thời gian debounce
    expect(applicationApi.getMyApplications).toHaveBeenCalledTimes(1);

    // Sau khoảng debounce (~400ms), chỉ gọi thêm đúng 1 lần với từ khóa hoàn chỉnh
    await waitFor(
      () => {
        expect(applicationApi.getMyApplications).toHaveBeenCalledTimes(2);
        expect(applicationApi.getMyApplications).toHaveBeenLastCalledWith({
          page: 1,
          pageSize: 10,
          status: undefined,
          keyword: 'Backend',
        });
      },
      { timeout: 1500 },
    );
  });
});
