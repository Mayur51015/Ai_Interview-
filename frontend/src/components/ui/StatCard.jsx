/**
 * Structured Enterprise Metric Tile
 * Clean bordered card with subtle icon framing and tabular figures.
 */
export default function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  trendType = 'positive',
  badge,
  className = '',
  onClick,
}) {
  const isClickable = Boolean(onClick);

  return (
    <div
      onClick={onClick}
      className={`${isClickable ? 'erp-card-hover cursor-pointer' : 'erp-card'} p-4 sm:p-5 flex flex-col justify-between ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[var(--text-muted)] truncate">
            {title}
          </p>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="text-xl sm:text-2xl font-semibold text-[var(--text-primary)] tabular-nums tracking-tight">
              {value}
            </span>
            {badge && <span>{badge}</span>}
          </div>
        </div>

        {Icon && (
          <div className="w-9 h-9 rounded-lg bg-[var(--accent-subtle)] border border-[var(--accent-border)] flex items-center justify-center shrink-0 text-[var(--accent-primary)]">
            <Icon className="w-4 h-4" />
          </div>
        )}
      </div>

      {(subtitle || trend) && (
        <div className="mt-3 pt-2.5 border-t border-[var(--border-color)] flex items-center justify-between gap-2 text-xs">
          {subtitle && (
            <span className="text-[var(--text-secondary)] truncate">
              {subtitle}
            </span>
          )}
          {trend && (
            <span
              className={`font-medium shrink-0 ${
                trendType === 'positive'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : trendType === 'negative'
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              {trend}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
