import { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { RiRobot2Fill } from 'react-icons/ri';
import { FcGoogle } from 'react-icons/fc';
import toast from 'react-hot-toast';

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

      // If user came from a specific deep link (that is not the generic /dashboard)
      const previousPath = location.state?.from?.pathname;
      if (previousPath && previousPath !== '/dashboard' && !previousPath.includes('/login')) {
        navigate(previousPath, { replace: true });
        return;
      }

      // Role-based destination determined strictly by server record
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
        // Default FRESHER destination
        navigate('/fresher/dashboard', { replace: true });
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
      <div className="w-full max-w-md relative">
        <div className="glass-card p-8 sm:p-10 shadow-xl border border-surface-200 dark:border-surface-800 rounded-2xl bg-white dark:bg-surface-900">
          
          {/* Header */}
          <div className="text-center mb-8">
            <div className="w-14 h-14 rounded-2xl bg-primary-600 flex items-center justify-center mx-auto mb-4 shadow-sm text-white">
              <RiRobot2Fill className="text-2xl" />
            </div>
            <h1 className="text-2xl font-display font-bold text-surface-900 dark:text-white">
              Welcome back to MaVi
            </h1>
            <p className="text-surface-500 dark:text-surface-400 text-sm mt-1">
              Sign in to continue to your account.
            </p>
          </div>

          {/* Google OAuth */}
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={googleLoading || loading}
            className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-xl border border-surface-300 dark:border-surface-700 bg-surface-50 dark:bg-surface-800 hover:bg-surface-100 dark:hover:bg-surface-700 text-surface-900 dark:text-white text-sm font-medium transition-colors mb-5"
          >
            <FcGoogle className="text-lg" />
            {googleLoading ? 'Redirecting to Google...' : 'Continue with Google'}
          </button>

          <div className="relative flex items-center justify-center mb-5">
            <div className="border-t border-surface-200 dark:border-surface-800 w-full" />
            <span className="bg-white dark:bg-surface-900 px-3 text-xs text-surface-400 uppercase font-medium">Or</span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1.5">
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
                <label htmlFor="login-password" className="block text-sm font-medium text-surface-700 dark:text-surface-300">
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs text-primary-600 dark:text-primary-400 hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <input
                id="login-password"
                type="password"
                className="input-field"
                placeholder="Enter your password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required
              />
            </div>

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="btn-primary w-full py-3 text-base mt-2"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Signing in...
                </span>
              ) : (
                'Sign In'
              )}
            </button>
          </form>

          <div className="mt-8 pt-6 border-t border-surface-200 dark:border-surface-800 text-center">
            <p className="text-sm text-surface-500 dark:text-surface-400">
              Don&apos;t have an account?{' '}
              <Link to="/register" className="text-primary-600 dark:text-primary-400 font-semibold hover:underline">
                Create an account
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
