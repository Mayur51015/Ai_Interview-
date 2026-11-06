import Breadcrumbs from './Breadcrumbs';

/**
 * Enterprise Page Header Component (Zeal ERP Style)
 * Information-dense header with title, subtitle, breadcrumbs and action buttons
 */
export default function PageHeader({
  title,
  subtitle,
  badge,
  breadcrumbs = true,
  customCrumbs,
  actions,
  className = '',
}) {
  return (
    <div className={`mb-6 pb-4 border-b border-surface-200 dark:border-surface-800 ${className}`}>
      {breadcrumbs && (
        <div className="mb-2">
          <Breadcrumbs customCrumbs={customCrumbs} />
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold text-[#172033] dark:text-white tracking-tight">
              {title}
            </h1>
            {badge && <span>{badge}</span>}
          </div>
          {subtitle && (
            <p className="text-xs sm:text-sm text-[#64748B] dark:text-surface-400 mt-1 max-w-3xl">
              {subtitle}
            </p>
          )}
        </div>

        {actions && (
          <div className="flex items-center gap-2.5 shrink-0 self-start sm:self-auto">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}

