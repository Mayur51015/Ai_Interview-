/**
 * Unified Enterprise Badge Component
 * Variants: primary, success, warning, error, info, neutral
 */
export default function Badge({
  children,
  variant = 'neutral',
  size = 'sm',
  dot = false,
  className = '',
}) {
  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5 gap-1.5',
    md: 'text-xs px-2.5 py-1 gap-1.5',
  }[size] || 'text-xs px-2 py-0.5 gap-1.5';

  const variantClasses = {
    primary:
      'bg-[var(--accent-subtle)] text-[var(--accent-primary)] border border-[var(--accent-border)]',
    info:
      'bg-sky-50 text-sky-700 border border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800/50',
    success:
      'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50',
    warning:
      'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50',
    error:
      'bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800/50',
    neutral:
      'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border border-[var(--border-color)]',
  }[variant] || 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border border-[var(--border-color)]';

  const dotColor = {
    primary: 'bg-[var(--accent-primary)]',
    info: 'bg-sky-500',
    success: 'bg-emerald-500',
    warning: 'bg-amber-500',
    error: 'bg-red-500',
    neutral: 'bg-[var(--text-muted)]',
  }[variant] || 'bg-[var(--text-muted)]';

  return (
    <span
      className={`inline-flex items-center font-medium rounded-md ${sizeClasses} ${variantClasses} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} />}
      {children}
    </span>
  );
}
