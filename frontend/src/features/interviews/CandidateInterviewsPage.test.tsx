import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { AuthContext } from '../auth/auth-context';
import { CandidateInterviewsPage } from './CandidateInterviewsPage';
import { fetchMyInterviews } from './candidate-interviews.api';

vi.mock('./candidate-interviews.api', () => ({ fetchMyInterviews: vi.fn() }));

it('shows interview time and status and links to web locations', async () => {
  const scheduledAt = '2026-12-20T08:00:00.000Z';
  const location = 'https://example.test/interview';
  vi.mocked(fetchMyInterviews).mockResolvedValue({
    success: true,
    data: [
      { id: 'scheduled', jobTitle: 'Kỹ sư phần mềm', scheduledAt, location, status: 'SCHEDULED' },
      {
        id: 'cancelled',
        jobTitle: 'Kiểm thử viên',
        scheduledAt,
        location: 'Phòng 2',
        status: 'CANCELLED',
      },
    ],
    meta: { page: 1, pageSize: 20, total: 2, totalPages: 1 },
  });

  const { container } = render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthContext.Provider
        value={{
          status: 'authenticated',
          user: {
            id: 'candidate',
            role: 'CANDIDATE',
            fullName: 'Ứng viên',
            email: 'cv@example.test',
          },
          login: vi.fn(),
          logout: vi.fn(),
        }}
      >
        <CandidateInterviewsPage />
      </AuthContext.Provider>
    </QueryClientProvider>,
  );

  expect(await screen.findByRole('heading', { name: 'Kỹ sư phần mềm' })).toBeVisible();
  expect(screen.getByRole('link', { name: location })).toHaveAttribute('href', location);
  expect(screen.getByText('Sắp diễn ra')).toBeVisible();
  expect(screen.getByText('Đã hủy')).toBeVisible();
  expect(screen.getByText('Phòng 2')).toBeVisible();
  expect(container.querySelector('time')).toHaveAttribute('datetime', scheduledAt);
});
