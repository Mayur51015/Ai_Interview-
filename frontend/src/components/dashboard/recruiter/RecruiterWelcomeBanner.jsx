import { Link } from 'react-router-dom';
import { ShieldCheck, ShieldAlert, Building2, ExternalLink, AlertTriangle } from 'lucide-react';

/**
 * RecruiterWelcomeBanner Component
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
    <div className="erp-card p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="badge-neutral">
              <Building2 className="w-3 h-3" />
              {company}
            </span>

            {isVerified && (
              <span className="badge-success">
                <ShieldCheck className="w-3 h-3" />
                Verified Recruiter
              </span>
            )}

            {isPending && (
              <span className="badge-warning">
                <AlertTriangle className="w-3 h-3" />
                Verification Pending
              </span>
            )}

            {isRejected && (
              <span className="badge-danger">
                <ShieldAlert className="w-3 h-3" />
                Verification Rejected
              </span>
            )}
          </div>

          <h2 className="erp-section-title pt-0.5">
            Welcome, {displayName}
          </h2>

          <p className="text-[13px] text-[var(--text-secondary)]">
            {jobTitle} at {company} · Recruitment operations and candidate evaluations
          </p>
        </div>

        <div className="shrink-0">
          <Link
            to="/recruiter/onboarding"
            className="btn-secondary px-3.5 py-2 text-xs font-medium"
          >
            <span>Verification Profile</span>
            <ExternalLink className="w-3.5 h-3.5 text-[var(--text-muted)]" />
          </Link>
        </div>
      </div>

      {!isVerified && (
        <div className="p-3.5 rounded-lg border border-amber-200 dark:border-amber-800/50 bg-amber-50 dark:bg-amber-950/30 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
            <p className="font-semibold">
              {isPending
                ? 'Corporate Verification Under Administrative Review'
                : 'Recruiter Verification Incomplete'}
            </p>
            <p className="mt-0.5 text-amber-800 dark:text-amber-300">
              {isPending
                ? 'Your company credentials are awaiting admin confirmation. Live interview dispatch and online availability unlock once verified.'
                : 'Please complete your corporate onboarding to access live interview candidate matching.'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
