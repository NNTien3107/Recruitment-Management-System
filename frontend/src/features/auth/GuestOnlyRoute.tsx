import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { FullPageSpinner } from '../../components/FullPageSpinner';
import { useAuth } from './auth-context';
import { homePathForRole } from './paths';
import type { Role } from './types';

function isPathAllowedForRole(path: string, role: Role): boolean {
  if (!path.startsWith('/') || path.startsWith('//') || path.startsWith('/\\')) {
    return false;
  }
  if (path.startsWith('/admin')) return role === 'ADMIN';
  if (path.startsWith('/recruiter')) return role === 'RECRUITER';
  if (path.startsWith('/candidate')) return role === 'CANDIDATE';
  return true;
}

function resolveFromPath(state: unknown): string | undefined {
  const from = (state as { from?: string | { pathname?: string; search?: string } } | null)?.from;
  if (typeof from === 'string') return from;
  if (from?.pathname) return `${from.pathname}${from.search ?? ''}`;
  return undefined;
}

/** Dành cho /login, /register: đã đăng nhập thì chuyển đi nơi khác. */
export function GuestOnlyRoute() {
  const { status, user } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <FullPageSpinner />;
  if (user) {
    const from = resolveFromPath(location.state);
    const target =
      from && isPathAllowedForRole(from, user.role) ? from : homePathForRole(user.role);
    return <Navigate to={target} replace />;
  }
  return <Outlet />;
}
