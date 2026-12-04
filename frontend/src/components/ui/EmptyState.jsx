import Button from './Button';

/**
 * Obsidian Glass Empty State Component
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
    <div className={`glass-card p-12 text-center flex flex-col items-center justify-center ${className}`}>
      {Icon && (
        <div className="w-12 h-12 rounded-xl glass-surface-subtle border border-[var(--glass-border)] text-[var(--text-secondary)] flex items-center justify-center mb-4">
          <Icon className="w-6 h-6" />
        </div>
      )}
      <h3 className="text-base font-semibold text-[var(--text-primary)]">
        {title}
      </h3>
      {description && (
        <p className="text-sm text-[var(--text-secondary)] mt-1.5 max-w-sm">
          {description}
        </p>
      )}
      {actionLabel && onAction && (
        <div className="mt-5">
          <Button variant="secondary" size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        </div>
      )}
    </div>
  );
}
