import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import { HiOutlineLockClosed, HiOutlineArrowLeft, HiOutlineShieldExclamation } from 'react-icons/hi';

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
          <Link
            to="/login"
            className="inline-flex items-center text-sm text-surface-400 hover:text-white mb-6 transition-colors"
          >
            <HiOutlineArrowLeft className="mr-1.5" /> Back to Login
          </Link>

          {!loading && !session && !hasRecoveryHash ? (
            <div className="text-center py-4">
              <div className="w-12 h-12 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mx-auto mb-4">
                <HiOutlineShieldExclamation className="text-2xl" />
              </div>
              <h2 className="text-xl font-display font-bold text-white mb-2">Reset Link Required</h2>
              <p className="text-sm text-surface-400 mb-6">
                To set a new password, please click the secure link sent to your email. If your link has expired, request a new one below.
              </p>
              <Link to="/forgot-password" className="btn-primary w-full justify-center">
                Request New Reset Link
              </Link>
            </div>
          ) : (
            <>
              <h2 className="text-2xl font-display font-bold text-white mb-2">Create New Password</h2>
              <p className="text-sm text-surface-400 mb-6">Enter your new secure password below.</p>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-surface-300 mb-1.5">New Password</label>
                  <div className="relative">
                    <HiOutlineLockClosed className="absolute left-3.5 top-1/2 -translate-y-1/2 text-surface-500 text-lg" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="input-field pl-10"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-surface-300 mb-1.5">Confirm Password</label>
                  <div className="relative">
                    <HiOutlineLockClosed className="absolute left-3.5 top-1/2 -translate-y-1/2 text-surface-500 text-lg" />
                    <input
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat new password"
                      className="input-field pl-10"
                    />
                  </div>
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

