import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applicationApi, type ApplicationItem } from '../../api/applicationApi';
import { fetchRecruiterJobs } from '../../api/jobs.api';
import type { JobItem } from '../../types/models';
import { JobApplicantsPage } from './JobApplicantsPage';

vi.mock('../../api/applicationApi', () => ({
  applicationApi: {
    getJobApplications: vi.fn(),
    getRecruiterApplicationDetail: vi.fn(),
    updateStatus: vi.fn(),
    downloadApplicantCv: vi.fn(),
  },
}));

vi.mock('../../api/jobs.api', () => ({
  fetchRecruiterJobs: vi.fn(),
}));

const JOB_ID_1 = '11111111-1111-1111-1111-111111111111';
const JOB_ID_2 = '22222222-2222-2222-2222-222222222222';

const mockRecruiterJobs: JobItem[] = [
  {
    id: JOB_ID_1,
    companyId: 'comp-1',
    title: 'Senior NestJS Engineer',
    description: 'Phát triển hệ thống Backend',
    location: 'Hà Nội',
    skills: ['NestJS', 'TypeScript'],
    jobType: 'FULL_TIME',
    level: 'SENIOR',
    status: 'APPROVED',
    createdAt: '2026-11-20T00:00:00Z',
    updatedAt: '2026-11-20T00:00:00Z',
  },
  {
    id: JOB_ID_2,
    companyId: 'comp-1',
    title: 'Frontend React Engineer',
    description: 'Phát triển giao diện Web',
    location: 'Hồ Chí Minh',
    skills: ['React', 'TypeScript'],
    jobType: 'FULL_TIME',
    level: 'MIDDLE',
    status: 'APPROVED',
    createdAt: '2026-11-21T00:00:00Z',
    updatedAt: '2026-11-21T00:00:00Z',
  },
];

const mockApplicant: ApplicationItem = {
  id: 'app-1',
  candidateId: 'cand-1',
  jobId: JOB_ID_1,
  cvId: 'cv-1',
  coverLetter: 'Rất mong được hợp tác cùng quý công ty.',
  status: 'APPLIED',
  createdAt: '2026-11-25T09:00:00Z',
  updatedAt: '2026-11-25T09:00:00Z',
  candidate: {
    id: 'cand-1',
    email: 'ungvien@test.com',
    fullName: 'Phạm Minh Quân',
    candidateProfile: {
      id: 'prof-1',
      phone: '0988776655',
      address: 'Đà Nẵng',
      title: 'Fullstack TypeScript Developer',
      bio: '3 năm kinh nghiệm phát triển web',
      skills: ['TypeScript', 'NestJS', 'React'],
      experience: [
        {
          company: 'FPT Software',
          position: 'Software Engineer',
          startDate: '01/2024',
          endDate: 'Hiện tại',
          description: 'Xây dựng hệ thống microservice',
        },
      ],
      education: [
        {
          school: 'Đại học Bách Khoa Đà Nẵng',
          degree: 'Kỹ sư',
          major: 'Kỹ thuật phần mềm',
          startDate: '2019',
          endDate: '2023',
        },
      ],
    },
  },
  cv: {
    id: 'cv-1',
    candidateId: 'cand-1',
    name: 'CV Phạm Minh Quân',
    originalName: 'Phạm Minh Quân - CV.pdf',
    mimeType: 'application/pdf',
    fileSize: 150000,
    isDefault: true,
    createdAt: '2026-11-24T00:00:00Z',
    updatedAt: '2026-11-24T00:00:00Z',
  },
  statusHistory: [
    {
      id: 'h-1',
      fromStatus: null,
      toStatus: 'APPLIED',
      changedById: 'cand-1',
      note: 'Ứng viên nộp hồ sơ',
      createdAt: '2026-11-25T09:00:00Z',
    },
  ],
};

