import Breadcrumbs from './Breadcrumbs';

/**
 * Unified In-Page Header Component
 * Renders structured page title (22-24px), supporting subtitle (13px), optional status badge,
 * optional custom breadcrumbs, and right-aligned page actions.
 * Global controls (notifications, profile menu, theme toggle) live in TopNavigation.
 */
export default function DashboardHeader({
  title,
  subtitle,
  badge,
  breadcrumbs = false,
  customCrumbs,
  actions,
  className = '',
}) {
  return (
    <div className={`mb-6 pb-4 border-b border-[var(--border-color)] ${className}`}>
      {breadcrumbs && customCrumbs && (
        <div className="mb-2">
          <Breadcrumbs customCrumbs={customCrumbs} />
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="erp-page-title">{title}</h1>
            {badge && <span>{badge}</span>}
          </div>
          {subtitle && (
            <p className="text-[13px] text-[var(--text-secondary)] mt-1 max-w-3xl leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>

        {actions && (
          <div className="flex items-center gap-2 shrink-0 flex-wrap self-start sm:self-auto">
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
