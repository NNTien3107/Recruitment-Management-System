import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { BriefcaseIcon, LogOutIcon } from '../components/ui/Icons';
import { useAuth } from '../features/auth/auth-context';
import type { Role } from '../features/auth/types';
import { navItemsByRole } from './nav-items';

const ROLE_BADGE_LABELS: Record<Role, string> = {
  CANDIDATE: 'Ứng viên',
  RECRUITER: 'Nhà tuyển dụng',
  ADMIN: 'Quản trị viên',
};

export function MainLayout() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const items = user ? navItemsByRole[user.role] : [{ to: '/jobs', label: 'Tìm việc làm' }];
  const isSplitViewRoute = pathname === '/jobs';

  return (
    <div className="flex min-h-screen flex-col bg-[#fafafa] text-slate-900">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/85">
        <div
          className={`mx-auto flex min-h-14 w-full flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6 ${
            isSplitViewRoute ? 'max-w-[1440px]' : 'max-w-6xl'
          }`}
        >
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link
              to="/"
              className="group inline-flex items-center gap-2.5 text-slate-950 no-underline hover:no-underline"
            >
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-white transition-transform group-hover:scale-[1.03]">
                <BriefcaseIcon size={16} />
              </span>
              <span className="flex items-baseline gap-1.5">
                <span className="text-[15px] font-bold tracking-tight text-slate-950">RMS</span>
                <span className="hidden text-xs font-medium text-slate-400 sm:inline">
                  Recruitment
                </span>
              </span>
            </Link>

            <nav
              className="flex flex-wrap items-center gap-1 text-sm"
              aria-label="Điều hướng chính"
            >
              {items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to !== '/jobs'}
                  className={({ isActive }) =>
                    `rounded-md px-3 py-1.5 text-[13.5px] font-medium no-underline transition-colors hover:no-underline ${
                      isActive
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2.5 text-sm">
            {user ? (
              <>
                <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-slate-50 py-1 pr-3 pl-1.5 sm:flex">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
                    {user.fullName.charAt(0).toUpperCase()}
                  </span>
                  <span className="max-w-[140px] truncate text-xs font-medium text-slate-800">
                    {user.fullName}
                  </span>
                  <span className="rounded bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-500 ring-1 ring-slate-200/80">
                    {ROLE_BADGE_LABELS[user.role]}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-950"
                >
                  <LogOutIcon size={14} />
                  <span>Đăng xuất</span>
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-md px-3 py-1.5 text-[13.5px] font-medium text-slate-700 no-underline transition-colors hover:bg-slate-100 hover:text-slate-950 hover:no-underline"
                >
                  Đăng nhập
                </Link>
                <Link
                  to="/register"
                  className="rounded-md bg-slate-900 px-3.5 py-1.5 text-[13.5px] font-medium text-white no-underline transition-colors hover:bg-slate-800 hover:no-underline"
                >
                  Đăng ký
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main
        className={
          isSplitViewRoute
            ? 'flex flex-1 flex-col'
            : 'mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6'
        }
      >
        <Outlet />
      </main>

      {!isSplitViewRoute && (
        <footer className="border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            © {new Date().getFullYear()} RMS — Hệ thống Quản lý Tuyển dụng
          </div>
        </footer>
      )}
    </div>
  );
}
