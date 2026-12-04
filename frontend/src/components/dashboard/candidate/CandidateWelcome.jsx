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
      ? { label: 'Technical Track', class: 'bg-[var(--glass-hover)] text-[var(--text-primary)] border-[var(--glass-border-strong)]' }
      : track === 'NON_TECHNICAL'
      ? { label: 'Non-Technical Track', class: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25' }
      : { label: 'General Candidate', class: 'bg-[var(--glass-surface-strong)] text-[var(--text-secondary)] border-[var(--glass-border)]' };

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
    <div className="glass-card p-6 sm:p-7">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        {/* Left: Greeting & Role Information */}
        <div className="space-y-2 min-w-0 max-w-2xl">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-[var(--glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border-strong)] flex items-center gap-1">
              <Shield className="w-3 h-3 text-[var(--text-primary)]" />
              Candidate Workspace
            </span>
            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${trackBadge.class}`}>
              {trackBadge.label}
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
              {experienceBadge}
            </span>
            {displayStatus && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[var(--glass-surface-strong)] text-[var(--text-secondary)] border border-[var(--glass-border)]">
                {displayStatus}
              </span>
            )}
            <span className="text-xs text-[var(--text-muted)]">
              Target: <strong className="text-[var(--text-primary)] font-semibold">{targetRole}</strong>
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
            Welcome back, {displayName}
          </h1>

          <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
            {personalizedSubtitle}
          </p>

          <div className="pt-2 flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={onStartClick}
              className="btn-primary px-5 py-2.5 rounded-xl font-semibold text-xs active:scale-95"
            >
              <Sparkles className="w-4 h-4" />
              <span>Start Interview Preparation</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <Link
              to="/profile"
              className="glass-button px-4 py-2.5 rounded-xl font-semibold text-xs"
            >
              <UserCheck className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <span>View Profile</span>
            </Link>

            <Link
              to="/onboarding"
              className="btn-ghost px-3 py-2.5 rounded-xl font-semibold text-xs text-[var(--text-primary)]"
            >
              <span>Update Career Preferences</span>
            </Link>
          </div>
        </div>

        {/* Right: Real Profile Completion Indicator */}
        <div className="lg:w-72 glass-surface-subtle rounded-xl p-4.5 space-y-3 shrink-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[var(--text-primary)]">
              Profile Completeness
            </span>
            <span className="text-xs font-mono font-bold text-[var(--text-primary)]">
              {completionPercentage}%
            </span>
          </div>

          <div className="w-full h-2 bg-[var(--glass-hover)] rounded-full overflow-hidden border border-[var(--glass-border)]">
            <div
              className="h-full bg-[var(--btn-primary-bg)] rounded-full transition-all duration-500 ease-out"
              style={{ width: `${completionPercentage}%` }}
            />
          </div>

          <p className="text-[11px] text-[var(--text-secondary)] leading-normal">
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

