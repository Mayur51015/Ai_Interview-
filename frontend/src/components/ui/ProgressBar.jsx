/**
 * Obsidian Glass Progress Bar Component
 */
export default function ProgressBar({
  value = 0,
  max = 100,
  label,
  showValue = true,
  size = 'md', // 'sm' | 'md' | 'lg'
  color = 'primary', // 'primary' | 'blue' | 'success' | 'warning' | 'danger'
  className = '',
}) {
  const percentage = Math.min(100, Math.max(0, Math.round((value / max) * 100)));

  const heightClasses = {
    sm: 'h-1.5',
    md: 'h-2.5',
    lg: 'h-4',
  }[size] || 'h-2.5';

  const colorClasses = {
    primary: 'bg-[var(--text-primary)]',
    blue: 'bg-[var(--text-secondary)]',
    success: 'bg-emerald-600 dark:bg-emerald-400',
    warning: 'bg-amber-600 dark:bg-amber-400',
    danger: 'bg-red-600 dark:bg-red-400',
  }[color] || 'bg-[var(--text-primary)]';

  return (
    <div className={`w-full ${className}`}>
      {(label || showValue) && (
        <div className="flex items-center justify-between text-xs font-medium mb-1.5 text-[var(--text-primary)]">
          {label && <span>{label}</span>}
          {showValue && <span className="text-[var(--text-muted)] font-mono">{percentage}%</span>}
        </div>
      )}
      <div className={`w-full bg-[var(--glass-hover)] border border-[var(--glass-border)] rounded-full overflow-hidden ${heightClasses}`}>
        <div
          className={`h-full rounded-full transition-all duration-300 ${colorClasses}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}
