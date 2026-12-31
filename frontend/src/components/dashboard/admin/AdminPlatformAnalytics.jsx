import { Link } from 'react-router-dom';
import { BarChart3, ArrowRight, CheckCircle2 } from 'lucide-react';

/**
 * AdminPlatformAnalytics Component
 * Renders aggregated platform usage telemetry, completion rates, and role distributions.
 */
export default function AdminPlatformAnalytics({ analytics = {} }) {
  const completionRate = analytics.completionRate ?? 0;
  const roleDistribution = analytics.roleDistribution || [];

  return (
    <div className="erp-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="erp-section-title">
            Platform Analytics &amp; Trends
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Aggregated usage metrics, mock interview throughput, and completion rates
          </p>
        </div>

        <Link
          to="/admin/analytics"
          className="text-xs font-medium text-[var(--accent-primary)] hover:underline flex items-center gap-1 shrink-0"
        >
          <span>Detailed Analytics</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-lg erp-surface-subtle space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Completion Rate
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
            {completionRate}%
          </p>
          <div className="w-full bg-[var(--surface-hover)] border border-[var(--border-color)] h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-emerald-500 h-full rounded-full transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, completionRate))}%` }}
            />
          </div>
          <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
            {analytics.completedInterviews || 0} completed of {analytics.totalInterviews || 0} total sessions
          </p>
        </div>

        <div className="p-4 rounded-lg erp-surface-subtle space-y-2 sm:col-span-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-muted)]">
              Active Domains &amp; Roles
            </span>
            <BarChart3 className="w-4 h-4 text-[var(--accent-primary)]" />
          </div>

          {roleDistribution.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] pt-2">No session data recorded yet.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-xs">
              {roleDistribution.slice(0, 3).map((r, i) => (
                <div key={r.role || i} className="p-2.5 rounded-md bg-[var(--surface-card)] border border-[var(--border-color)]">
                  <span className="text-xs font-semibold text-[var(--text-primary)] block truncate">
                    {r.role}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)] block mt-0.5 tabular-nums">
                    {r.count} {r.count === 1 ? 'interview' : 'interviews'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
