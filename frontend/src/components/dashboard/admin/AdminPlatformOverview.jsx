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
            className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-xl p-4 shadow-2xs animate-pulse"
          >
            <div className="w-6 h-6 rounded-lg bg-surface-200 dark:bg-surface-800 mb-2" />
            <div className="w-16 h-3 bg-surface-200 dark:bg-surface-800 rounded mb-1" />
            <div className="w-10 h-6 bg-surface-200 dark:bg-surface-800 rounded" />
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
      color: 'text-[#2563EB]',
      bg: 'bg-blue-50 dark:bg-blue-950/50',
    },
    {
      label: 'Candidates',
      value: stats.candidates?.total ?? 0,
      icon: UserCheck,
      color: 'text-indigo-600 dark:text-indigo-400',
      bg: 'bg-indigo-50 dark:bg-indigo-950/50',
    },
    {
      label: 'Recruiters',
      value: stats.recruiters?.total ?? 0,
      icon: Briefcase,
      color: 'text-purple-600 dark:text-purple-400',
      bg: 'bg-purple-50 dark:bg-purple-950/50',
    },
    {
      label: 'Verified Recruiters',
      value: stats.recruiters?.verified ?? 0,
      icon: CheckCircle2,
      color: 'text-emerald-600 dark:text-emerald-400',
      bg: 'bg-emerald-50 dark:bg-emerald-950/50',
    },
    {
      label: 'Pending Approvals',
      value: stats.recruiters?.pending ?? 0,
      icon: AlertTriangle,
      color: (stats.recruiters?.pending ?? 0) > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400',
      bg: (stats.recruiters?.pending ?? 0) > 0 ? 'bg-amber-50 dark:bg-amber-950/50' : 'bg-surface-100 dark:bg-surface-800',
    },
    {
      label: 'Total Interviews',
      value: stats.interviews?.total ?? 0,
      icon: Video,
      color: 'text-cyan-600 dark:text-cyan-400',
      bg: 'bg-cyan-50 dark:bg-cyan-950/50',
    },
    {
      label: 'Completed Sessions',
      value: stats.interviews?.completed ?? 0,
      icon: Clock,
      color: 'text-teal-600 dark:text-teal-400',
      bg: 'bg-teal-50 dark:bg-teal-950/50',
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
      {kpis.map((kpi) => {
        const Icon = kpi.icon;
        return (
          <div
            key={kpi.label}
            className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-xl p-4 shadow-2xs hover:border-surface-300 dark:hover:border-surface-700 transition-colors flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-1 mb-2">
              <span className="text-[11px] font-semibold text-[#64748B] dark:text-surface-400 truncate">
                {kpi.label}
              </span>
              <div className={`w-7 h-7 rounded-lg ${kpi.bg} ${kpi.color} flex items-center justify-center shrink-0`}>
                <Icon className="w-3.5 h-3.5" />
              </div>
            </div>
            <p className="text-xl font-bold text-[#172033] dark:text-white tracking-tight">
              {kpi.value}
            </p>
          </div>
        );
      })}
    </div>
  );
}

