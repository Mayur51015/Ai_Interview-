import { BarChart2, CheckCircle2, TrendingUp } from 'lucide-react';

/**
 * SkillPerformance Component
 * Displays real competency breakdown across categories candidate has attempted.
 * Shows useful empty state if candidate has no evaluation history.
 */
export default function SkillPerformance({ categories = [], loading = false }) {
  if (loading) {
    return (
      <div className="glass-card p-5 space-y-3 animate-pulse">
        <div className="w-40 h-5 bg-[var(--glass-hover)] rounded" />
        <div className="space-y-2 pt-2">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-10 bg-[var(--glass-surface-subtle)] rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  const hasData = Array.isArray(categories) && categories.length > 0;

  return (
    <div className="glass-card p-5 sm:p-6 space-y-4">
      <div>
        <h2 className="text-base font-bold text-[var(--text-primary)] tracking-tight">
          Skill Competency Breakdown
        </h2>
        <p className="text-xs text-[var(--text-muted)] mt-0.5">
          Performance across practiced technical and behavioral domains
        </p>
      </div>

      {!hasData ? (
        /* Empty State */
        <div className="p-6 text-center border border-dashed border-[var(--glass-border)] rounded-xl space-y-2">
          <div className="w-10 h-10 rounded-xl bg-[var(--glass-hover)] border border-[var(--glass-border)] text-[var(--text-muted)] flex items-center justify-center mx-auto">
            <BarChart2 className="w-5 h-5" />
          </div>
          <h3 className="text-xs font-bold text-[var(--text-primary)]">
            No Competency Records Yet
          </h3>
          <p className="text-xs text-[var(--text-secondary)] max-w-xs mx-auto leading-relaxed">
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
                  <span className="font-semibold text-[var(--text-primary)] capitalize">
                    {cat.category}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {cat.totalAttempts} {cat.totalAttempts === 1 ? 'attempt' : 'attempts'}
                    </span>
                    <span className="font-mono font-bold text-[var(--text-primary)]">
                      {scorePercent}%
                    </span>
                  </div>
                </div>

                <div className="w-full h-2 bg-[var(--glass-hover)] border border-[var(--glass-border)] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      scorePercent >= 80 ? 'bg-emerald-500' : scorePercent >= 60 ? 'bg-[var(--btn-primary-bg)]' : 'bg-amber-500'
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

