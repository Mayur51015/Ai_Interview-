import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { ShieldAlert, Check, X, ArrowRight, ExternalLink, Building2, User, Loader2 } from 'lucide-react';
import { adminAPI } from '../../../api';

/**
 * AdminRecruiterQueue Component
 * Displays a compact queue of pending recruiter applications requiring governance approval.
 * Actions record acting Admin identity and persist audit logs on the backend.
 */
export default function AdminRecruiterQueue({ recruiters = [], loading = false, onDecisionSubmitted }) {
  const [actionLoading, setActionLoading] = useState(null);

  const handleDecision = async (userId, decision) => {
    let rejectionReason = null;
    if (decision === 'rejected') {
      rejectionReason = window.prompt('Please provide a decision rationale for rejecting this recruiter application:');
      if (!rejectionReason || !rejectionReason.trim()) {
        toast.error('Rejection reason is required.');
        return;
      }
    }

    setActionLoading(userId);
    try {
      const res = await adminAPI.verifyRecruiter(userId, {
        decision,
        rejectionReason,
      });
      toast.success(res.data?.message || `Recruiter application ${decision}`);
      if (onDecisionSubmitted) onDecisionSubmitted();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Verification decision failed');
    } finally {
      setActionLoading(null);
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return 'Recently';
    try {
      return new Date(dateStr).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return 'Recently';
    }
  };

  return (
    <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-[#172033] dark:text-white tracking-tight">
              Recruiter Verification Queue
            </h2>
            {recruiters.length > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200/50">
                {recruiters.length} Pending
              </span>
            )}
          </div>
          <p className="text-xs text-[#64748B] dark:text-surface-400 mt-0.5">
            Review corporate credentials before granting candidate matching authorization
          </p>
        </div>

        <Link
          to="/admin/recruiters"
          className="text-xs font-semibold text-[#2563EB] dark:text-blue-400 hover:underline flex items-center gap-1"
        >
          <span>Full Queue</span>
          <ArrowRight className="w-3 h-3" />
        </Link>
      </div>

      {loading ? (
        <div className="p-8 text-center text-xs text-[#64748B] flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
          <span>Loading recruiter verification queue...</span>
        </div>
      ) : recruiters.length === 0 ? (
        <div className="p-8 text-center border border-dashed border-surface-200 dark:border-surface-800 rounded-xl space-y-2">
          <div className="w-10 h-10 rounded-xl bg-surface-100 dark:bg-surface-800 text-[#64748B] flex items-center justify-center mx-auto">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <h3 className="text-xs font-bold text-[#172033] dark:text-white">
            Queue Clear — No Pending Applications
          </h3>
          <p className="text-xs text-[#64748B] dark:text-surface-400 max-w-sm mx-auto leading-relaxed">
            All submitted recruiter credential onboarding requests have been reviewed.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-surface-100 dark:divide-surface-800 border border-surface-200 dark:border-surface-800 rounded-xl overflow-hidden">
          {recruiters.slice(0, 5).map((rec) => {
            const displayName =
              `${rec.first_name || ''} ${rec.last_name || ''}`.trim() ||
              rec.email?.split('@')[0] ||
              'Applicant';
            const isProcessing = actionLoading === rec.user_id;

            return (
              <div
                key={rec.id}
                className="p-4 bg-white dark:bg-surface-900 hover:bg-surface-50 dark:hover:bg-surface-800/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-[#2563EB] flex items-center justify-center font-bold shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-[#172033] dark:text-white truncate">
                        {displayName}
                      </span>
                      <span className="px-2 py-0.2 rounded text-[10px] font-semibold bg-blue-50 text-[#1E3A5F] dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200/50 flex items-center gap-1">
                        <Building2 className="w-2.5 h-2.5" />
                        {rec.company_name || 'Organization'}
                      </span>
                    </div>
                    <p className="text-[#64748B] dark:text-surface-400 mt-0.5 truncate">
                      {rec.job_title || 'Interviewer'} • Applied {formatDate(rec.created_at)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                  {rec.linkedin_url && (
                    <a
                      href={rec.linkedin_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 rounded-lg border border-surface-200 dark:border-surface-700 text-[#64748B] hover:text-[#2563EB] transition-colors"
                      title="View LinkedIn Profile"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}

                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => handleDecision(rec.user_id, 'verified')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors"
                  >
                    {isProcessing ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Check className="w-3 h-3" />
                    )}
                    <span>Approve</span>
                  </button>

                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => handleDecision(rec.user_id, 'rejected')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg font-semibold border border-surface-200 dark:border-surface-700 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                  >
                    <X className="w-3 h-3" />
                    <span>Reject</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

