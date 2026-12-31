import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import { HiOutlineMail, HiOutlineArrowLeft } from 'react-icons/hi';
import MaViLogo from '../components/common/MaViLogo';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const { resetPassword } = useAuth();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email) return;

    setSubmitting(true);
    try {
      await resetPassword(email);
      setSent(true);
      toast.success('Password reset link sent to your email.');
    } catch (err) {
      const msg = err.message || '';
      if (msg.includes('Error sending recovery email') || err.status === 500) {
        toast.error('Email delivery failed. Please check your Supabase SMTP settings or turn off Custom SMTP in Supabase.');
      } else {
        toast.error(msg || 'Failed to send reset link');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[85vh] flex items-center justify-center px-4 animate-fade-in">
      <div className="w-full max-w-md">
        <div className="erp-card p-7 sm:p-8 shadow-erp-elevated">
          <div className="flex items-center justify-between mb-6">
            <Link
              to="/login"
              className="inline-flex items-center text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              <HiOutlineArrowLeft className="mr-1.5" /> Back to Login
            </Link>
            <MaViLogo size="sm" showWordmark to="/" />
          </div>

          <h2 className="erp-page-title mb-1.5">Reset Password</h2>
          <p className="text-[13px] text-[var(--text-secondary)] mb-6">
            Enter your account email to receive a secure password reset link.
          </p>

          {sent ? (
            <div className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 text-center">
              <HiOutlineMail className="text-3xl text-emerald-600 dark:text-emerald-400 mx-auto mb-2" />
              <p className="text-sm text-emerald-700 dark:text-emerald-300 font-semibold">Check your inbox</p>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                We sent instructions to <span className="text-[var(--text-primary)] font-medium">{email}</span>.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-[13px] font-medium text-[var(--text-secondary)] mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <HiOutlineMail className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] text-lg" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="input-field pl-10"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="btn-primary w-full justify-center"
              >
                {submitting ? 'Sending Link...' : 'Send Reset Link'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
