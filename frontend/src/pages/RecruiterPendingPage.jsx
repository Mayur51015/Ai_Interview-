import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { RiTimeLine, RiShieldCheckLine, RiRefreshLine, RiLogoutBoxRLine, RiBuilding2Line } from 'react-icons/ri';
import toast from 'react-hot-toast';

export default function RecruiterPendingPage() {
  const { user, logout, syncWithBackend } = useAuth();
  const navigate = useNavigate();
  const [checking, setChecking] = useState(false);

  const handleRefresh = async () => {
    setChecking(true);
    try {
      await syncWithBackend();
      if (user?.recruiter?.verification_status === 'verified' || user?.verificationStatus === 'verified') {
        toast.success('Your account is verified! Welcome aboard.');
        navigate('/recruiter/dashboard', { replace: true });
      } else {
        toast('Your application is still under review by our admin team.', { icon: '⏳' });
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

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg relative">
        <div className="p-8 sm:p-10 border border-amber-200 dark:border-amber-900/50 rounded-2xl bg-white dark:bg-surface-900 shadow-xl text-center">
          
          {/* Animated Hourglass / Shield Icon */}
          <div className="w-16 h-16 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto mb-5 border border-amber-200 dark:border-amber-800">
            <RiTimeLine className="text-3xl animate-pulse" />
          </div>

          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800 mb-3">
            Status: PENDING_VERIFICATION
          </span>

          <h1 className="text-2xl font-display font-bold text-surface-900 dark:text-white">
            Application Under Review
          </h1>
          <p className="text-surface-500 dark:text-surface-400 text-sm mt-2 max-w-md mx-auto">
            Thank you for applying to join the MaVi Recruiter Network. Our administration team is reviewing your professional credentials.
          </p>

          {/* Details Card */}
          <div className="mt-6 p-4 rounded-xl bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700/60 text-left space-y-2.5 text-xs text-surface-600 dark:text-surface-300">
            <div className="flex items-center justify-between">
              <span className="text-surface-400">Account:</span>
              <span className="font-medium text-surface-900 dark:text-white">{user?.email}</span>
            </div>
            {recruiter.company_name && (
              <div className="flex items-center justify-between">
                <span className="text-surface-400">Company:</span>
                <span className="font-medium text-surface-900 dark:text-white flex items-center gap-1">
                  <RiBuilding2Line /> {recruiter.company_name}
                </span>
              </div>
            )}
            {recruiter.job_title && (
              <div className="flex items-center justify-between">
                <span className="text-surface-400">Designation:</span>
                <span className="font-medium text-surface-900 dark:text-white">{recruiter.job_title}</span>
              </div>
            )}
          </div>

          {/* Explanation bullet points */}
          <div className="mt-6 space-y-2 text-left text-xs text-surface-500 dark:text-surface-400 bg-amber-50/50 dark:bg-amber-950/20 p-4 rounded-xl border border-amber-100 dark:border-amber-900/30">
            <div className="flex items-start gap-2">
              <RiShieldCheckLine className="text-sm text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
              <span><strong>Credential Verification:</strong> We manually verify company affiliations to protect candidates from unverified mock interviewers.</span>
            </div>
            <div className="flex items-start gap-2">
              <RiShieldCheckLine className="text-sm text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
              <span><strong>Feature Access:</strong> Live Connect matching and WebRTC interview rooms will activate as soon as your account is approved.</span>
            </div>
          </div>

          {/* Action buttons */}
          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <button
              onClick={handleRefresh}
              disabled={checking}
              className="btn-primary flex-1 py-2.5 flex items-center justify-center gap-2 text-sm bg-primary-600 hover:bg-primary-700 text-white"
            >
              <RiRefreshLine className={`text-base ${checking ? 'animate-spin' : ''}`} />
              {checking ? 'Checking Status...' : 'Check Status'}
            </button>
            <button
              onClick={handleLogout}
              className="btn-secondary flex-1 py-2.5 flex items-center justify-center gap-2 text-sm border border-surface-300 dark:border-surface-700 text-surface-700 dark:text-surface-300 hover:bg-surface-100 dark:hover:bg-surface-800"
            >
              <RiLogoutBoxRLine className="text-base" />
              Sign Out
            </button>
          </div>

        </div>
      </div>
    </div>
  );
}

