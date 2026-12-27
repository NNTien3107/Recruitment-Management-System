import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applicationApi } from '../api/applicationApi';
import { cvApi, type CvItem } from '../api/cvApi';
import { fetchJobById, fetchPublicJobs } from '../api/jobs.api';
import { AuthContext, type AuthContextValue } from '../features/auth/auth-context';
import type { JobItem } from '../types/models';
import { JobDetailPage } from './JobDetailPage';
import { JobsSearchPage } from './JobsSearchPage';

vi.mock('../api/jobs.api', () => ({
  fetchJobById: vi.fn(),
  fetchPublicJobs: vi.fn(),
}));

vi.mock('../api/cvApi', () => ({
  cvApi: {
    getCvs: vi.fn(),
  },
}));

vi.mock('../api/applicationApi', () => ({
  applicationApi: {
    applyJob: vi.fn(),
  },
}));

const JOB_ID = '99999999-9999-4999-8999-999999999999';

const sampleJob: JobItem = {
  id: JOB_ID,
  companyId: 'comp-1',
  title: 'Senior Fullstack Developer',
  description: 'Xây dựng nền tảng tuyển dụng quy mô lớn',
  requirements: '3+ năm kinh nghiệm TypeScript',
  benefits: 'Bảo hiểm cao cấp',
  location: 'Hà Nội',
  skills: ['TypeScript', 'NestJS', 'React'],
  salaryMin: 25_000_000,
  salaryMax: 45_000_000,
  jobType: 'FULL_TIME',
  level: 'SENIOR',
  status: 'APPROVED',
  deadline: '2026-12-31T00:00:00.000Z',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  company: {
    id: 'comp-1',
    name: 'RMS Tech Vietnam',
    address: 'Hà Nội',
  },
};

const candidateCvs: CvItem[] = [
  {
    id: 'cv-secondary',
    candidateId: 'cand-1',
    name: 'CV Frontend',
    originalName: 'cv-fe.pdf',
    mimeType: 'application/pdf',
    fileSize: 120_000,
    isDefault: false,
    createdAt: '2026-11-10T00:00:00Z',
    updatedAt: '2026-11-10T00:00:00Z',
  },
  {
    id: 'cv-default',
    candidateId: 'cand-1',
    name: 'CV Fullstack Mặc Định',
    originalName: 'cv-fullstack.pdf',
    mimeType: 'application/pdf',
    fileSize: 140_000,
    isDefault: true,
    createdAt: '2026-11-15T00:00:00Z',
    updatedAt: '2026-11-15T00:00:00Z',
  },
];

function createAuthValue(role?: 'CANDIDATE' | 'RECRUITER'): AuthContextValue {
  if (!role) {
    return {
      status: 'unauthenticated',
      user: null,
      login: vi.fn(),
      logout: vi.fn(),
    };
  }
  return {
    status: 'authenticated',
    user: {
      id: 'user-1',
      email: 'candidate@rms.local',
      fullName: 'Nguyễn Hoàng Oanh',
      role,
    },
    login: vi.fn(),
    logout: vi.fn(),
  };
}

