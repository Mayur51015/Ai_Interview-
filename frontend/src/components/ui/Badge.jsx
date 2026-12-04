/**
 * Obsidian Glass Badge Component
 * Variants: primary, success, warning, error, info, neutral
 * Preserves semantic emerald/amber/red for statuses while keeping primary/info/neutral monochromatic glass.
 */
export default function Badge({
  children,
  variant = 'neutral',
  size = 'sm',
  dot = false,
  className = '',
}) {
  const sizeClasses = {
    sm: 'text-xs px-2.5 py-0.5 gap-1.5',
    md: 'text-sm px-3 py-1 gap-2',
  }[size] || 'text-xs px-2.5 py-0.5 gap-1.5';

  const variantClasses = {
    primary:
      'bg-[var(--glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border-strong)]',
    info:
      'bg-[var(--glass-hover)] text-[var(--text-secondary)] border border-[var(--glass-border)]',
    success:
      'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25',
    warning:
      'bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25',
    error:
      'bg-red-500/10 text-red-700 dark:text-red-300 border border-red-500/25',
    neutral:
      'bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] border border-[var(--glass-border)]',
  }[variant] || 'bg-[var(--glass-surface-subtle)] text-[var(--text-secondary)] border border-[var(--glass-border)]';

  const dotColor = {
    primary: 'bg-[var(--text-primary)]',
    info: 'bg-[var(--text-secondary)]',
    success: 'bg-emerald-500',
    warning: 'bg-amber-500',
    error: 'bg-red-500',
    neutral: 'bg-[var(--text-muted)]',
  }[variant] || 'bg-[var(--text-muted)]';

  return (
    <span
      className={`inline-flex items-center font-medium rounded-full ${sizeClasses} ${variantClasses} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} />}
      {children}
    </span>
  );
}
