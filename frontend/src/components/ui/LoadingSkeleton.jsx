/**
 * Enterprise Loading Skeleton Component
 */
export default function LoadingSkeleton({ variant = 'card', count = 1, className = '' }) {
  const items = Array.from({ length: count });

  if (variant === 'table') {
    return (
      <div className={`space-y-3 animate-pulse ${className}`}>
        <div className="h-10 bg-surface-200 dark:bg-surface-700 rounded-lg w-full" />
        {items.map((_, i) => (
          <div key={i} className="h-14 bg-surface-100 dark:bg-surface-800 rounded-lg w-full" />
        ))}
      </div>
    );
  }

  if (variant === 'stat') {
    return (
      <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 ${className}`}>
        {items.map((_, i) => (
          <div key={i} className="erp-card p-5 space-y-3 animate-pulse">
            <div className="h-3 bg-surface-200 dark:bg-surface-700 rounded w-1/3" />
            <div className="h-7 bg-surface-300 dark:bg-surface-600 rounded w-1/2" />
            <div className="h-3 bg-surface-100 dark:bg-surface-800 rounded w-2/3" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className={`space-y-4 animate-pulse ${className}`}>
      {items.map((_, i) => (
        <div key={i} className="erp-card p-6 space-y-4">
          <div className="h-5 bg-surface-200 dark:bg-surface-700 rounded w-1/4" />
          <div className="space-y-2">
            <div className="h-4 bg-surface-100 dark:bg-surface-800 rounded w-full" />
            <div className="h-4 bg-surface-100 dark:bg-surface-800 rounded w-5/6" />
            <div className="h-4 bg-surface-100 dark:bg-surface-800 rounded w-4/6" />
          </div>
        </div>
      ))}
    </div>
  );
}

