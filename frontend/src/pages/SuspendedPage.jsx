import { useAuth } from '../context/AuthContext';
import { RiForbidLine } from 'react-icons/ri';

export default function SuspendedPage() {
  const { logout } = useAuth();

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md text-center">
        <div className="erp-card p-8 sm:p-9 border-red-300 dark:border-red-900/50 shadow-erp-elevated">
          <div className="w-14 h-14 rounded-lg bg-red-50 dark:bg-red-950/30 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto mb-5 border border-red-200 dark:border-red-800/50">
            <RiForbidLine className="text-2xl" />
          </div>

          <span className="badge-danger mb-2">
            ACCOUNT SUSPENDED
          </span>

          <h1 className="erp-page-title mt-2">
            Account Disabled
          </h1>
          <p className="text-[var(--text-secondary)] text-[13px] mt-2.5 leading-relaxed">
            Your account has been suspended by a platform administrator due to an administrative policy action. If you believe this is an error, please reach out to platform support.
          </p>

          <div className="mt-7">
            <button
              onClick={logout}
              className="btn-secondary w-full py-2.5 text-sm"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
