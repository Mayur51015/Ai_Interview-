import { Link } from 'react-router-dom';
import { BarChart3, TrendingUp, ArrowRight, PieChart, CheckCircle2 } from 'lucide-react';

/**
 * AdminPlatformAnalytics Component
 * Renders verified platform growth telemetry, completion rates, and role distributions.
 * Links to /admin/analytics for deep granular breakdown.
 */
export default function AdminPlatformAnalytics({ analytics = {}, loading = false }) {
  const completionRate = analytics.completionRate ?? 0;
  const roleDistribution = analytics.roleDistribution || [];
  const userTrends = analytics.userTrends || [];

  return (
    <div className="glass-card p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[var(--text-primary)] tracking-tight">
            Platform Analytics & Trends
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Aggregated usage metrics, mock interview throughput, and completion rates
          </p>
        </div>

        <Link
          to="/admin/analytics"
          className="text-xs font-semibold text-[var(--text-primary)] hover:underline flex items-center gap-1"
        >
          <span>Detailed Analytics</span>
          <ArrowRight className="w-3 h-3" />
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Metric 1: Completion Rate */}
        <div className="p-4 rounded-xl border border-[var(--glass-border)] glass-surface-subtle space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              Completion Rate
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-[var(--text-primary)]">
            {completionRate}%
          </p>
          <div className="w-full bg-[var(--glass-hover)] h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-emerald-500 h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(0, completionRate))}%` }}
            />
          </div>
          <p className="text-[10px] text-[var(--text-muted)]">
            {analytics.completedInterviews || 0} completed of {analytics.totalInterviews || 0} total sessions
          </p>
        </div>

        {/* Metric 2: Top Target Roles */}
        <div className="p-4 rounded-xl border border-[var(--glass-border)] glass-surface-subtle space-y-2 sm:col-span-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-muted)]">
              Active Domains & Roles
            </span>
            <BarChart3 className="w-4 h-4 text-[var(--text-primary)]" />
          </div>

          {roleDistribution.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] pt-2">No session data recorded yet.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1 text-xs">
              {roleDistribution.slice(0, 3).map((r, i) => (
                <div key={i} className="p-2 rounded-lg glass-surface border border-[var(--glass-border)]">
                  <span className="text-[11px] font-bold text-[var(--text-primary)] block truncate">
                    {r.role}
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)] block mt-0.5">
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

