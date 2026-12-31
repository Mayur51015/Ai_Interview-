import { Users, UserCheck, Briefcase, Video, CheckCircle2, Clock, AlertTriangle } from 'lucide-react';

/**
 * AdminPlatformOverview Component
 * Structured enterprise metric strip backed by real database counts.
 */
export default function AdminPlatformOverview({ stats = {}, loading = false }) {
  if (loading) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        {[1, 2, 3, 4, 5, 6, 7].map((i) => (
          <div key={i} className="erp-card p-3.5 animate-pulse">
            <div className="w-16 h-3 bg-[var(--surface-hover)] rounded mb-2" />
            <div className="w-10 h-6 bg-[var(--surface-hover)] rounded" />
          </div>
        ))}
      </div>
    );
  }

  const pendingCount = stats.recruiters?.pending ?? 0;

  const kpis = [
    { label: 'Total Users', value: stats.users?.total ?? 0, icon: Users },
    { label: 'Candidates', value: stats.candidates?.total ?? 0, icon: UserCheck },
    { label: 'Recruiters', value: stats.recruiters?.total ?? 0, icon: Briefcase },
    { label: 'Verified', value: stats.recruiters?.verified ?? 0, icon: CheckCircle2 },
    { label: 'Pending Review', value: pendingCount, icon: AlertTriangle, highlightWarn: pendingCount > 0 },
    { label: 'Interviews', value: stats.interviews?.total ?? 0, icon: Video },
    { label: 'Completed', value: stats.interviews?.completed ?? 0, icon: Clock },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
      {kpis.map((kpi) => {
        const Icon = kpi.icon;
        return (
          <div
            key={kpi.label}
            className="erp-card p-3.5 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-1.5 mb-2">
              <span className="text-xs font-medium text-[var(--text-muted)] truncate">
                {kpi.label}
              </span>
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  kpi.highlightWarn
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-[var(--accent-primary)]'
                }`}
              />
            </div>
            <p className="text-xl font-semibold text-[var(--text-primary)] tabular-nums">
              {kpi.value}
            </p>
          </div>
        );
      })}
    </div>
  );
}
