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
        <div className="glass-card p-8 sm:p-10 border-red-500/30">
          <div className="w-16 h-16 rounded-2xl bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto mb-5 border border-red-500/25">
            <HiOutlineShieldExclamation className="text-3xl" />
          </div>

          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/25 mb-2">
            403 — FORBIDDEN
          </span>

          <h1 className="text-2xl font-display font-bold text-[var(--text-primary)] mt-2">
            Access Denied
          </h1>
          <p className="text-[var(--text-secondary)] text-sm mt-2">
            You do not have the required role or permissions to access this page.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <Link
              to={dashboardPath}
              className="btn-primary flex-1 py-2.5 text-sm"
            >
              <HiOutlineHome className="text-base" />
              Go to Dashboard
            </Link>
            <button
              onClick={logout}
              className="glass-button flex-1 py-2.5 text-sm"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
