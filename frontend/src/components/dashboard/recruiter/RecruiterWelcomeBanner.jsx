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
    <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-6 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* Recruiter Information */}
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-blue-50 text-[#1E3A5F] dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200/50 flex items-center gap-1">
              <Building2 className="w-3 h-3 text-[#2563EB]" />
              {company}
            </span>

            {isVerified && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/50 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                Verified Recruiter
              </span>
            )}

            {isPending && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200/50 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" />
                Verification Pending
              </span>
            )}

            {isRejected && (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200/50 flex items-center gap-1">
                <ShieldAlert className="w-3 h-3" />
                Verification Rejected
              </span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-[#172033] dark:text-white tracking-tight">
            Welcome, {displayName}
          </h1>

          <p className="text-xs sm:text-sm text-[#64748B] dark:text-surface-400">
            {jobTitle} at {company} • Real-time recruitment operations and interview evaluations
          </p>
        </div>

        {/* Link to Verification Profile */}
        <div className="shrink-0">
          <Link
            to="/recruiter/onboarding"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold border border-surface-200 dark:border-surface-700 bg-surface-50 dark:bg-surface-800 text-[#172033] dark:text-white hover:bg-surface-100 transition-colors shadow-2xs"
          >
            <span>Verification Profile</span>
            <ExternalLink className="w-3.5 h-3.5 text-[#64748B]" />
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

