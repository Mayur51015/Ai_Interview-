/**
 * Enterprise StatCard Component (Zeal ERP Style)
 * Information-dense, structured metric display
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
      className={`erp-card p-5 flex flex-col justify-between ${
        isClickable ? 'cursor-pointer hover:border-[#2563EB]/40 hover:shadow-xs transition-all' : ''
      } ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-surface-400 truncate">
            {title}
          </p>
          <div className="flex items-baseline gap-2 mt-1.5">
            <span className="text-2xl sm:text-3xl font-bold text-[#172033] dark:text-white tracking-tight">
              {value}
            </span>
            {badge && <span>{badge}</span>}
          </div>
        </div>

        {Icon && (
          <div className="w-10 h-10 rounded-lg bg-[#1E3A5F]/5 dark:bg-surface-700/60 border border-[#1E3A5F]/10 dark:border-surface-600 flex items-center justify-center shrink-0 text-[#1E3A5F] dark:text-primary-300">
            <Icon className="w-5 h-5" />
          </div>
        )}
      </div>

      {(subtitle || trend) && (
        <div className="mt-3 pt-3 border-t border-surface-100 dark:border-surface-700/60 flex items-center justify-between text-xs">
          {subtitle && (
            <span className="text-[#64748B] dark:text-surface-400 truncate">
              {subtitle}
            </span>
          )}
          {trend && (
            <span
              className={`font-medium shrink-0 ${
                trendType === 'positive'
                  ? 'text-[#16A34A] dark:text-emerald-400'
                  : trendType === 'negative'
                  ? 'text-[#DC2626] dark:text-red-400'
                  : 'text-[#64748B] dark:text-surface-400'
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

