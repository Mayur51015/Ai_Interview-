import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Clock, ShieldCheck, RefreshCw, LogOut, Building2 } from 'lucide-react';
import toast from 'react-hot-toast';

export default function RecruiterPendingPage() {
  const { user, logout, syncWithBackend } = useAuth();
  const navigate = useNavigate();
  const [checking, setChecking] = useState(false);

  const handleRefresh = async () => {
    setChecking(true);
    try {
      const syncedUser = await syncWithBackend();
      const latestUser = syncedUser || user;
      const latestStatus = (latestUser?.recruiter?.verification_status || latestUser?.verificationStatus || '').toLowerCase();
      if (latestStatus === 'verified') {
        toast.success('Your account is verified! Welcome aboard.');
        navigate('/recruiter/dashboard', { replace: true });
      } else {
        toast('Your application is still under review by our administration team.');
      }
    } catch {
      toast.error('Failed to refresh status. Please try again.');
    } finally {
      setChecking(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const recruiter = user?.recruiter || {};
  const verificationStatus = (recruiter.verification_status || user?.verificationStatus || 'pending').toUpperCase();

  return (
    <div className="min-h-[calc(100vh-8rem)] flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg">
        <div className="p-7 sm:p-9 erp-card border-amber-300 dark:border-amber-800/50 text-center">
          <div className="w-12 h-12 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto mb-4 border border-amber-200 dark:border-amber-800/50">
            <Clock className="w-6 h-6" />
          </div>

          <span className="badge-warning mb-3">
            Status: {verificationStatus}
          </span>

          <h1 className="erp-page-title mt-1">
            Application Under Review
          </h1>
          <p className="text-[var(--text-secondary)] text-[13px] mt-2 max-w-md mx-auto">
            Thank you for applying to join the MaVi Recruiter Network. Our administration team is reviewing your professional credentials.
          </p>

          <div className="mt-6 p-4 rounded-lg erp-surface-subtle text-left space-y-2.5 text-xs text-[var(--text-secondary)]">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[var(--text-muted)]">Account</span>
              <span className="font-medium text-[var(--text-primary)] truncate">{user?.email}</span>
            </div>
            {recruiter.company_name && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-[var(--text-muted)]">Company</span>
                <span className="font-medium text-[var(--text-primary)] flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-[var(--text-muted)]" /> {recruiter.company_name}
                </span>
              </div>
            )}
            {recruiter.job_title && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-[var(--text-muted)]">Designation</span>
                <span className="font-medium text-[var(--text-primary)]">{recruiter.job_title}</span>
              </div>
            )}
          </div>

          <div className="mt-5 space-y-2 text-left text-xs text-[var(--text-secondary)] bg-amber-50/70 dark:bg-amber-950/20 p-4 rounded-lg border border-amber-200 dark:border-amber-900/40">
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span><strong>Credential Verification:</strong> Company affiliations are reviewed to protect candidates and ensure session quality.</span>
            </div>
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span><strong>Feature Access:</strong> Live Connect matching and interview rooms unlock once your account is approved.</span>
            </div>
          </div>

          <div className="mt-7 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={checking}
              className="btn-primary flex-1 py-2.5 text-sm"
            >
              <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
              {checking ? 'Checking Status...' : 'Check Status'}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="btn-secondary flex-1 py-2.5 text-sm"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
