import Button from './Button';

/**
 * Enterprise Empty State Component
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
    <div className={`erp-card p-12 text-center flex flex-col items-center justify-center ${className}`}>
      {Icon && (
        <div className="w-12 h-12 rounded-xl bg-surface-100 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 text-[#64748B] dark:text-surface-400 flex items-center justify-center mb-4">
          <Icon className="w-6 h-6" />
        </div>
      )}
      <h3 className="text-base font-semibold text-[#172033] dark:text-white">
        {title}
      </h3>
      {description && (
        <p className="text-sm text-[#64748B] dark:text-surface-400 mt-1.5 max-w-sm">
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

