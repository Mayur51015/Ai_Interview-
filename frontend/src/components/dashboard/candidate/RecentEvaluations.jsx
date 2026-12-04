import { Link } from 'react-router-dom';
import { FileCheck2, ArrowRight, Clock, CheckCircle2, AlertCircle } from 'lucide-react';

/**
 * RecentEvaluations Component
 * Displays candidate's recent mock interview evaluations with real scores,
 * statuses, and direct links to evaluation reports.
 */
export default function RecentEvaluations({ interviews = [], loading = false }) {
  if (loading) {
    return (
      <div className="glass-card p-5 space-y-4">
        <div className="w-48 h-5 bg-[var(--glass-hover)] rounded animate-pulse" />
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 bg-[var(--glass-surface-subtle)] rounded-xl animate-pulse" />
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
          <span className="badge-success text-[10px] font-bold uppercase tracking-wider">
            <CheckCircle2 className="w-2.5 h-2.5" />
            Completed
          </span>
        );
      case 'in_progress':
        return (
          <span className="badge-warning text-[10px] font-bold uppercase tracking-wider">
            <Clock className="w-2.5 h-2.5 animate-pulse" />
            In Progress
          </span>
        );
      case 'cancelled':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[var(--glass-hover)] text-[var(--text-muted)] border border-[var(--glass-border)]">
            Cancelled
          </span>
        );
      default:
        return (
          <span className="badge-primary text-[10px] font-bold uppercase tracking-wider">
            {status || 'Pending'}
          </span>
        );
    }
  };

  return (
    <div className="glass-card p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[var(--text-primary)] tracking-tight">
            Recent Interview Evaluations
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Historical AI mock performance scorecards and feedback reports
          </p>
        </div>

        {interviews.length > 0 && (
          <Link
            to="/reports"
            className="text-xs font-semibold text-[var(--text-primary)] hover:underline flex items-center gap-1"
          >
            <span>All Reports</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        )}
      </div>

      {interviews.length === 0 ? (
        /* Empty State */
        <div className="p-8 text-center border border-dashed border-[var(--glass-border)] rounded-xl space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-[var(--glass-hover)] border border-[var(--glass-border)] text-[var(--text-muted)] flex items-center justify-center mx-auto">
            <FileCheck2 className="w-6 h-6" />
          </div>
          <div className="max-w-sm mx-auto">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              No Interview Evaluations Yet
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
              Complete a technical, behavioral, or coding interview to establish your score baseline and receive in-depth AI feedback.
            </p>
          </div>
          <div className="pt-2">
            <Link
              to="/interview"
              className="btn-primary px-4 py-2 rounded-xl text-xs font-semibold"
            >
              Start First Mock Interview
            </Link>
          </div>
        </div>
      ) : (
        /* Real Evaluations List */
        <div className="divide-y divide-[var(--glass-border)] border border-[var(--glass-border)] rounded-xl overflow-hidden bg-[var(--glass-surface-subtle)]">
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
                className="p-4 hover:bg-[var(--glass-hover)] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-xs text-[var(--text-primary)] truncate">
                      {item.role || 'Software Engineering'}
                    </span>
                    {getStatusBadge(item.status)}
                  </div>

                  <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                    <span className="capitalize">{item.category || 'Technical'}</span>
                    <span>•</span>
                    <span>{formatInterviewDate(item.createdAt || item.startedAt)}</span>
                    {item.duration && (
                      <>
                        <span>•</span>
                        <span>{Math.round(item.duration / 60)} mins</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-3 self-end sm:self-auto shrink-0">
                  {displayScore !== null ? (
                    <div className="text-right">
                      <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {displayScore}%
                      </span>
                      <span className="text-[10px] text-[var(--text-muted)] block">Overall Score</span>
                    </div>
                  ) : (
                    <span className="text-xs text-[var(--text-muted)] italic">Pending Score</span>
                  )}

                  <Link
                    to={item.status === 'in_progress' ? '/interview' : `/reports?type=ai&id=${item._id || item.id}`}
                    className="glass-button px-3.5 py-1.5 rounded-lg text-xs font-semibold hover:!bg-[var(--btn-primary-bg)] hover:!text-[var(--btn-primary-text)]"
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

