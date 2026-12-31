import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { ShieldAlert, Check, X, ArrowRight, ExternalLink, Building2, User, Loader2 } from 'lucide-react';
import { adminAPI } from '../../../api';

/**
 * AdminRecruiterQueue Component
 * Displays pending recruiter verification requests requiring administrative decision.
 */
export default function AdminRecruiterQueue({ recruiters = [], loading = false, onDecisionSubmitted }) {
  const [actionLoading, setActionLoading] = useState(null);

  const handleDecision = async (userId, decision) => {
    let rejectionReason = null;
    if (decision === 'rejected') {
      rejectionReason = window.prompt('Please provide a reason for rejecting this recruiter application:');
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
    <div className="erp-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="erp-section-title">
              Recruiter Verification Queue
            </h2>
            {recruiters.length > 0 && (
              <span className="badge-warning">
                {recruiters.length} Pending
              </span>
            )}
          </div>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Review corporate credentials before granting candidate matching authorization
          </p>
        </div>

        <Link
          to="/admin/recruiters"
          className="text-xs font-medium text-[var(--accent-primary)] hover:underline flex items-center gap-1 shrink-0"
        >
          <span>Full Queue</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {loading ? (
        <div className="p-8 text-center text-xs text-[var(--text-muted)] flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-primary)]" />
          <span>Loading recruiter verification queue...</span>
        </div>
      ) : recruiters.length === 0 ? (
        <div className="p-7 text-center border border-dashed border-[var(--border-color)] rounded-lg space-y-2 erp-surface-subtle">
          <div className="w-10 h-10 rounded-lg bg-[var(--surface-card)] text-[var(--text-muted)] border border-[var(--border-color)] flex items-center justify-center mx-auto">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
            Queue Clear — No Pending Applications
          </h3>
          <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto">
            All submitted recruiter credential onboarding requests have been reviewed.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-color)] border border-[var(--border-color)] rounded-lg overflow-hidden">
          {recruiters.slice(0, 5).map((rec) => {
            const displayName =
              `${rec.first_name || ''} ${rec.last_name || ''}`.trim() ||
              rec.email?.split('@')[0] ||
              'Applicant';
            const isProcessing = actionLoading === rec.user_id;

            return (
              <div
                key={rec.id}
                className="p-3.5 bg-[var(--surface-card)] hover:bg-[var(--surface-hover)] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[var(--accent-subtle)] border border-[var(--accent-border)] text-[var(--accent-primary)] flex items-center justify-center shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-[var(--text-primary)] truncate">
                        {displayName}
                      </span>
                      <span className="badge-neutral text-[11px]">
                        <Building2 className="w-3 h-3" />
                        {rec.company_name || 'Organization'}
                      </span>
                    </div>
                    <p className="text-[var(--text-muted)] mt-0.5 truncate">
                      {rec.job_title || 'Interviewer'} · Applied {formatDate(rec.created_at)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                  {rec.linkedin_url && (
                    <a
                      href={rec.linkedin_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-secondary p-1.5"
                      title="View LinkedIn Profile"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}

                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={() => handleDecision(rec.user_id, 'verified')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md font-medium bg-emerald-600 hover:bg-emerald-700 text-white transition-colors"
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
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md font-medium border border-red-200 dark:border-red-800/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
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
