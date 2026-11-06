import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { HiOutlineShieldExclamation, HiOutlineHome } from 'react-icons/hi';

export default function UnauthorizedPage() {
  const { user, logout } = useAuth();

  const roles = (user?.roles || []).map((r) => (typeof r === 'string' ? r.toLowerCase() : ''));
  const isRecruiter = roles.includes('recruiter') || roles.includes('interviewer');
  const isAdmin = roles.includes('admin') || roles.includes('super admin');
  const dashboardPath = isAdmin ? '/admin/dashboard' : isRecruiter ? '/recruiter/dashboard' : '/fresher/dashboard';

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md text-center">
        <div className="p-8 sm:p-10 border border-red-200 dark:border-red-900/40 rounded-2xl bg-white dark:bg-surface-900 shadow-xl">
          <div className="w-16 h-16 rounded-2xl bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto mb-5 border border-red-200 dark:border-red-800">
            <HiOutlineShieldExclamation className="text-3xl" />
          </div>

          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-100 dark:bg-red-950/70 text-red-800 dark:text-red-300 border border-red-300 dark:border-red-800 mb-2">
            403 — FORBIDDEN
          </span>

          <h1 className="text-2xl font-display font-bold text-surface-900 dark:text-white mt-2">
            Access Denied
          </h1>
          <p className="text-surface-500 dark:text-surface-400 text-sm mt-2">
            You do not have the required role or permissions to access this page.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <Link
              to={dashboardPath}
              className="btn-primary flex-1 py-2.5 flex items-center justify-center gap-2 text-sm bg-primary-600 hover:bg-primary-700 text-white"
            >
              <HiOutlineHome className="text-base" />
              Go to Dashboard
            </Link>
            <button
              onClick={logout}
              className="btn-secondary flex-1 py-2.5 text-sm border border-surface-300 dark:border-surface-700 text-surface-700 dark:text-surface-300 hover:bg-surface-100 dark:hover:bg-surface-800"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
