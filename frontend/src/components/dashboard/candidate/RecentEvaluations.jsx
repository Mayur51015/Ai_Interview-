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
      <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 shadow-2xs space-y-4">
        <div className="w-48 h-5 bg-surface-200 dark:bg-surface-800 rounded animate-pulse" />
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-16 bg-surface-100 dark:bg-surface-800/60 rounded-xl animate-pulse" />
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
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/50">
            <CheckCircle2 className="w-2.5 h-2.5" />
            Completed
          </span>
        );
      case 'in_progress':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200/50">
            <Clock className="w-2.5 h-2.5 animate-pulse" />
            In Progress
          </span>
        );
      case 'cancelled':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-surface-100 text-surface-600 dark:bg-surface-800 dark:text-surface-400">
            Cancelled
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
            {status || 'Pending'}
          </span>
        );
    }
  };

  return (
    <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[#172033] dark:text-white tracking-tight">
            Recent Interview Evaluations
          </h2>
          <p className="text-xs text-[#64748B] dark:text-surface-400 mt-0.5">
            Historical AI mock performance scorecards and feedback reports
          </p>
        </div>

        {interviews.length > 0 && (
          <Link
            to="/reports"
            className="text-xs font-semibold text-[#2563EB] dark:text-blue-400 hover:underline flex items-center gap-1"
          >
            <span>All Reports</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        )}
      </div>

      {interviews.length === 0 ? (
        /* Empty State */
        <div className="p-8 text-center border border-dashed border-surface-200 dark:border-surface-800 rounded-xl space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-surface-100 dark:bg-surface-800 text-[#64748B] dark:text-surface-400 flex items-center justify-center mx-auto">
            <FileCheck2 className="w-6 h-6" />
          </div>
          <div className="max-w-sm mx-auto">
            <h3 className="text-sm font-bold text-[#172033] dark:text-white">
              No Interview Evaluations Yet
            </h3>
            <p className="text-xs text-[#64748B] dark:text-surface-400 mt-1 leading-relaxed">
              Complete a technical, behavioral, or coding interview to establish your score baseline and receive in-depth AI feedback.
            </p>
          </div>
          <div className="pt-2">
            <Link
              to="/interview"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-xs transition-colors"
            >
              Start First Mock Interview
            </Link>
          </div>
        </div>
      ) : (
        /* Real Evaluations List */
        <div className="divide-y divide-surface-100 dark:divide-surface-800 border border-surface-200 dark:border-surface-800 rounded-xl overflow-hidden">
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
                className="p-4 bg-white dark:bg-surface-900 hover:bg-surface-50 dark:hover:bg-surface-800/50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-xs text-[#172033] dark:text-white truncate">
                      {item.role || 'Software Engineering'}
                    </span>
                    {getStatusBadge(item.status)}
                  </div>

                  <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-surface-400">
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
                      <span className="text-[10px] text-[#94A3B8] block">Overall Score</span>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400 italic">Pending Score</span>
                  )}

                  <Link
                    to={item.status === 'in_progress' ? '/interview' : `/reports?type=ai&id=${item._id || item.id}`}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-surface-50 dark:bg-surface-800 text-[#172033] dark:text-white border border-surface-200 dark:border-surface-700 hover:bg-[#2563EB] hover:text-white hover:border-[#2563EB] transition-colors shadow-2xs"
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

