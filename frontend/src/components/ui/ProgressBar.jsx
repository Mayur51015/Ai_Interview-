/**
 * Enterprise Progress Bar Component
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
    primary: 'bg-[#1E3A5F] dark:bg-primary-500',
    blue: 'bg-[#2563EB] dark:bg-blue-500',
    success: 'bg-[#16A34A] dark:bg-emerald-500',
    warning: 'bg-[#D97706] dark:bg-amber-500',
    danger: 'bg-[#DC2626] dark:bg-red-500',
  }[color] || 'bg-[#2563EB]';

  return (
    <div className={`w-full ${className}`}>
      {(label || showValue) && (
        <div className="flex items-center justify-between text-xs font-medium mb-1.5 text-[#172033] dark:text-surface-200">
          {label && <span>{label}</span>}
          {showValue && <span className="text-[#64748B] dark:text-surface-400 font-mono">{percentage}%</span>}
        </div>
      )}
      <div className={`w-full bg-surface-200 dark:bg-surface-700 rounded-full overflow-hidden ${heightClasses}`}>
        <div
          className={`h-full rounded-full transition-all duration-300 ${colorClasses}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