describe('JobApplicantsPage (UC16, UC17, UC18 integration)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(fetchRecruiterJobs).mockResolvedValue({
      success: true,
      data: mockRecruiterJobs,
      meta: { page: 1, pageSize: 50, total: 2, totalPages: 1 },
    });
    vi.mocked(applicationApi.getJobApplications).mockResolvedValue({
      data: [mockApplicant],
      meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
    });
    vi.mocked(applicationApi.getRecruiterApplicationDetail).mockResolvedValue(mockApplicant);
    vi.mocked(applicationApi.downloadApplicantCv).mockResolvedValue(undefined);
  });

  it('chọn tin tuyển dụng từ danh sách của Recruiter (không phải tự gõ UUID), xem chi tiết hồ sơ và tải CV (M6, UC17)', async () => {
    const user = userEvent.setup();

    render(<JobApplicantsPage />);

    const jobSelect = await screen.findByRole('combobox', { name: 'Chọn tin tuyển dụng' });
    await waitFor(() => {
      expect(jobSelect).not.toBeDisabled();
    });

    await user.selectOptions(jobSelect, JOB_ID_1);

    await waitFor(() => {
      expect(screen.getByText('Phạm Minh Quân')).toBeInTheDocument();
    });

    expect(applicationApi.getJobApplications).toHaveBeenCalledWith(JOB_ID_1, {
      page: 1,
      pageSize: 10,
      status: undefined,
      keyword: undefined,
    });

    // Tải CV trực tiếp từ bảng danh sách
    await user.click(screen.getByRole('button', { name: /Tải CV/i }));
    expect(applicationApi.downloadApplicantCv).toHaveBeenCalledWith(
      'app-1',
      'Phạm Minh Quân - CV.pdf',
    );

    // Mở modal Hồ sơ (UC17) kiểm tra đầy đủ thông tin từ UC07
    await user.click(screen.getByRole('button', { name: 'Hồ sơ (UC17)' }));

    await waitFor(() => {
      expect(applicationApi.getRecruiterApplicationDetail).toHaveBeenCalledWith('app-1');
      expect(screen.getByText(/Software Engineer — FPT Software/i)).toBeInTheDocument();
      expect(screen.getByText('Đại học Bách Khoa Đà Nẵng')).toBeInTheDocument();
      expect(screen.getByText(/Niên khóa: 2019 - 2023/i)).toBeInTheDocument();
    });

    // Tải CV từ trong modal chi tiết
    await user.click(screen.getByRole('button', { name: 'Tải CV ứng viên' }));
    expect(applicationApi.downloadApplicantCv).toHaveBeenCalledTimes(2);
  });

  it('tự động tải ứng viên khi điều hướng từ trang Quản lý tin qua tham số ?jobId= và từ chối jobId lạ (M6)', async () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={[`/recruiter/applicants?jobId=${JOB_ID_1}`]}>
        <Routes>
          <Route path="/recruiter/applicants" element={<JobApplicantsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Phạm Minh Quân')).toBeInTheDocument();
    });
    expect(applicationApi.getJobApplications).toHaveBeenCalledWith(
      JOB_ID_1,
      expect.objectContaining({ page: 1, pageSize: 10 }),
    );

    unmount();
    vi.mocked(applicationApi.getJobApplications).mockClear();

    render(
      <MemoryRouter initialEntries={['/recruiter/applicants?jobId=foreign-recruiter-job']}>
        <Routes>
          <Route path="/recruiter/applicants" element={<JobApplicantsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(
        screen.getByText(/không tồn tại hoặc không thuộc quyền quản lý của bạn/i),
      ).toBeInTheDocument();
    });
    expect(applicationApi.getJobApplications).not.toHaveBeenCalled();
  });

  it('hỗ trợ phân trang danh sách ứng viên, reset trang khi đổi tin/bộ lọc và debounce tìm kiếm (M7, L9)', async () => {
    const user = userEvent.setup();
    vi.mocked(applicationApi.getJobApplications)
      .mockResolvedValueOnce({
        data: [mockApplicant],
        meta: { page: 1, pageSize: 10, total: 22, totalPages: 3 },
      })
      .mockResolvedValueOnce({
        data: [{ ...mockApplicant, id: 'app-page-2' }],
        meta: { page: 2, pageSize: 10, total: 22, totalPages: 3 },
      })
      .mockResolvedValueOnce({
        data: [mockApplicant],
        meta: { page: 1, pageSize: 10, total: 5, totalPages: 1 },
      })
      .mockResolvedValueOnce({
        data: [mockApplicant],
        meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
      });

    render(
      <MemoryRouter initialEntries={[`/recruiter/applicants?jobId=${JOB_ID_1}`]}>
        <Routes>
          <Route path="/recruiter/applicants" element={<JobApplicantsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Phạm Minh Quân')).toBeInTheDocument();
    });

    // Sang trang 2
    await user.click(screen.getByRole('button', { name: '2' }));
    await waitFor(() => {
      expect(applicationApi.getJobApplications).toHaveBeenNthCalledWith(2, JOB_ID_1, {
        page: 2,
        pageSize: 10,
        status: undefined,
        keyword: undefined,
      });
    });

    // Đổi sang tin tuyển dụng thứ 2 -> reset về trang 1
    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Chọn tin tuyển dụng' }),
      JOB_ID_2,
    );
    await waitFor(() => {
      expect(applicationApi.getJobApplications).toHaveBeenNthCalledWith(3, JOB_ID_2, {
        page: 1,
        pageSize: 10,
        status: undefined,
        keyword: undefined,
      });
    });

    // Gõ nhiều ký tự liên tiếp -> debounce chỉ gọi API 1 lần
    const keywordInput = screen.getByPlaceholderText('Tên hoặc email ứng viên...');
    await user.type(keywordInput, 'Quân');
    expect(applicationApi.getJobApplications).toHaveBeenCalledTimes(3);

    await waitFor(
      () => {
        expect(applicationApi.getJobApplications).toHaveBeenCalledTimes(4);
        expect(applicationApi.getJobApplications).toHaveBeenLastCalledWith(JOB_ID_2, {
          page: 1,
          pageSize: 10,
          status: undefined,
          keyword: 'Quân',
        });
      },
      { timeout: 1500 },
    );
  });

  it('loại bỏ tùy chọn "Ứng viên rút đơn (WITHDRAWN)" khỏi modal đổi trạng thái của Recruiter (UC18 - H3)', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={[`/recruiter/applicants?jobId=${JOB_ID_1}`]}>
        <Routes>
          <Route path="/recruiter/applicants" element={<JobApplicantsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Phạm Minh Quân')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Đổi trạng thái (UC18)' }));

    const targetSelect = screen.getByLabelText(/Chuyển sang trạng thái tiếp theo/i);
    const optionValues = Array.from(targetSelect.querySelectorAll('option')).map(
      (opt) => opt.value,
    );

    expect(optionValues).toEqual(['REVIEWING', 'REJECTED']);
    expect(optionValues).not.toContain('WITHDRAWN');
    expect(screen.queryByText(/Ứng viên rút đơn/i)).not.toBeInTheDocument();
  });
});
