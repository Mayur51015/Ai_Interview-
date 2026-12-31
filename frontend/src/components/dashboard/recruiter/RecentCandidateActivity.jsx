import { Link } from 'react-router-dom';
import { Award, ArrowRight } from 'lucide-react';

/**
 * RecentCandidateActivity Component
 */
export default function RecentCandidateActivity({ activities = [], loading = false }) {
  if (loading) {
    return (
      <div className="erp-card p-5 space-y-3 animate-pulse">
        <div className="w-40 h-5 bg-[var(--surface-hover)] rounded" />
        <div className="h-16 bg-[var(--surface-hover)] rounded-lg" />
      </div>
    );
  }

  const formatDate = (dateStr) => {
    if (!dateStr) return 'Recently';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
      return 'Recently';
    }
  };

  const getRecommendationClass = (rec) => {
    switch (rec?.toLowerCase()) {
      case 'strong hire':
      case 'hire':
        return 'badge-success';
      case 'lean hire':
        return 'badge-primary';
      default:
        return 'badge-neutral';
    }
  };

  return (
    <div className="erp-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="erp-section-title">
            Recent Candidate Evaluations
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Scorecards and feedback rubrics submitted by you
          </p>
        </div>

        {activities.length > 0 && (
          <Link
            to="/reports"
            className="text-xs font-medium text-[var(--accent-primary)] hover:underline flex items-center gap-1 shrink-0"
          >
            <span>All Evaluations</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>

      {activities.length === 0 ? (
        <div className="p-7 text-center border border-dashed border-[var(--border-color)] rounded-lg space-y-2 erp-surface-subtle">
          <div className="w-10 h-10 rounded-lg bg-[var(--surface-card)] text-[var(--text-muted)] border border-[var(--border-color)] flex items-center justify-center mx-auto">
            <Award className="w-5 h-5" />
          </div>
          <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
            No Evaluation Scorecards Submitted
          </h3>
          <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto">
            Completed live interviews and submitted evaluation rubrics will appear here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-color)] border border-[var(--border-color)] rounded-lg overflow-hidden">
          {activities.map((act) => (
            <div
              key={act.id}
              className="p-3.5 bg-[var(--surface-card)] hover:bg-[var(--surface-hover)] transition-colors flex items-center justify-between gap-3 text-xs"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[var(--text-primary)] truncate">
                    {act.candidateName}
                  </span>
                  {act.recommendation && (
                    <span className={`${getRecommendationClass(act.recommendation)} text-[10px] uppercase`}>
                      {act.recommendation}
                    </span>
                  )}
                </div>
                <p className="text-[var(--text-muted)] truncate">
                  {act.targetRole} · {formatDate(act.createdAt)}
                </p>
              </div>

              <div className="text-right shrink-0">
                <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {act.overallScore}%
                </span>
                <span className="text-[11px] text-[var(--text-muted)] block">Score</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
