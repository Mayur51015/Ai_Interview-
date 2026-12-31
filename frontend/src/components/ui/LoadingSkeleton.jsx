/**
 * Structured Skeleton Loader Component
 * Matches ERP cards, stat tiles, and data tables cleanly.
 */
export default function LoadingSkeleton({ variant = 'card', count = 1, className = '' }) {
  const items = Array.from({ length: count });

  if (variant === 'table') {
    return (
      <div className={`space-y-2.5 animate-pulse ${className}`}>
        <div className="h-9 bg-[var(--surface-subtle)] border border-[var(--border-color)] rounded-md w-full" />
        {items.map((_, i) => (
          <div key={i} className="h-10 bg-[var(--surface-hover)] rounded-md w-full" />
        ))}
      </div>
    );
  }

  if (variant === 'stat') {
    return (
      <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 ${className}`}>
        {items.map((_, i) => (
          <div key={i} className="erp-card p-5 space-y-2.5 animate-pulse">
            <div className="h-3 bg-[var(--surface-hover)] rounded w-1/3" />
            <div className="h-6 bg-[var(--surface-hover)] rounded w-1/2" />
            <div className="h-3 bg-[var(--surface-subtle)] rounded w-2/3" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className={`space-y-4 animate-pulse ${className}`}>
      {items.map((_, i) => (
        <div key={i} className="erp-card p-5 space-y-3">
          <div className="h-4 bg-[var(--surface-hover)] rounded w-1/4" />
          <div className="space-y-2">
            <div className="h-3.5 bg-[var(--surface-subtle)] rounded w-full" />
            <div className="h-3.5 bg-[var(--surface-subtle)] rounded w-5/6" />
            <div className="h-3.5 bg-[var(--surface-subtle)] rounded w-4/6" />
          </div>
        </div>
      ))}
    </div>
  );
}
