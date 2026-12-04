import { useAuth } from '../context/AuthContext';
import { RiForbidLine } from 'react-icons/ri';

export default function SuspendedPage() {
  const { logout } = useAuth();

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md text-center">
        <div className="glass-card p-8 sm:p-10 border-red-500/30">
          <div className="w-16 h-16 rounded-2xl bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center mx-auto mb-5 border border-red-500/25">
            <RiForbidLine className="text-3xl" />
          </div>

          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/25 mb-2">
            ACCOUNT SUSPENDED
          </span>

          <h1 className="text-2xl font-display font-bold text-[var(--text-primary)] mt-2">
            Account Disabled
          </h1>
          <p className="text-[var(--text-secondary)] text-sm mt-3 leading-relaxed">
            Your account has been suspended by a platform administrator due to an administrative policy action. If you believe this is an error, please reach out to platform support.
          </p>

          <div className="mt-8">
            <button
              onClick={logout}
              className="glass-button w-full py-2.5 text-sm"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

