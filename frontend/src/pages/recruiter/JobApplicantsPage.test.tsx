import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applicationApi, type ApplicationItem } from '../../api/applicationApi';
import { fetchRecruiterJobs } from '../../api/jobs.api';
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

const mockApplicant: ApplicationItem = {
  id: 'app-1',
  candidateId: 'cand-1',
  jobId: '11111111-1111-1111-1111-111111111111',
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

describe('JobApplicantsPage (UC16, UC17 integration)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(fetchRecruiterJobs).mockResolvedValue({
      success: true,
      data: [
        {
          id: '11111111-1111-1111-1111-111111111111',
          companyId: 'comp-1',
          title: 'Fullstack Engineer',
          description: 'Build apps',
          location: 'Đà Nẵng',
          skills: ['TypeScript'],
          jobType: 'FULL_TIME',
          level: 'MIDDLE',
          status: 'APPROVED',
          createdAt: '2026-11-20T00:00:00Z',
          updatedAt: '2026-11-20T00:00:00Z',
        },
      ],
      meta: { page: 1, pageSize: 100, total: 1, totalPages: 1 },
    });
    vi.mocked(applicationApi.getJobApplications).mockResolvedValue({
      data: [mockApplicant],
      meta: { page: 1, pageSize: 10, total: 1, totalPages: 1 },
    });
    vi.mocked(applicationApi.getRecruiterApplicationDetail).mockResolvedValue(mockApplicant);
    vi.mocked(applicationApi.downloadApplicantCv).mockResolvedValue(undefined);
  });

  it('hiển thị đầy đủ kinh nghiệm, học vấn của hồ sơ ứng viên (UC07 -> UC17) và tải CV có xác thực token', async () => {
    const user = userEvent.setup();

    render(
      <MemoryRouter initialEntries={['/recruiter/applicants']}>
        <JobApplicantsPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Phạm Minh Quân')).toBeInTheDocument();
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
});
