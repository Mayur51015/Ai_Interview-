import { Link } from 'react-router-dom';
import { UserCheck, Sparkles, ArrowRight, Shield } from 'lucide-react';

/**
 * CandidateWelcome Component
 * Displays candidate's actual name, real profile completion,
 * contextual greeting, and clear primary call-to-action.
 */
export default function CandidateWelcome({ user, profile, onStartClick }) {
  const displayName =
    user?.name ||
    user?.user_metadata?.name ||
    profile?.user?.name ||
    user?.email?.split('@')[0] ||
    'Candidate';

  const headline =
    profile?.headline ||
    user?.headline ||
    user?.role ||
    'Aspiring Software Engineer';

  // Calculate profile completion strictly from actual profile data fields
  const fields = [
    Boolean(displayName && displayName !== 'Candidate'),
    Boolean(user?.email),
    Boolean(profile?.headline || user?.headline),
    Boolean(profile?.bio),
    Boolean(user?.avatar || user?.avatarUrl || profile?.avatarUrl),
    Boolean(Array.isArray(profile?.skills) && profile.skills.length > 0),
    Boolean(Array.isArray(profile?.education) && profile.education.length > 0),
    Boolean(Array.isArray(profile?.projects) && profile.projects.length > 0),
  ];

  const completedCount = fields.filter(Boolean).length;
  const completionPercentage = Math.round((completedCount / fields.length) * 100);

  const track = profile?.careerTrack || user?.careerTrack || 'UNSPECIFIED';
  const experienceLevel = profile?.experienceLevel || user?.experienceLevel || 'UNSPECIFIED';
  const targetRole = profile?.targetRole || user?.targetRole || headline;
  const currentStatus = profile?.currentStatus || user?.currentStatus || '';

  const STATUS_DISPLAY_LABELS = {
    STUDENT_GRADUATE: 'Student / College Graduate',
    ACTIVELY_INTERVIEWING: 'Actively Interviewing / Job Seeker',
    EMPLOYED_SEEKING_GROWTH: 'Employed / Seeking Career Growth',
    CAREER_TRANSITION: 'Career Transition / Changing Specialization',
    FREELANCE_CONSULTANT: 'Freelance / Independent Consultant',
    OTHER: 'Other',
  };
  const displayStatus = STATUS_DISPLAY_LABELS[currentStatus] || currentStatus;

  const trackBadge =
    track === 'TECHNICAL'
      ? { label: 'Technical Track', class: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800' }
      : track === 'NON_TECHNICAL'
      ? { label: 'Non-Technical Track', class: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800' }
      : { label: 'General Candidate', class: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700' };

  const experienceBadge =
    experienceLevel === 'FRESHER'
      ? 'Fresher (0-1 yr)'
      : experienceLevel === 'ENTRY_LEVEL'
      ? 'Entry-Level (1-3 yrs)'
      : experienceLevel === 'EXPERIENCED'
      ? 'Mid-Level (3-5 yrs)'
      : experienceLevel === 'SENIOR'
      ? 'Senior Professional (5-8 yrs)'
      : experienceLevel === 'LEADERSHIP'
      ? 'Lead / Principal / Executive (8+ yrs)'
      : 'Unspecified Tier';

  const personalizedSubtitle =
    track === 'TECHNICAL'
      ? 'Practice role-tailored technical coding, system architecture, and framework mock interviews, optimize your engineering ATS score, and benchmark your readiness.'
      : track === 'NON_TECHNICAL'
      ? 'Practice commercial, operational, and STAR behavioral scenarios, master stakeholder negotiations, optimize your executive resume, and benchmark your readiness.'
      : 'Practice AI-driven technical and behavioral mock interviews, optimize your resume ATS score, and benchmark your interview readiness.';

  return (
    <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-6 sm:p-7 shadow-xs">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        {/* Left: Greeting & Role Information */}
        <div className="space-y-2 min-w-0 max-w-2xl">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-primary-50 text-[#1E3A5F] dark:bg-primary-950/60 dark:text-primary-300 border border-primary-200/50 flex items-center gap-1">
              <Shield className="w-3 h-3 text-[#2563EB]" />
              Candidate Workspace
            </span>
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${trackBadge.class}`}>
              {trackBadge.label}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              {experienceBadge}
            </span>
            {displayStatus && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                {displayStatus}
              </span>
            )}
            <span className="text-xs text-[#64748B] dark:text-surface-400">
              Target: <strong className="text-[#172033] dark:text-white font-semibold">{targetRole}</strong>
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-[#172033] dark:text-white tracking-tight">
            Welcome back, {displayName}
          </h1>

          <p className="text-xs sm:text-sm text-[#64748B] dark:text-surface-400 leading-relaxed">
            {personalizedSubtitle}
          </p>

          <div className="pt-2 flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={onStartClick}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-xs bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-all shadow-xs active:scale-95"
            >
              <Sparkles className="w-4 h-4" />
              <span>Start Interview Preparation</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <Link
              to="/profile"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl font-semibold text-xs border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-[#172033] dark:text-surface-200 hover:bg-surface-50 dark:hover:bg-surface-700 transition-colors shadow-2xs"
            >
              <UserCheck className="w-3.5 h-3.5 text-[#64748B]" />
              <span>View Profile</span>
            </Link>

            <Link
              to="/onboarding"
              className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl font-semibold text-xs text-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-950/50 transition-colors"
            >
              <span>Update Career Preferences</span>
            </Link>
          </div>
        </div>

        {/* Right: Real Profile Completion Indicator */}
        <div className="lg:w-72 bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700/80 rounded-xl p-4.5 space-y-3 shrink-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#172033] dark:text-white">
              Profile Completeness
            </span>
            <span className="text-xs font-mono font-bold text-[#2563EB] dark:text-blue-400">
              {completionPercentage}%
            </span>
          </div>

          <div className="w-full h-2 bg-surface-200 dark:bg-surface-700 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#2563EB] rounded-full transition-all duration-500 ease-out"
              style={{ width: `${completionPercentage}%` }}
            />
          </div>

          <p className="text-[11px] text-[#64748B] dark:text-surface-400 leading-normal">
            {completionPercentage >= 80 ? (
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                Strong profile! Ready for recruiter matching.
              </span>
            ) : (
              <span>
                Complete bio, skills, and projects to improve your visibility to verified recruiters.
              </span>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}

