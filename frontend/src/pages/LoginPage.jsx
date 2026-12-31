import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FcGoogle } from 'react-icons/fc';
import toast from 'react-hot-toast';
import PasswordInput from '../components/common/PasswordInput';
import MaViLogo from '../components/common/MaViLogo';

export default function LoginPage() {
  const { login, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const loggedInUser = await login(form.email, form.password);
      toast.success('Welcome back to MaVi!');

      const previousPath = location.state?.from?.pathname;
      if (previousPath && previousPath !== '/dashboard' && !previousPath.includes('/login')) {
        navigate(previousPath, { replace: true });
        return;
      }

      const roles = (loggedInUser?.roles || ['Candidate']).map((r) =>
        typeof r === 'string' ? r.toLowerCase() : ''
      );

      if (roles.includes('admin') || roles.includes('super admin')) {
        navigate('/admin/dashboard', { replace: true });
      } else if (roles.includes('recruiter') || roles.includes('interviewer')) {
        const isVerified =
          loggedInUser?.verificationStatus === 'verified' ||
          loggedInUser?.recruiter?.verification_status === 'verified';

        if (isVerified) {
          navigate('/recruiter/dashboard', { replace: true });
        } else {
          navigate('/recruiter/pending', { replace: true });
        }
      } else {
        navigate('/candidate/dashboard', { replace: true });
      }
    } catch (err) {
      toast.error(err.message || 'Login failed. Please check your credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      const msg = err.message || '';
      if (msg.includes('provider is not enabled') || msg.includes('Unsupported provider')) {
        toast.error('Google login is not enabled in Supabase yet. Please sign in with Email & Password or enable Google in Supabase Providers.');
      } else {
        toast.error(msg || 'Google sign in failed');
      }
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="erp-card p-7 sm:p-9 shadow-erp-elevated">
          {/* Header */}
          <div className="text-center mb-7">
            <div className="flex justify-center mb-3.5">
              <MaViLogo size="lg" showWordmark={false} to="/" />
            </div>
            <h1 className="erp-page-title">
              Sign in to MaVi AI
            </h1>
            <p className="text-[13px] text-[var(--text-secondary)] mt-1">
              Enter your credentials to access your portal workspace.
            </p>
          </div>

          {/* Google OAuth */}
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={googleLoading || loading}
            className="btn-secondary w-full py-2.5 px-4 text-sm font-medium mb-5"
          >
            <FcGoogle className="text-lg" />
            {googleLoading ? 'Redirecting to Google...' : 'Continue with Google'}
          </button>

          <div className="relative flex items-center gap-3 mb-5">
            <div className="border-t border-[var(--border-color)] flex-1" />
            <span className="text-xs text-[var(--text-muted)] uppercase font-medium">Or</span>
            <div className="border-t border-[var(--border-color)] flex-1" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-[13px] font-medium text-[var(--text-secondary)] mb-1.5">
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                className="input-field"
                placeholder="user@example.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-password" className="block text-[13px] font-medium text-[var(--text-secondary)]">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-[var(--accent-primary)] hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <PasswordInput
                id="login-password"
                placeholder="Enter your password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required
                autoComplete="current-password"
              />
            </div>

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="btn-primary w-full py-2.5 text-sm font-semibold mt-1"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  Signing in...
                </span>
              ) : (
                'Sign In'
              )}
            </button>
          </form>

          <div className="mt-7 pt-5 border-t border-[var(--border-color)] text-center">
            <p className="text-[13px] text-[var(--text-secondary)]">
              Don&apos;t have an account?{' '}
              <Link to="/register" className="text-[var(--accent-primary)] font-semibold hover:underline">
                Create an account
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
