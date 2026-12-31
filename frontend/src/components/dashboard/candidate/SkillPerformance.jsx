import { BarChart2 } from 'lucide-react';

/**
 * SkillPerformance Component
 */
export default function SkillPerformance({ categories = [], loading = false }) {
  if (loading) {
    return (
      <div className="erp-card p-5 space-y-3 animate-pulse">
        <div className="w-40 h-5 bg-[var(--surface-hover)] rounded" />
        <div className="space-y-2 pt-1">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-9 bg-[var(--surface-subtle)] rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  const hasData = Array.isArray(categories) && categories.length > 0;

  return (
    <div className="erp-card p-5 space-y-4">
      <div>
        <h2 className="erp-section-title">
          Skill Competency Breakdown
        </h2>
        <p className="text-xs text-[var(--text-muted)] mt-0.5">
          Performance across practiced technical and behavioral domains
        </p>
      </div>

      {!hasData ? (
        <div className="p-6 text-center border border-dashed border-[var(--border-color)] rounded-lg space-y-2 erp-surface-subtle">
          <div className="w-9 h-9 rounded-lg bg-[var(--surface-card)] border border-[var(--border-color)] text-[var(--text-muted)] flex items-center justify-center mx-auto">
            <BarChart2 className="w-4 h-4" />
          </div>
          <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
            No Competency Records Yet
          </h3>
          <p className="text-xs text-[var(--text-secondary)] max-w-xs mx-auto leading-relaxed">
            Your skill breakdown populates automatically as you complete interviews across domains.
          </p>
        </div>
      ) : (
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
                  <div className="flex items-center gap-2 tabular-nums">
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {cat.totalAttempts} {cat.totalAttempts === 1 ? 'attempt' : 'attempts'}
                    </span>
                    <span className="font-mono font-semibold text-[var(--text-primary)]">
                      {scorePercent}%
                    </span>
                  </div>
                </div>

                <div className="w-full h-2 bg-[var(--surface-hover)] border border-[var(--border-color)] rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      scorePercent >= 80
                        ? 'bg-emerald-500'
                        : scorePercent >= 60
                        ? 'bg-[var(--accent-primary)]'
                        : 'bg-amber-500'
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