describe('Luồng ứng tuyển từ JobDetailPage và JobsSearchPage (UC09 - H2)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(fetchJobById).mockResolvedValue(sampleJob);
    vi.mocked(fetchPublicJobs).mockResolvedValue({
      success: true,
      data: [sampleJob],
      meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
    });
    vi.mocked(cvApi.getCvs).mockResolvedValue(candidateCvs);
    vi.mocked(applicationApi.applyJob).mockResolvedValue({
      id: 'app-created-1',
      candidateId: 'user-1',
      jobId: JOB_ID,
      cvId: 'cv-default',
      coverLetter: 'Tôi rất phù hợp với vị trí này',
      status: 'APPLIED',
      createdAt: '2026-12-08T10:00:00Z',
      updatedAt: '2026-12-08T10:00:00Z',
    });
  });

  it('chuyển hướng khách chưa đăng nhập sang /login khi bấm "Ứng tuyển ngay" ở JobDetailPage', async () => {
    const user = userEvent.setup();

    render(
      <AuthContext.Provider value={createAuthValue()}>
        <MemoryRouter initialEntries={[`/jobs/${JOB_ID}`]}>
          <Routes>
            <Route path="/jobs/:id" element={<JobDetailPage />} />
            <Route path="/login" element={<div>Trang đăng nhập</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    const applyBtn = await screen.findByRole('button', { name: 'Ứng tuyển ngay' });
    await user.click(applyBtn);

    expect(await screen.findByText('Trang đăng nhập')).toBeInTheDocument();
    expect(applicationApi.applyJob).not.toHaveBeenCalled();
  });

  it('mở modal chọn CV tự động nhận jobId ở JobDetailPage, nộp đơn thành công và chặn nộp trùng', async () => {
    const user = userEvent.setup();

    render(
      <AuthContext.Provider value={createAuthValue('CANDIDATE')}>
        <MemoryRouter initialEntries={[`/jobs/${JOB_ID}`]}>
          <Routes>
            <Route path="/jobs/:id" element={<JobDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    const applyBtn = await screen.findByRole('button', { name: 'Ứng tuyển ngay' });
    await user.click(applyBtn);

    expect(await screen.findByText('Nộp hồ sơ ứng tuyển')).toBeInTheDocument();
    // Không có ô bắt ứng viên tự nhập Job UUID
    expect(screen.queryByPlaceholderText(/123e4567/i)).not.toBeInTheDocument();

    // CV mặc định được chọn sẵn
    const cvSelect = await screen.findByLabelText(/Chọn CV ứng tuyển/i);
    expect(cvSelect).toHaveValue('cv-default');

    await user.type(
      screen.getByLabelText(/Thư giới thiệu/i),
      '  Tôi rất phù hợp với vị trí này  ',
    );
    await user.click(screen.getByRole('button', { name: 'Nộp hồ sơ' }));

    await waitFor(() => {
      expect(applicationApi.applyJob).toHaveBeenCalledTimes(1);
      expect(applicationApi.applyJob).toHaveBeenCalledWith({
        jobId: JOB_ID,
        cvId: 'cv-default',
        coverLetter: 'Tôi rất phù hợp với vị trí này',
      });
    });

    // Nút chuyển sang "Đã ứng tuyển" và bị vô hiệu hóa để ngăn nộp trùng
    const appliedBtn = await screen.findByRole('button', { name: 'Đã ứng tuyển' });
    expect(appliedBtn).toBeDisabled();
  });

  it('kết nối luồng nộp hồ sơ trực tiếp từ trang tìm kiếm việc làm JobsSearchPage', async () => {
    const user = userEvent.setup();

    render(
      <AuthContext.Provider value={createAuthValue('CANDIDATE')}>
        <MemoryRouter initialEntries={['/jobs']}>
          <Routes>
            <Route path="/jobs" element={<JobsSearchPage />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    const applyBtn = await screen.findByRole('button', { name: 'Ứng tuyển ngay' });
    await user.click(applyBtn);

    const cvSelect = await screen.findByLabelText(/Chọn CV ứng tuyển/i);
    expect(cvSelect).toHaveValue('cv-default');

    await user.selectOptions(cvSelect, 'cv-secondary');
    await user.click(screen.getByRole('button', { name: 'Nộp hồ sơ' }));

    await waitFor(() => {
      expect(applicationApi.applyJob).toHaveBeenCalledWith({
        jobId: JOB_ID,
        cvId: 'cv-secondary',
      });
    });

    expect(await screen.findByRole('button', { name: 'Đã ứng tuyển' })).toBeDisabled();
    expect(screen.getByText(/Đã nộp hồ sơ ứng tuyển thành công/i)).toBeInTheDocument();
  });
});
