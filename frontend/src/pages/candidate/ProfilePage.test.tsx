import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { candidateApi, type CandidateProfileResponse } from '../../api/candidateApi';
import { AuthContext } from '../../features/auth/auth-context';
import { ProfilePage } from './ProfilePage';

vi.mock('../../api/candidateApi', () => ({
  candidateApi: {
    getProfile: vi.fn(),
    updateProfile: vi.fn(),
  },
}));

const initialProfileResponse: CandidateProfileResponse = {
  userId: 'cand-1',
  email: 'candidate@example.com',
  fullName: 'Nguyễn Văn Cũ',
  role: 'CANDIDATE',
  profile: {
    id: 'prof-1',
    phone: '0901234567',
    address: 'Hà Nội',
    title: 'Backend Developer',
    bio: 'Giới thiệu ban đầu',
    skills: ['NestJS'],
    experience: [],
    education: [],
    avatarUrl: null,
  },
};

describe('ProfilePage (UC07)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(candidateApi.getProfile).mockResolvedValue(initialProfileResponse);
  });

  it('nhập riêng năm bắt đầu và năm kết thúc học vấn mà không bị lỗi nối chuỗi " - "', async () => {
    const user = userEvent.setup();
    vi.mocked(candidateApi.updateProfile).mockImplementation(async (dto) => ({
      ...initialProfileResponse,
      fullName: dto.fullName ?? initialProfileResponse.fullName,
      profile: {
        ...initialProfileResponse.profile,
        education: dto.education ?? [],
      },
    }));

    render(<ProfilePage />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('Nguyễn Văn Cũ')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: '+ Thêm học vấn' }));

    const schoolInput = screen.getByPlaceholderText('Trường đại học / Cao đẳng *');
    const startYearInput = screen.getByPlaceholderText('Năm bắt đầu (VD: 2020)');
    const endYearInput = screen.getByPlaceholderText('Năm kết thúc (VD: 2024)');

    await user.type(schoolInput, 'Đại học Bách Khoa Hà Nội');
    await user.type(startYearInput, '2020');
    await user.type(endYearInput, '2024');

    expect(startYearInput).toHaveValue('2020');
    expect(endYearInput).toHaveValue('2024');

    await user.click(screen.getByRole('button', { name: 'Lưu hồ sơ cá nhân' }));

    await waitFor(() => {
      expect(candidateApi.updateProfile).toHaveBeenCalledWith(
        expect.objectContaining({
          education: [
            expect.objectContaining({
              school: 'Đại học Bách Khoa Hà Nội',
              startDate: '2020',
              endDate: '2024',
            }),
          ],
        }),
      );
    });
  });

  it('chặn lưu và báo lỗi khi thêm mục kinh nghiệm hoặc học vấn nhưng bỏ trống', async () => {
    const user = userEvent.setup();

    render(<ProfilePage />);

    await waitFor(() => {
      expect(screen.getByDisplayValue('Nguyễn Văn Cũ')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: '+ Thêm kinh nghiệm' }));
    await user.click(screen.getByRole('button', { name: 'Lưu hồ sơ cá nhân' }));

    expect(screen.getByRole('alert')).toHaveTextContent(/Kinh nghiệm #1/i);
    expect(candidateApi.updateProfile).not.toHaveBeenCalled();

    // Xóa kinh nghiệm rỗng, thử thêm học vấn rỗng
    await user.click(screen.getByRole('button', { name: 'Xóa' }));
    await user.click(screen.getByRole('button', { name: '+ Thêm học vấn' }));
    await user.click(screen.getByRole('button', { name: 'Lưu hồ sơ cá nhân' }));

    expect(screen.getByRole('alert')).toHaveTextContent(/Học vấn #1/i);
    expect(candidateApi.updateProfile).not.toHaveBeenCalled();
  });

  it('đồng bộ lại form và cập nhật tên người dùng trên AuthContext sau khi lưu thành công', async () => {
    const user = userEvent.setup();
    const updateUser = vi.fn();

    vi.mocked(candidateApi.updateProfile).mockResolvedValue({
      ...initialProfileResponse,
      fullName: 'Nguyễn Văn Mới',
      profile: {
        ...initialProfileResponse.profile,
        title: 'Senior NestJS Engineer',
      },
    });

    render(
      <AuthContext.Provider
        value={{
          status: 'authenticated',
          user: {
            id: 'cand-1',
            email: 'candidate@example.com',
            fullName: 'Nguyễn Văn Cũ',
            role: 'CANDIDATE',
          },
          login: vi.fn(),
          logout: vi.fn(),
          updateUser,
        }}
      >
        <ProfilePage />
      </AuthContext.Provider>,
    );

    await waitFor(() => {
      expect(screen.getByLabelText('Họ và tên')).toHaveValue('Nguyễn Văn Cũ');
    });

    const nameInput = screen.getByLabelText('Họ và tên');
    await user.clear(nameInput);
    await user.type(nameInput, 'Nguyễn Văn Mới');

    await user.click(screen.getByRole('button', { name: 'Lưu hồ sơ cá nhân' }));

    await waitFor(() => {
      expect(updateUser).toHaveBeenCalledWith({ fullName: 'Nguyễn Văn Mới' });
      expect(screen.getByDisplayValue('Senior NestJS Engineer')).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('Cập nhật hồ sơ cá nhân thành công!');
    });
  });
});
