import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { RiBriefcase4Line, RiGraduationCapLine, RiCheckLine, RiShieldCheckLine } from 'react-icons/ri';
import { FcGoogle } from 'react-icons/fc';
import toast from 'react-hot-toast';
import PasswordInput from '../components/common/PasswordInput';
import MaViLogo from '../components/common/MaViLogo';

export default function RegisterPage() {
  const { register, loginWithGoogle } = useAuth();
  const navigate = useNavigate();

  // Role selector: 'fresher' | 'recruiter'
  const [selectedRole, setSelectedRole] = useState('fresher');

  // Fresher form fields
  const [fresherForm, setFresherForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    phone: '',
    college: '',
    graduationYear: '',
    skills: '',
  });

  // Recruiter form fields
  const [recruiterForm, setRecruiterForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    companyName: '',
    jobTitle: '',
    experienceYears: '2',
    expertise: '',
    linkedinUrl: '',
  });

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleFresherSubmit = async (e) => {
    e.preventDefault();
    if (fresherForm.password !== fresherForm.confirmPassword) {
      return toast.error('Passwords do not match');
    }
    if (fresherForm.password.length < 6) {
      return toast.error('Password must be at least 6 characters');
    }

    setLoading(true);
    try {
      const skillsArray = fresherForm.skills
        ? fresherForm.skills.split(',').map((s) => s.trim()).filter(Boolean)
        : [];

      const result = await register(fresherForm.name, fresherForm.email, fresherForm.password, {
        role: 'fresher',
        phone: fresherForm.phone,
        college: fresherForm.college,
        graduation_year: fresherForm.graduationYear,
        skills: skillsArray,
      });

      if (result?.user && !result?.session) {
        toast.success('Registration successful! Please check your email to verify your account.');
        navigate('/verify-email');
      } else {
        toast.success('Account created! Welcome to MaVi AI 🎉');
        navigate('/fresher/dashboard', { replace: true });
      }
    } catch (err) {
      toast.error(err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRecruiterSubmit = async (e) => {
    e.preventDefault();
    if (recruiterForm.password !== recruiterForm.confirmPassword) {
      return toast.error('Passwords do not match');
    }
    if (recruiterForm.password.length < 6) {
      return toast.error('Password must be at least 6 characters');
    }
    if (!recruiterForm.companyName.trim()) {
      return toast.error('Company name is required');
    }
    if (!recruiterForm.jobTitle.trim()) {
      return toast.error('Job title is required');
    }

    setLoading(true);
    try {
      const expertiseArray = recruiterForm.expertise
        ? recruiterForm.expertise.split(',').map((s) => s.trim()).filter(Boolean)
        : [];

      const result = await register(recruiterForm.name, recruiterForm.email, recruiterForm.password, {
        role: 'recruiter',
        company_name: recruiterForm.companyName.trim(),
        job_title: recruiterForm.jobTitle.trim(),
        years_of_experience: recruiterForm.experienceYears,
        skills: expertiseArray,
        linkedin_url: recruiterForm.linkedinUrl.trim(),
      });

      if (result?.user && !result?.session) {
        toast.success('Recruiter application submitted! Please verify your email.');
        navigate('/verify-email');
      } else {
        toast.success('Application submitted! Our team will review your credentials.');
        navigate('/recruiter/pending', { replace: true });
      }
    } catch (err) {
      toast.error(err.message || 'Recruiter registration failed');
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
        toast.error('Google signup is not enabled in Supabase yet. Please sign up with Email & Password or enable Google in Supabase Providers.');
      } else {
        toast.error(msg || 'Google sign in failed');
      }
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-2xl relative">
        <div className="glass-card p-6 sm:p-10 shadow-xl border border-surface-200 dark:border-surface-800 rounded-2xl bg-white dark:bg-surface-900">
          
          {/* Header */}
          <div className="text-center mb-8">
            <div className="flex justify-center mb-4">
              <MaViLogo size="lg" showWordmark={false} to="/" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-bold text-surface-900 dark:text-white">
              Create your MaVi account
            </h1>
            <p className="text-surface-500 dark:text-surface-400 text-sm mt-1.5">
              Choose how you want to use the platform.
            </p>
          </div>

          {/* Role Selection Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
            
            {/* Card 1: Fresher */}
            <button
              type="button"
              onClick={() => setSelectedRole('fresher')}
              className={`p-5 rounded-xl border text-left transition-all duration-200 relative ${
                selectedRole === 'fresher'
                  ? 'border-primary-600 ring-2 ring-primary-500/20 bg-primary-50/50 dark:bg-primary-950/20'
                  : 'border-surface-200 dark:border-surface-800 hover:border-surface-300 dark:hover:border-surface-700 bg-white dark:bg-surface-900/50'
              }`}
            >
              <div className="flex items-start justify-between mb-3">
                <div className={`p-2.5 rounded-lg ${
                  selectedRole === 'fresher'
                    ? 'bg-primary-600 text-white'
                    : 'bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-400'
                }`}>
                  <RiGraduationCapLine className="text-xl" />
                </div>
                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                  Self registration
                </span>
              </div>
              <h3 className="font-semibold text-base text-surface-900 dark:text-white flex items-center gap-1.5">
                I'm a Fresher
                {selectedRole === 'fresher' && <RiCheckLine className="text-primary-600 dark:text-primary-400 text-lg" />}
              </h3>
              <p className="text-xs text-surface-500 dark:text-surface-400 mt-1 leading-relaxed">
                Practice AI interviews, analyze resumes and connect with recruiters.
              </p>
            </button>

            {/* Card 2: Recruiter */}
            <button
              type="button"
              onClick={() => setSelectedRole('recruiter')}
              className={`p-5 rounded-xl border text-left transition-all duration-200 relative ${
                selectedRole === 'recruiter'
                  ? 'border-primary-600 ring-2 ring-primary-500/20 bg-primary-50/50 dark:bg-primary-950/20'
                  : 'border-surface-200 dark:border-surface-800 hover:border-surface-300 dark:hover:border-surface-700 bg-white dark:bg-surface-900/50'
              }`}
            >
              <div className="flex items-start justify-between mb-3">
                <div className={`p-2.5 rounded-lg ${
                  selectedRole === 'recruiter'
                    ? 'bg-primary-600 text-white'
                    : 'bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-400'
                }`}>
                  <RiBriefcase4Line className="text-xl" />
                </div>
                <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                  Verification required
                </span>
              </div>
              <h3 className="font-semibold text-base text-surface-900 dark:text-white flex items-center gap-1.5">
                I'm a Recruiter
                {selectedRole === 'recruiter' && <RiCheckLine className="text-primary-600 dark:text-primary-400 text-lg" />}
              </h3>
              <p className="text-xs text-surface-500 dark:text-surface-400 mt-1 leading-relaxed">
                Conduct interviews, review candidates and provide feedback.
              </p>
            </button>
          </div>

          {/* Google OAuth (only for fresher self-registration) */}
          {selectedRole === 'fresher' && (
            <>
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={googleLoading || loading}
                className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-xl border border-surface-300 dark:border-surface-700 bg-surface-50 dark:bg-surface-800 hover:bg-surface-100 dark:hover:bg-surface-700 text-surface-900 dark:text-white text-sm font-medium transition-colors mb-5"
              >
                <FcGoogle className="text-lg" />
                {googleLoading ? 'Connecting to Google...' : 'Sign up with Google'}
              </button>

              <div className="relative flex items-center justify-center mb-6">
                <div className="border-t border-surface-200 dark:border-surface-800 w-full" />
                <span className="bg-white dark:bg-surface-900 px-3 text-xs text-surface-400 uppercase font-medium">Or</span>
              </div>
            </>
          )}

          {/* Form: Fresher Registration */}
          {selectedRole === 'fresher' && (
            <form onSubmit={handleFresherSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    className="input-field"
                    placeholder="e.g. Alex Sharma"
                    value={fresherForm.name}
                    onChange={(e) => setFresherForm({ ...fresherForm, name: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                    Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    className="input-field"
                    placeholder="you@example.com"
                    value={fresherForm.email}
                    onChange={(e) => setFresherForm({ ...fresherForm, email: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="fresher-password" className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                    Password *
                  </label>
                  <PasswordInput
                    id="fresher-password"
                    required
                    minLength={6}
                    placeholder="Min 6 characters"
                    value={fresherForm.password}
                    onChange={(e) => setFresherForm({ ...fresherForm, password: e.target.value })}
                    autoComplete="new-password"
                  />
                </div>
                <div>
                  <label htmlFor="fresher-confirm-password" className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                    Confirm Password *
                  </label>
                  <PasswordInput
                    id="fresher-confirm-password"
                    required
                    minLength={6}
                    placeholder="Confirm password"
                    value={fresherForm.confirmPassword}
                    onChange={(e) => setFresherForm({ ...fresherForm, confirmPassword: e.target.value })}
                    autoComplete="new-password"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                    Phone Number (Optional)
                  </label>
                  <input
                    type="tel"
                    className="input-field"
                    placeholder="+91 9876543210"
                    value={fresherForm.phone}
                    onChange={(e) => setFresherForm({ ...fresherForm, phone: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                    College / University
                  </label>
                  <input
                    type="text"
                    className="input-field"
                    placeholder="e.g. Stanford University"
                    value={fresherForm.college}
                    onChange={(e) => setFresherForm({ ...fresherForm, college: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                    Graduation Year
                  </label>
                  <input
                    type="text"
                    className="input-field"
                    placeholder="e.g. 2026"
                    value={fresherForm.graduationYear}
                    onChange={(e) => setFresherForm({ ...fresherForm, graduationYear: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                  Primary Skills (Comma-separated)
                </label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="e.g. React, Node.js, Python, SQL"
                  value={fresherForm.skills}
                  onChange={(e) => setFresherForm({ ...fresherForm, skills: e.target.value })}
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn-primary w-full py-3 text-base mt-3"
              >
                {loading ? 'Creating Fresher Account...' : 'Sign Up as Fresher'}
              </button>
            </form>
          )}

          {/* Form: Recruiter Registration */}
          {selectedRole === 'recruiter' && (
            <form onSubmit={handleRecruiterSubmit} className="space-y-4">
              <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/40 text-amber-800 dark:text-amber-300 text-xs flex items-start gap-2.5 mb-2">
                <RiShieldCheckLine className="text-base flex-shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <span>
                  <strong>Recruiter Verification:</strong> All recruiter accounts undergo administrative credential review to protect candidates and maintain interview authenticity.
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    className="input-field"
                    placeholder="e.g. Sarah Jenkins"
                    value={recruiterForm.name}
                    onChange={(e) => setRecruiterForm({ ...recruiterForm, name: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                    Work Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    className="input-field"
                    placeholder="sarah@company.com"
                    value={recruiterForm.email}
                    onChange={(e) => setRecruiterForm({ ...recruiterForm, email: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="recruiter-password" className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                    Password *
                  </label>
                  <PasswordInput
                    id="recruiter-password"
                    required
                    minLength={6}
                    placeholder="Min 6 characters"
                    value={recruiterForm.password}
                    onChange={(e) => setRecruiterForm({ ...recruiterForm, password: e.target.value })}
                    autoComplete="new-password"
                  />
                </div>
                <div>
                  <label htmlFor="recruiter-confirm-password" className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                    Confirm Password *
                  </label>
                  <PasswordInput
                    id="recruiter-confirm-password"
                    required
                    minLength={6}
                    placeholder="Confirm password"
                    value={recruiterForm.confirmPassword}
                    onChange={(e) => setRecruiterForm({ ...recruiterForm, confirmPassword: e.target.value })}
                    autoComplete="new-password"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                    Company Name *
                  </label>
                  <input
                    type="text"
                    required
                    className="input-field"
                    placeholder="e.g. Meta, Stripe"
                    value={recruiterForm.companyName}
                    onChange={(e) => setRecruiterForm({ ...recruiterForm, companyName: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                    Job Title / Designation *
                  </label>
                  <input
                    type="text"
                    required
                    className="input-field"
                    placeholder="e.g. Lead Technical Recruiter"
                    value={recruiterForm.jobTitle}
                    onChange={(e) => setRecruiterForm({ ...recruiterForm, jobTitle: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                    Experience (Years) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="40"
                    required
                    className="input-field"
                    value={recruiterForm.experienceYears}
                    onChange={(e) => setRecruiterForm({ ...recruiterForm, experienceYears: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                  Areas of Expertise / Hiring Focus (Comma-separated)
                </label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="e.g. Full Stack, System Design, Machine Learning"
                  value={recruiterForm.expertise}
                  onChange={(e) => setRecruiterForm({ ...recruiterForm, expertise: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                  LinkedIn Profile URL (Optional)
                </label>
                <input
                  type="url"
                  className="input-field"
                  placeholder="https://linkedin.com/in/username"
                  value={recruiterForm.linkedinUrl}
                  onChange={(e) => setRecruiterForm({ ...recruiterForm, linkedinUrl: e.target.value })}
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn-primary w-full py-3 text-base mt-3 bg-amber-600 hover:bg-amber-700 text-white"
              >
                {loading ? 'Submitting Recruiter Application...' : 'Submit Recruiter Application'}
              </button>
            </form>
          )}

          {/* Footer note */}
          <div className="mt-8 pt-6 border-t border-surface-200 dark:border-surface-800 text-center">
            <p className="text-sm text-surface-500 dark:text-surface-400">
              Already have an account?{' '}
              <Link to="/login" className="text-primary-600 dark:text-primary-400 font-semibold hover:underline">
                Sign in
              </Link>
            </p>
          </div>

        </div>
      </div>
    </div>
  );
}
