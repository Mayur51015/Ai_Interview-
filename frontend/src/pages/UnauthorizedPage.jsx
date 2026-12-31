import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { HiOutlineShieldExclamation, HiOutlineHome } from 'react-icons/hi';

export default function UnauthorizedPage() {
  const { user, logout } = useAuth();

  const roles = (user?.roles || []).map((r) => (typeof r === 'string' ? r.toLowerCase() : ''));
  const isRecruiter = roles.includes('recruiter') || roles.includes('interviewer');
  const isAdmin = roles.includes('admin') || roles.includes('super admin');
  const dashboardPath = isAdmin ? '/admin/dashboard' : isRecruiter ? '/recruiter/dashboard' : '/candidate/dashboard';

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md text-center">
        <div className="erp-card p-8 sm:p-9 border-red-300 dark:border-red-900/50 shadow-erp-elevated">
          <div className="w-14 h-14 rounded-lg bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto mb-5 border border-red-200 dark:border-red-800/50">
            <HiOutlineShieldExclamation className="text-2xl" />
          </div>

          <span className="badge-danger mb-2">
            403 — FORBIDDEN
          </span>

          <h1 className="erp-page-title mt-2">
            Access Denied
          </h1>
          <p className="text-[var(--text-secondary)] text-[13px] mt-2">
            You do not have the required role or permissions to access this page.
          </p>

          <div className="mt-7 flex flex-col sm:flex-row gap-3">
            <Link
              to={dashboardPath}
              className="btn-primary flex-1 py-2.5 text-sm"
            >
              <HiOutlineHome className="text-base" />
              Go to Dashboard
            </Link>
            <button
              onClick={logout}
              className="btn-secondary flex-1 py-2.5 text-sm"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
