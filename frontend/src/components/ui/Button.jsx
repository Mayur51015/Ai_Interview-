/**
 * Modern SaaS Button Component
 * Supports variants: primary, secondary, outline, danger, ghost
 * Sizes: sm, md, lg
 * Loading spinner and icon slots
 */
export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon: Icon,
  iconRight: IconRight,
  className = '',
  type = 'button',
  ...props
}) {
  const baseClasses =
    'inline-flex items-center justify-center font-medium rounded-lg transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed select-none';

  const sizeClasses = {
    sm: 'text-xs px-2.5 py-1.5 gap-1.5',
    md: 'text-sm px-3.5 py-2 gap-2',
    lg: 'text-base px-5 py-2.5 gap-2.5',
  }[size] || 'text-sm px-3.5 py-2 gap-2';

  const variantClasses = {
    primary:
      'bg-primary-600 hover:bg-primary-700 active:bg-primary-800 text-white shadow-sm focus:ring-primary-500/30 focus:ring-offset-white dark:focus:ring-offset-surface-900',
    secondary:
      'bg-white dark:bg-surface-800 text-surface-700 dark:text-surface-200 border border-surface-300 dark:border-surface-700 hover:bg-surface-50 dark:hover:bg-surface-700 hover:text-surface-900 dark:hover:text-white shadow-sm focus:ring-surface-400/20 focus:ring-offset-white dark:focus:ring-offset-surface-900',
    outline:
      'bg-transparent text-primary-600 dark:text-primary-400 border border-primary-600 dark:border-primary-500 hover:bg-primary-50 dark:hover:bg-primary-950/40 focus:ring-primary-500/20',
    danger:
      'bg-red-600 hover:bg-red-700 active:bg-red-800 text-white shadow-sm focus:ring-red-500/30',
    ghost:
      'bg-transparent text-surface-600 dark:text-surface-300 hover:text-surface-900 dark:hover:text-white hover:bg-surface-100 dark:hover:bg-surface-800 focus:ring-surface-300/30',
  }[variant] || 'bg-primary-600 text-white hover:bg-primary-700';

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`${baseClasses} ${sizeClasses} ${variantClasses} ${className}`}
      {...props}
    >
      {loading ? (
        <svg
          className="animate-spin -ml-0.5 h-4 w-4 text-current"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          />
        </svg>
      ) : (
        Icon && <Icon className="shrink-0 text-current text-base" />
      )}
      <span>{children}</span>
      {!loading && IconRight && <IconRight className="shrink-0 text-current text-base" />}
    </button>
  );
}
