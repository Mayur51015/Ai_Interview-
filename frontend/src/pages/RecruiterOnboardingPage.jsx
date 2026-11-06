import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from '../api/axios';
import toast from 'react-hot-toast';
import { HiOutlineBriefcase, HiOutlineCheckCircle, HiOutlineClock } from 'react-icons/hi';

const CATEGORIES = [
  'Frontend Engineering',
  'Backend Engineering',
  'Full Stack Development',
  'System Design',
  'DevOps & Cloud',
  'Data Science & AI',
  'Mobile (iOS/Android)',
  'HR & Behavioral',
];

export default function RecruiterOnboardingPage() {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [existingProfile, setExistingProfile] = useState(null);
  const [form, setForm] = useState({
    companyName: '',
    jobTitle: '',
    experienceYears: 3,
    linkedinUrl: '',
    bio: '',
    categories: ['Frontend Engineering'],
  });

  useEffect(() => {
    async function fetchStatus() {
      try {
        const res = await axios.get('/recruiter/profile');
        if (res.data?.data?.profile) {
          setExistingProfile(res.data.data.profile);
          const p = res.data.data.profile;
          setForm((prev) => ({
            ...prev,
            companyName: p.company_name || '',
            jobTitle: p.job_title || '',
            experienceYears: p.experience_years || 3,
            linkedinUrl: p.linkedin_url || '',
            bio: p.bio || '',
            categories: p.skills?.map((s) => s.category) || ['Frontend Engineering'],
          }));
        }
      } catch {
        // No existing profile yet
      }
    }
    fetchStatus();
  }, []);

  const handleCategoryToggle = (cat) => {
    setForm((prev) => {
      const exists = prev.categories.includes(cat);
      if (exists && prev.categories.length === 1) return prev;
      return {
        ...prev,
        categories: exists ? prev.categories.filter((c) => c !== cat) : [...prev.categories, cat],
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.companyName || !form.jobTitle || !form.linkedinUrl) {
      toast.error('Please fill in all required fields.');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        companyName: form.companyName.trim(),
        jobTitle: form.jobTitle.trim(),
        experienceYears: Number(form.experienceYears),
        linkedinUrl: form.linkedinUrl.trim(),
        bio: form.bio.trim(),
        skills: form.categories.map((c) => ({ name: c, category: c })),
      };

      const res = await axios.post('/recruiter/apply', payload);
      toast.success(res.data?.message || 'Application submitted successfully!');
      setExistingProfile({
        ...form,
        company_name: form.companyName,
        job_title: form.jobTitle,
        verification_status: 'pending',
      });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit recruiter application.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-10">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-surface-900 dark:text-surface-100 flex items-center gap-3">
          <HiOutlineBriefcase className="text-primary-600" />
          Recruiter & Interviewer Verification
        </h1>
        <p className="text-surface-500 dark:text-surface-400 mt-2">
          Join the MaVi verified recruiter network to conduct on-demand live mock interviews and guide aspiring engineers.
        </p>
      </div>

      {existingProfile && (
        <div
          className={`mb-8 p-5 rounded-2xl border flex items-start gap-4 ${
            existingProfile.verification_status === 'verified'
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : existingProfile.verification_status === 'rejected'
              ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-800 dark:text-red-300'
              : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300'
          }`}
        >
          {existingProfile.verification_status === 'verified' ? (
            <HiOutlineCheckCircle className="text-2xl shrink-0 mt-0.5" />
          ) : (
            <HiOutlineClock className="text-2xl shrink-0 mt-0.5" />
          )}
          <div>
            <h3 className="font-semibold text-base">
              Verification Status: <span className="uppercase tracking-wider text-xs px-2 py-0.5 rounded-full font-bold bg-white/60 dark:bg-black/30 ml-2">{existingProfile.verification_status}</span>
            </h3>
            <p className="text-sm mt-1">
              {existingProfile.verification_status === 'verified'
                ? 'Your professional credentials are fully verified. You are eligible to receive and conduct live interview requests.'
                : existingProfile.verification_status === 'rejected'
                ? `Your application was not approved. Reason: ${existingProfile.rejection_reason || 'Insufficient professional credentials.'}. You may update your information below.`
                : 'Your application is currently under administrative review. Once verified, you will be able to toggle your availability to ONLINE.'}
            </p>
            {existingProfile.verification_status === 'verified' && (
              <button
                onClick={() => navigate('/dashboard')}
                className="mt-3 px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-medium transition-colors"
              >
                Go to Recruiter Dashboard
              </button>
            )}
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-6 sm:p-8 shadow-sm">
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                Current Company Name <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Google, Microsoft, Startup Inc."
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-surface-300 dark:border-surface-700 bg-surface-50 dark:bg-surface-800 text-surface-900 dark:text-surface-100 focus:ring-2 focus:ring-primary-500 outline-none text-sm transition-all"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                Current Job Title <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Senior Software Engineer, Tech Lead, Technical Recruiter"
                value={form.jobTitle}
                onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-surface-300 dark:border-surface-700 bg-surface-50 dark:bg-surface-800 text-surface-900 dark:text-surface-100 focus:ring-2 focus:ring-primary-500 outline-none text-sm transition-all"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                Years of Professional Experience <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                min="0"
                max="50"
                required
                value={form.experienceYears}
                onChange={(e) => setForm({ ...form, experienceYears: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-surface-300 dark:border-surface-700 bg-surface-50 dark:bg-surface-800 text-surface-900 dark:text-surface-100 focus:ring-2 focus:ring-primary-500 outline-none text-sm transition-all"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
                LinkedIn Profile URL <span className="text-red-500">*</span>
              </label>
              <input
                type="url"
                required
                placeholder="https://linkedin.com/in/yourprofile"
                value={form.linkedinUrl}
                onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl border border-surface-300 dark:border-surface-700 bg-surface-50 dark:bg-surface-800 text-surface-900 dark:text-surface-100 focus:ring-2 focus:ring-primary-500 outline-none text-sm transition-all"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-1">
              Professional Bio & Interviewing Philosophy
            </label>
            <textarea
              rows="3"
              placeholder="Tell candidates and administrators about your domain expertise, interview style, and areas you specialize in evaluating..."
              value={form.bio}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
              className="w-full px-4 py-2.5 rounded-xl border border-surface-300 dark:border-surface-700 bg-surface-50 dark:bg-surface-800 text-surface-900 dark:text-surface-100 focus:ring-2 focus:ring-primary-500 outline-none text-sm transition-all"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 mb-2">
              Interview Categories You Are Comfortable Conducting (Select all that apply)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {CATEGORIES.map((cat) => {
                const selected = form.categories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => handleCategoryToggle(cat)}
                    className={`px-3 py-2 rounded-xl text-xs font-medium text-left border transition-all ${
                      selected
                        ? 'bg-primary-50 dark:bg-primary-950/50 border-primary-500 text-primary-700 dark:text-primary-300 font-semibold shadow-sm'
                        : 'bg-surface-50 dark:bg-surface-800 border-surface-200 dark:border-surface-700 text-surface-600 dark:text-surface-400 hover:border-surface-400'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-surface-200 dark:border-surface-800 flex items-center justify-between">
            <span className="text-xs text-surface-400">
              Your application will be securely reviewed by MaVi administrators.
            </span>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2.5 bg-primary-600 hover:bg-primary-700 disabled:opacity-60 text-white rounded-xl text-sm font-medium transition-all shadow-sm flex items-center gap-2"
            >
              {loading ? 'Submitting...' : existingProfile ? 'Update Application' : 'Submit Application'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
