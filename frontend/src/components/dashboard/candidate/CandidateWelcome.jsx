import { Link } from 'react-router-dom';
import { UserCheck, ArrowRight, Play, Shield } from 'lucide-react';

/**
 * CandidateWelcome Component
 * Structured learner summary banner with profile completion progress.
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
    'Target role not yet set';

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
    ACTIVELY_INTERVIEWING: 'Actively Interviewing',
    EMPLOYED_SEEKING_GROWTH: 'Employed / Seeking Growth',
    CAREER_TRANSITION: 'Career Transition',
    FREELANCE_CONSULTANT: 'Freelance / Consultant',
    OTHER: 'Other',
  };
  const displayStatus = STATUS_DISPLAY_LABELS[currentStatus] || currentStatus;

  const trackBadge =
    track === 'TECHNICAL'
      ? { label: 'Technical Track', className: 'badge-primary' }
      : track === 'NON_TECHNICAL'
      ? { label: 'Non-Technical Track', className: 'badge-warning' }
      : { label: 'General Track', className: 'badge-neutral' };

  const experienceBadge =
    experienceLevel === 'FRESHER'
      ? 'Fresher (0-1 yr)'
      : experienceLevel === 'ENTRY_LEVEL'
      ? 'Entry-Level (1-3 yrs)'
      : experienceLevel === 'EXPERIENCED'
      ? 'Mid-Level (3-5 yrs)'
      : experienceLevel === 'SENIOR'
      ? 'Senior (5-8 yrs)'
      : experienceLevel === 'LEADERSHIP'
      ? 'Lead / Executive (8+ yrs)'
      : 'Experience Unset';

  const personalizedSubtitle =
    track === 'TECHNICAL'
      ? 'Practice role-tailored technical coding, system architecture, and framework interviews, screen your resume, and track competency progress.'
      : track === 'NON_TECHNICAL'
      ? 'Practice commercial, operational, and STAR behavioral scenarios, prepare stakeholder examples, and review structured scorecards.'
      : 'Practice structured technical and behavioral mock interviews, screen your resume, and track readiness metrics.';

  return (
    <div className="erp-card p-5 sm:p-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2.5 min-w-0 max-w-2xl">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="badge-primary">
              <Shield className="w-3 h-3" />
              Learner Portal
            </span>
            <span className={trackBadge.className}>
              {trackBadge.label}
            </span>
            <span className="badge-success">
              {experienceBadge}
            </span>
            {displayStatus && (
              <span className="badge-neutral">
                {displayStatus}
              </span>
            )}
            <span className="text-xs text-[var(--text-muted)]">
              Target: <strong className="text-[var(--text-primary)] font-semibold">{targetRole}</strong>
            </span>
          </div>

          <h2 className="erp-section-title text-lg sm:text-xl">
            Welcome back, {displayName}
          </h2>

          <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
            {personalizedSubtitle}
          </p>

          <div className="pt-1 flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={onStartClick}
              className="btn-primary px-4 py-2 text-xs font-semibold"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Start Interview Preparation</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <Link
              to="/profile"
              className="btn-secondary px-3.5 py-2 text-xs font-medium"
            >
              <UserCheck className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              <span>View Profile</span>
            </Link>

            <Link
              to="/onboarding"
              className="btn-ghost px-3 py-2 text-xs font-medium text-[var(--accent-primary)]"
            >
              <span>Update Career Preferences</span>
            </Link>
          </div>
        </div>

        <div className="lg:w-72 erp-surface-subtle rounded-lg p-4 space-y-2.5 shrink-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              Profile Completeness
            </span>
            <span className="text-xs font-mono font-semibold text-[var(--accent-primary)] tabular-nums">
              {completionPercentage}%
            </span>
          </div>

          <div className="w-full h-2 bg-[var(--surface-hover)] rounded-full overflow-hidden border border-[var(--border-color)]">
            <div
              className="h-full bg-[var(--accent-primary)] rounded-full transition-all duration-300"
              style={{ width: `${completionPercentage}%` }}
            />
          </div>

          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
            {completionPercentage >= 80
              ? 'Profile ready for recruiter review and personalized interview tuning.'
              : 'Complete bio, skills, education, and project details to improve profile visibility.'}
          </p>
        </div>
      </div>
    </div>
  );
}
