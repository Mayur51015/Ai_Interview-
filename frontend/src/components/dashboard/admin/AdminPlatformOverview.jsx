import { Users, UserCheck, Briefcase, Video, CheckCircle2, Clock, AlertTriangle } from 'lucide-react';

/**
 * AdminPlatformOverview Component
 * Displays 7 genuine platform KPIs backed by real database counts.
 * Strictly avoids double-counting or simulated data.
 */
export default function AdminPlatformOverview({ stats = {}, loading = false }) {
  if (loading) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        {[1, 2, 3, 4, 5, 6, 7].map((i) => (
          <div
            key={i}
            className="glass-card p-4 animate-pulse"
          >
            <div className="w-6 h-6 rounded-lg bg-[var(--glass-hover)] mb-2" />
            <div className="w-16 h-3 bg-[var(--glass-hover)] rounded mb-1" />
            <div className="w-10 h-6 bg-[var(--glass-hover)] rounded" />
          </div>
        ))}
      </div>
    );
  }

  const kpis = [
    {
      label: 'Total Users',
      value: stats.users?.total ?? 0,
      icon: Users,
      color: 'text-[var(--text-primary)]',
      bg: 'bg-[var(--glass-hover)] border border-[var(--glass-border)]',
    },
    {
      label: 'Candidates',
      value: stats.candidates?.total ?? 0,
      icon: UserCheck,
      color: 'text-[var(--text-primary)]',
      bg: 'bg-[var(--glass-hover)] border border-[var(--glass-border)]',
    },
    {
      label: 'Recruiters',
      value: stats.recruiters?.total ?? 0,
      icon: Briefcase,
      color: 'text-[var(--text-primary)]',
      bg: 'bg-[var(--glass-hover)] border border-[var(--glass-border)]',
    },
    {
      label: 'Verified Recruiters',
      value: stats.recruiters?.verified ?? 0,
      icon: CheckCircle2,
      color: 'text-emerald-600 dark:text-emerald-400',
      bg: 'bg-emerald-500/15 border border-emerald-500/25',
    },
    {
      label: 'Pending Approvals',
      value: stats.recruiters?.pending ?? 0,
      icon: AlertTriangle,
      color: (stats.recruiters?.pending ?? 0) > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-[var(--text-muted)]',
      bg: (stats.recruiters?.pending ?? 0) > 0 ? 'bg-amber-500/15 border border-amber-500/25' : 'bg-[var(--glass-hover)] border border-[var(--glass-border)]',
    },
    {
      label: 'Total Interviews',
      value: stats.interviews?.total ?? 0,
      icon: Video,
      color: 'text-[var(--text-primary)]',
      bg: 'bg-[var(--glass-hover)] border border-[var(--glass-border)]',
    },
    {
      label: 'Completed Sessions',
      value: stats.interviews?.completed ?? 0,
      icon: Clock,
      color: 'text-emerald-600 dark:text-emerald-400',
      bg: 'bg-emerald-500/15 border border-emerald-500/25',
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
      {kpis.map((kpi) => {
        const Icon = kpi.icon;
        return (
          <div
            key={kpi.label}
            className="glass-card-hover p-4 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-1 mb-2">
              <span className="text-[11px] font-semibold text-[var(--text-muted)] truncate">
                {kpi.label}
              </span>
              <div className={`w-7 h-7 rounded-lg ${kpi.bg} ${kpi.color} flex items-center justify-center shrink-0`}>
                <Icon className="w-3.5 h-3.5" />
              </div>
            </div>
            <p className="text-xl font-bold text-[var(--text-primary)] tracking-tight">
              {kpi.value}
            </p>
          </div>
        );
      })}
    </div>
  );
}

