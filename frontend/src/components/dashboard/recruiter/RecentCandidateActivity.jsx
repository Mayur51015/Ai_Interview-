import { Link } from 'react-router-dom';
import { Award, ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';

/**
 * RecentCandidateActivity Component
 * Displays real recent interview evaluations conducted by this recruiter.
 */
export default function RecentCandidateActivity({ activities = [], loading = false }) {
  if (loading) {
    return (
      <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 shadow-2xs space-y-3 animate-pulse">
        <div className="w-40 h-5 bg-surface-200 dark:bg-surface-800 rounded" />
        <div className="h-16 bg-surface-100 dark:bg-surface-800/60 rounded-xl" />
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
        return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200/50';
      case 'lean hire':
        return 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200/50';
      default:
        return 'bg-slate-100 text-slate-700 dark:bg-surface-800 dark:text-surface-300 border-slate-200';
    }
  };

  return (
    <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[#172033] dark:text-white tracking-tight">
            Recent Candidate Evaluations
          </h2>
          <p className="text-xs text-[#64748B] dark:text-surface-400 mt-0.5">
            Scorecards and feedback rubrics submitted by you
          </p>
        </div>

        {activities.length > 0 && (
          <Link
            to="/reports"
            className="text-xs font-semibold text-[#2563EB] dark:text-blue-400 hover:underline flex items-center gap-1"
          >
            <span>All Evaluations</span>
            <ArrowRight className="w-3 h-3" />
          </Link>
        )}
      </div>

      {activities.length === 0 ? (
        <div className="p-8 text-center border border-dashed border-surface-200 dark:border-surface-800 rounded-xl space-y-2">
          <div className="w-10 h-10 rounded-xl bg-surface-100 dark:bg-surface-800 text-[#64748B] flex items-center justify-center mx-auto">
            <Award className="w-5 h-5" />
          </div>
          <h3 className="text-xs font-bold text-[#172033] dark:text-white">
            No Evaluation Scorecards Submitted
          </h3>
          <p className="text-xs text-[#64748B] dark:text-surface-400 max-w-sm mx-auto leading-relaxed">
            When you complete live mock interviews and submit candidate evaluation rubrics, your activity will be recorded here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-surface-100 dark:divide-surface-800 border border-surface-200 dark:border-surface-800 rounded-xl overflow-hidden">
          {activities.map((act) => (
            <div
              key={act.id}
              className="p-3.5 bg-white dark:bg-surface-900 hover:bg-surface-50 dark:hover:bg-surface-800/50 transition-colors flex items-center justify-between gap-3 text-xs"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#172033] dark:text-white truncate">
                    {act.candidateName}
                  </span>
                  {act.recommendation && (
                    <span className={`px-2 py-0.2 rounded text-[10px] font-bold uppercase tracking-wider border ${getRecommendationBadge(act.recommendation)}`}>
                      {act.recommendation}
                    </span>
                  )}
                </div>
                <p className="text-[#64748B] dark:text-surface-400 truncate">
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

