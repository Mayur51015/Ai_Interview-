import { Link } from 'react-router-dom';
import { ShieldCheck, ShieldAlert, Building2, ExternalLink, AlertTriangle } from 'lucide-react';

/**
 * RecruiterWelcomeBanner Component
 * Displays recruiter's actual name, verified corporate affiliation,
 * and authentic verification status banner.
 */
export default function RecruiterWelcomeBanner({ user, recruiterProfile }) {
  const displayName =
    user?.name ||
    user?.user_metadata?.name ||
    recruiterProfile?.first_name ||
    user?.email?.split('@')[0] ||
    'Recruiter';

  const company = recruiterProfile?.company_name || 'Corporate Partner';
  const jobTitle = recruiterProfile?.job_title || 'Technical Interviewer';
  const verificationStatus = (recruiterProfile?.verification_status || 'pending').toLowerCase();

  const isVerified = verificationStatus === 'verified';
  const isPending = verificationStatus === 'pending';
  const isRejected = verificationStatus === 'rejected';

  return (
    <div className="glass-card p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Recruiter Information */}
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-[var(--glass-surface-strong)] text-[var(--text-primary)] border border-[var(--glass-border)] flex items-center gap-1">
              <Building2 className="w-3 h-3 text-[var(--text-primary)]" />
              {company}
            </span>

            {isVerified && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                Verified Recruiter
              </span>
            )}

            {isPending && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" />
                Verification Pending
              </span>
            )}

            {isRejected && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30 flex items-center gap-1">
                <ShieldAlert className="w-3 h-3" />
                Verification Rejected
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
            Welcome, {displayName}
          </h1>

          <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
            {jobTitle} at {company} • Real-time recruitment operations and interview evaluations
          </p>
        </div>

        {/* Link to Verification Profile */}
        <div className="shrink-0">
          <Link
            to="/recruiter/onboarding"
            className="glass-button px-4 py-2 text-xs font-semibold"
          >
            <span>Verification Profile</span>
            <ExternalLink className="w-3.5 h-3.5 text-[var(--text-muted)]" />
          </Link>
        </div>
      </div>

      {/* Unverified Recruiter Restriction Warning Banner */}
      {!isVerified && (
        <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
            <p className="font-bold">
              {isPending
                ? 'Corporate Verification Under Administrative Review'
                : 'Recruiter Verification Incomplete'}
            </p>
            <p className="mt-0.5 text-amber-800 dark:text-amber-300">
              {isPending
                ? 'Your company credentials and work identity are awaiting admin confirmation. Live interview dispatch, online status, and candidate dossier inspection will unlock once verified.'
                : 'Please complete your corporate onboarding and submit credentials to access live interview candidate matching.'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

