import { Link } from 'react-router-dom';
import { Award, ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';

/**
 * RecentCandidateActivity Component
 * Displays real recent interview evaluations conducted by this recruiter.
 */
export default function RecentCandidateActivity({ activities = [], loading = false }) {
  if (loading) {
    return (
      <div className="glass-card p-5 space-y-3 animate-pulse">
        <div className="w-40 h-5 bg-[var(--glass-hover)] rounded" />
        <div className="h-16 bg-[var(--glass-hover)] rounded-xl" />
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

  const getRecommendationBadge = (rec) => {
    switch (rec?.toLowerCase()) {
      case 'strong hire':
      case 'hire':
        return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
      case 'lean hire':
        return 'bg-[var(--glass-surface-strong)] text-[var(--text-primary)] border-[var(--glass-border-strong)]';
      default:
        return 'bg-[var(--glass-surface)] text-[var(--text-secondary)] border-[var(--glass-border)]';
    }
  };

  return (
    <div className="glass-card p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[var(--text-primary)] tracking-tight">
            Recent Candidate Evaluations
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Scorecards and feedback rubrics submitted by you
          </p>
        </div>

        {activities.length > 0 && (
          <Link
            to="/reports"
            className="text-xs font-semibold text-[var(--text-primary)] hover:underline flex items-center gap-1"
          >
            <span>All Evaluations</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        )}
      </div>

      {activities.length === 0 ? (
        <div className="p-8 text-center border border-dashed border-[var(--glass-border)] rounded-xl space-y-2 glass-surface-subtle">
          <div className="w-10 h-10 rounded-xl bg-[var(--glass-hover)] text-[var(--text-muted)] border border-[var(--glass-border)] flex items-center justify-center mx-auto">
            <Award className="w-5 h-5" />
          </div>
          <h3 className="text-xs font-bold text-[var(--text-primary)]">
            No Evaluation Scorecards Submitted
          </h3>
          <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto leading-relaxed">
            When you complete live mock interviews and submit candidate evaluation rubrics, your activity will be recorded here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--glass-border)] border border-[var(--glass-border)] rounded-xl overflow-hidden">
          {activities.map((act) => (
            <div
              key={act.id}
              className="p-3.5 glass-surface-subtle hover:bg-[var(--glass-hover)] transition-colors flex items-center justify-between gap-3 text-xs"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[var(--text-primary)] truncate">
                    {act.candidateName}
                  </span>
                  {act.recommendation && (
                    <span className={`px-2 py-0.2 rounded text-[10px] font-bold uppercase tracking-wider border ${getRecommendationBadge(act.recommendation)}`}>
                      {act.recommendation}
                    </span>
                  )}
                </div>
                <p className="text-[var(--text-muted)] truncate">
                  {act.targetRole} • {formatDate(act.createdAt)}
                </p>
              </div>

              <div className="text-right shrink-0">
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  {act.overallScore}%
                </span>
                <span className="text-[10px] text-slate-400 block">Score</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

