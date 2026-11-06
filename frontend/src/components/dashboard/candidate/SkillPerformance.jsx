import { BarChart2, CheckCircle2, TrendingUp } from 'lucide-react';

/**
 * SkillPerformance Component
 * Displays real competency breakdown across categories candidate has attempted.
 * Shows useful empty state if candidate has no evaluation history.
 */
export default function SkillPerformance({ categories = [], loading = false }) {
  if (loading) {
    return (
      <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 shadow-2xs space-y-3 animate-pulse">
        <div className="w-40 h-5 bg-surface-200 dark:bg-surface-800 rounded" />
        <div className="space-y-2 pt-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-10 bg-surface-100 dark:bg-surface-800/60 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  const hasData = Array.isArray(categories) && categories.length > 0;

  return (
    <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4">
      <div>
        <h2 className="text-base font-bold text-[#172033] dark:text-white tracking-tight">
          Skill Competency Breakdown
        </h2>
        <p className="text-xs text-[#64748B] dark:text-surface-400 mt-0.5">
          Performance across practiced technical and behavioral domains
        </p>
      </div>

      {!hasData ? (
        /* Empty State */
        <div className="p-6 text-center border border-dashed border-surface-200 dark:border-surface-800 rounded-xl space-y-2">
          <div className="w-10 h-10 rounded-xl bg-surface-100 dark:bg-surface-800 text-[#64748B] flex items-center justify-center mx-auto">
            <BarChart2 className="w-5 h-5" />
          </div>
          <h3 className="text-xs font-bold text-[#172033] dark:text-white">
            No Competency Records Yet
          </h3>
          <p className="text-xs text-[#64748B] dark:text-surface-400 max-w-xs mx-auto leading-relaxed">
            Your skill breakdown will populate automatically as you complete interviews across different domains.
          </p>
        </div>
      ) : (
        /* Real Category Bars */
        <div className="space-y-3 pt-1">
          {categories.map((cat, idx) => {
            const rawScore = cat.averageScore || 0;
            const scorePercent = rawScore > 10 ? Math.round(rawScore) : Math.round(rawScore * 10);

            return (
              <div key={cat.category || `cat-${idx}`} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#172033] dark:text-white capitalize">
                    {cat.category}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-[#64748B] dark:text-surface-400">
                      {cat.totalAttempts} {cat.totalAttempts === 1 ? 'attempt' : 'attempts'}
                    </span>
                    <span className="font-mono font-bold text-[#2563EB] dark:text-blue-400">
                      {scorePercent}%
                    </span>
                  </div>
                </div>

                <div className="w-full h-2 bg-surface-100 dark:bg-surface-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      scorePercent >= 80 ? 'bg-emerald-500' : scorePercent >= 60 ? 'bg-[#2563EB]' : 'bg-amber-500'
                    }`}
                    style={{ width: `${scorePercent}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

