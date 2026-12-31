import Button from './Button';

/**
 * Clean Empty State Component
 */
export default function EmptyState({
  icon: Icon,
  title = 'No records found',
  description = 'There is no data to display for the selected view or filter.',
  actionLabel,
  onAction,
  className = '',
}) {
  return (
    <div className={`erp-card p-10 text-center flex flex-col items-center justify-center ${className}`}>
      {Icon && (
        <div className="w-11 h-11 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-color)] text-[var(--text-muted)] flex items-center justify-center mb-3.5">
          <Icon className="w-5 h-5" />
        </div>
      )}
      <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
        {title}
      </h3>
      {description && (
        <p className="text-[13px] text-[var(--text-secondary)] mt-1 max-w-sm">
          {description}
        </p>
      )}
      {actionLabel && onAction && (
        <div className="mt-4">
          <Button variant="secondary" size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
