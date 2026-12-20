import { createBrowserRouter } from 'react-router-dom';
import { AdminDashboardPage } from '../features/admin/AdminDashboardPage';
import { GuestOnlyRoute } from '../features/auth/GuestOnlyRoute';
import { LoginPage } from '../features/auth/LoginPage';
import { ProtectedRoute } from '../features/auth/ProtectedRoute';
import { RegisterPage } from '../features/auth/RegisterPage';
import { CandidateInterviewsPage } from '../features/interviews/CandidateInterviewsPage';
import { RecruiterInterviewsPage } from '../features/interviews/RecruiterInterviewsPage';
import { CandidateNotificationsPage } from '../features/notifications/CandidateNotificationsPage';
import { RecruiterDashboardPage } from '../features/recruiter/RecruiterDashboardPage';
import { MainLayout } from '../layouts/MainLayout';
import { AdminPage } from '../pages/AdminPage';
import { AdminReportsPage } from '../pages/AdminReportsPage';
import { ApplicationHistoryPage } from '../pages/candidate/ApplicationHistoryPage';
import { CvsPage } from '../pages/candidate/CvsPage';
import { ProfilePage } from '../pages/candidate/ProfilePage';
import { CompanyDetailPage } from '../pages/CompanyDetailPage';
import { ForbiddenPage } from '../pages/ForbiddenPage';
import { HomePage } from '../pages/HomePage';
import { JobDetailPage } from '../pages/JobDetailPage';
import { JobsSearchPage } from '../pages/JobsSearchPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { JobApplicantsPage } from '../pages/recruiter/JobApplicantsPage';
import { RecruiterCompanyPage } from '../pages/RecruiterCompanyPage';
import { RecruiterJobsPage } from '../pages/RecruiterJobsPage';
import { UiDemoPage } from '../pages/UiDemoPage';
import { AuditLogsPage } from '../features/audit/AuditLogsPage';

export const router = createBrowserRouter([
  {
    element: <MainLayout />,
    children: [
      // Công khai (Guest & Candidate): Trang chủ, Tìm kiếm việc làm, Chi tiết việc làm, Chi tiết công ty (UC05, UC06)
      { index: true, element: <HomePage /> },
      { path: 'jobs', element: <JobsSearchPage /> },
      { path: 'jobs/:id', element: <JobDetailPage /> },
      { path: 'companies/:id', element: <CompanyDetailPage /> },
      { path: 'forbidden', element: <ForbiddenPage /> },

      // Chỉ khách chưa đăng nhập
      {
        element: <GuestOnlyRoute />,
        children: [
          { path: 'login', element: <LoginPage /> },
          { path: 'register', element: <RegisterPage /> },
        ],
      },

      // Khu vực Candidate (Oanh phụ trách)
      {
        element: <ProtectedRoute roles={['CANDIDATE']} />,
        children: [
          { path: 'candidate', element: <ApplicationHistoryPage /> },
          { path: 'candidate/applications', element: <ApplicationHistoryPage /> },
          { path: 'candidate/profile', element: <ProfilePage /> },
          { path: 'candidate/cvs', element: <CvsPage /> },
          { path: 'candidate/interviews', element: <CandidateInterviewsPage /> },
          { path: 'candidate/notifications', element: <CandidateNotificationsPage /> },
        ],
      },

      // Khu vực Recruiter: Quản lý công ty, Tin tuyển dụng & Ứng viên
      {
        element: <ProtectedRoute roles={['RECRUITER']} />,
        children: [
          { path: 'recruiter', element: <RecruiterJobsPage /> },
          { path: 'recruiter/jobs', element: <RecruiterJobsPage /> },
          { path: 'recruiter/company', element: <RecruiterCompanyPage /> },
          { path: 'recruiter/applicants', element: <JobApplicantsPage /> },
          { path: 'recruiter/interviews', element: <RecruiterInterviewsPage /> },
          { path: 'recruiter/dashboard', element: <RecruiterDashboardPage /> },
        ],
      },

      // Khu vực Admin: Duyệt tin & Quản lý người dùng (UC21, UC22, UC23 - Nam)
      {
        element: <ProtectedRoute roles={['ADMIN']} />,
        children: [
          { path: 'admin', element: <AdminPage key="admin-default" /> },
          { path: 'admin/jobs', element: <AdminPage key="admin-jobs" initialTab="jobs" /> },
          { path: 'admin/reports', element: <AdminReportsPage /> },
          {
            path: 'admin/companies',
            element: <AdminPage key="admin-companies" initialTab="companies" />,
          },
          { path: 'admin/users', element: <AdminPage key="admin-users" initialTab="users" /> },
          { path: 'admin/dashboard', element: <AdminDashboardPage /> },
          { path: 'admin/audit-logs', element: <AuditLogsPage /> },
        ],
      },

      // Chỉ có khi chạy dev, tự biến mất ở bản build
      ...(import.meta.env.DEV ? [{ path: 'dev/ui', element: <UiDemoPage /> }] : []),
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
