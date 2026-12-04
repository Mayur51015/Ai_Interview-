/**
 * Obsidian Glass StatCard Component
 * Layered glass metric tile with high-legibility monochrome typography.
 */
export default function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  trendType = 'positive', // 'positive' | 'negative' | 'neutral'
  badge,
  className = '',
  onClick,
}) {
  const isClickable = Boolean(onClick);

  return (
    <div
      onClick={onClick}
      className={`${isClickable ? 'glass-card-hover cursor-pointer' : 'glass-card'} p-5 flex flex-col justify-between ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] truncate">
            {title}
          </p>
          <div className="flex items-baseline gap-2 mt-1.5">
            <span className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
              {value}
            </span>
            {badge && <span>{badge}</span>}
          </div>
        </div>

        {Icon && (
          <div className="w-10 h-10 rounded-xl glass-surface-subtle border border-[var(--glass-border)] flex items-center justify-center shrink-0 text-[var(--text-primary)]">
            <Icon className="w-5 h-5" />
          </div>
        )}
      </div>

      {(subtitle || trend) && (
        <div className="mt-3 pt-3 border-t border-[var(--glass-border)] flex items-center justify-between text-xs">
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
