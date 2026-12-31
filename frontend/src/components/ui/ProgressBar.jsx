/**
 * Structured Progress Bar Component
 */
export default function ProgressBar({
  value = 0,
  max = 100,
  label,
  showValue = true,
  size = 'md',
  color = 'primary',
  className = '',
}) {
  const percentage = Math.min(100, Math.max(0, Math.round((value / max) * 100)));

  const heightClasses = {
    sm: 'h-1.5',
    md: 'h-2',
    lg: 'h-3',
  }[size] || 'h-2';

  const colorClasses = {
    primary: 'bg-[var(--accent-primary)]',
    blue: 'bg-[var(--accent-primary)]',
    success: 'bg-emerald-600 dark:bg-emerald-500',
    warning: 'bg-amber-600 dark:bg-amber-500',
    danger: 'bg-red-600 dark:bg-red-500',
  }[color] || 'bg-[var(--accent-primary)]';

  return (
    <div className={`w-full ${className}`}>
      {(label || showValue) && (
        <div className="flex items-center justify-between text-xs font-medium mb-1.5 text-[var(--text-primary)]">
          {label && <span>{label}</span>}
          {showValue && <span className="text-[var(--text-muted)] font-mono tabular-nums">{percentage}%</span>}
        </div>
      )}
      <div className={`w-full bg-[var(--surface-hover)] border border-[var(--border-color)] rounded-full overflow-hidden ${heightClasses}`}>
        <div
          className={`h-full rounded-full transition-all duration-300 ${colorClasses}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}
