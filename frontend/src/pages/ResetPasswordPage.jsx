import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import { HiOutlineLockClosed, HiOutlineArrowLeft, HiOutlineShieldExclamation } from 'react-icons/hi';
import PasswordInput from '../components/common/PasswordInput';
import MaViLogo from '../components/common/MaViLogo';

export default function ResetPasswordPage() {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { updatePassword, session, loading } = useAuth();
  const navigate = useNavigate();

  const hasRecoveryHash = typeof window !== 'undefined' && (
    window.location.hash.includes('type=recovery') ||
    window.location.hash.includes('access_token')
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (password.length < 6) {
      return toast.error('Password must be at least 6 characters');
    }
    if (password !== confirmPassword) {
      return toast.error('Passwords do not match');
    }

    setSubmitting(true);
    try {
      await updatePassword(password);
      toast.success('Password updated successfully! Redirecting...');
      navigate('/login');
    } catch (err) {
      toast.error(err.message || 'Failed to update password');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 animate-fade-in">
      <div className="w-full max-w-md">
        <div className="glass-card p-8">
          <div className="flex items-center justify-between mb-6">
            <Link
              to="/login"
              className="inline-flex items-center text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              <HiOutlineArrowLeft className="mr-1.5" /> Back to Login
            </Link>
            <MaViLogo size="sm" showWordmark to="/" />
          </div>

          {!loading && !session && !hasRecoveryHash ? (
            <div className="text-center py-4">
              <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto mb-4">
                <HiOutlineShieldExclamation className="text-2xl" />
              </div>
              <h2 className="text-xl font-display font-bold text-[var(--text-primary)] mb-2">Reset Link Required</h2>
              <p className="text-sm text-[var(--text-secondary)] mb-6">
                To set a new password, please click the secure link sent to your email. If your link has expired, request a new one below.
              </p>
              <Link to="/forgot-password" className="btn-primary w-full justify-center">
                Request New Reset Link
              </Link>
            </div>
          ) : (
            <>
              <h2 className="text-2xl font-display font-bold text-[var(--text-primary)] mb-2">Create New Password</h2>
              <p className="text-sm text-[var(--text-secondary)] mb-6">Enter your new secure password below.</p>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="reset-new-password" className="block text-sm font-medium text-[var(--text-secondary)] mb-1.5">New Password</label>
                  <PasswordInput
                    id="reset-new-password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    showLeftIcon
                    icon={HiOutlineLockClosed}
                    autoComplete="new-password"
                  />
                </div>

                <div>
                  <label htmlFor="reset-confirm-password" className="block text-sm font-medium text-[var(--text-secondary)] mb-1.5">Confirm Password</label>
                  <PasswordInput
                    id="reset-confirm-password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat new password"
                    showLeftIcon
                    icon={HiOutlineLockClosed}
                    autoComplete="new-password"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary w-full justify-center"
                >
                  {submitting ? 'Updating...' : 'Save New Password'}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

