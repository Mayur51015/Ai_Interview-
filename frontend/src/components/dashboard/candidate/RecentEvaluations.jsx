import { Link } from 'react-router-dom';
import { FileCheck2, ArrowRight, Clock, CheckCircle2 } from 'lucide-react';

/**
 * RecentEvaluations Component
 */
export default function RecentEvaluations({ interviews = [], loading = false }) {
  if (loading) {
    return (
      <div className="erp-card p-5 space-y-3 animate-pulse">
        <div className="w-48 h-5 bg-[var(--surface-hover)] rounded" />
        <div className="space-y-2.5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-14 bg-[var(--surface-subtle)] rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  const formatInterviewDate = (dateStr) => {
    if (!dateStr) return 'Recently';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    } catch {
      return 'Recently';
    }
  };

  const getStatusBadge = (status) => {
    switch (status?.toLowerCase()) {
      case 'completed':
        return (
          <span className="badge-success text-[11px]">
            <CheckCircle2 className="w-3 h-3" />
            Completed
          </span>
        );
      case 'in_progress':
        return (
          <span className="badge-warning text-[11px]">
            <Clock className="w-3 h-3" />
            In Progress
          </span>
        );
      case 'cancelled':
        return (
          <span className="badge-neutral text-[11px]">
            Cancelled
          </span>
        );
      default:
        return (
          <span className="badge-primary text-[11px]">
            {status || 'Pending'}
          </span>
        );
    }
  };

  return (
    <div className="erp-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="erp-section-title">
            Recent Interview Evaluations
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Historical AI mock performance scorecards and feedback reports
          </p>
        </div>

        {interviews.length > 0 && (
          <Link
            to="/reports"
            className="text-xs font-medium text-[var(--accent-primary)] hover:underline flex items-center gap-1 shrink-0"
          >
            <span>All Reports</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>

      {interviews.length === 0 ? (
        <div className="p-7 text-center border border-dashed border-[var(--border-color)] rounded-lg space-y-2.5 erp-surface-subtle">
          <div className="w-10 h-10 rounded-lg bg-[var(--surface-card)] border border-[var(--border-color)] text-[var(--text-muted)] flex items-center justify-center mx-auto">
            <FileCheck2 className="w-5 h-5" />
          </div>
          <div className="max-w-sm mx-auto">
            <h3 className="erp-card-title">
              No Interview Evaluations Yet
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
              Complete a technical or behavioral interview to establish your score baseline and receive AI feedback.
            </p>
          </div>
          <div className="pt-1">
            <Link
              to="/interview"
              className="btn-primary px-4 py-2 text-xs font-semibold"
            >
              Start First Mock Interview
            </Link>
          </div>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-color)] border border-[var(--border-color)] rounded-lg overflow-hidden">
          {interviews.map((item) => {
            const rawScore = item.overallScore;
            const displayScore =
              rawScore !== undefined && rawScore !== null
                ? rawScore > 10
                  ? Math.round(rawScore)
                  : Math.round(rawScore * 10)
                : null;

            return (
              <div
                key={item._id || item.id}
                className="p-3.5 bg-[var(--surface-card)] hover:bg-[var(--surface-hover)] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-[13px] text-[var(--text-primary)] truncate">
                      {item.role || 'Software Engineering'}
                    </span>
                    {getStatusBadge(item.status)}
                  </div>

                  <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                    <span className="capitalize">{item.category || 'Technical'}</span>
                    <span>·</span>
                    <span>{formatInterviewDate(item.createdAt || item.startedAt)}</span>
                    {item.duration && (
                      <>
                        <span>·</span>
                        <span className="tabular-nums">{Math.round(item.duration / 60)} mins</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3 self-end sm:self-auto shrink-0">
                  {displayScore !== null ? (
                    <div className="text-right">
                      <span className="text-xs font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {displayScore}%
                      </span>
                      <span className="text-[11px] text-[var(--text-muted)] block">Overall</span>
                    </div>
                  ) : (
                    <span className="text-xs text-[var(--text-muted)]">Pending</span>
                  )}

                  <Link
                    to={item.status === 'in_progress' ? '/interview' : `/reports?type=ai&id=${item._id || item.id}`}
                    className="btn-secondary px-3 py-1.5 text-xs font-medium"
                  >
                    {item.status === 'in_progress' ? 'Resume' : 'View Report'}
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
