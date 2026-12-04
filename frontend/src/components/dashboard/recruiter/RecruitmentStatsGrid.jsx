import { Users, Clock, CalendarCheck, Award } from 'lucide-react';

/**
 * RecruitmentStatsGrid Component
 * Displays 4 compact metrics backed strictly by real database counts.
 * No fabricated statistics or fake pipeline metrics.
 */
export default function RecruitmentStatsGrid({ stats = {}, loading = false }) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="glass-card p-5 animate-pulse"
          >
            <div className="w-8 h-8 rounded-xl bg-[var(--glass-hover)] mb-3" />
            <div className="w-24 h-4 bg-[var(--glass-hover)] rounded mb-2" />
            <div className="w-16 h-7 bg-[var(--glass-hover)] rounded" />
          </div>
        ))}
      </div>
    );
  }

  const items = [
    {
      label: 'Registered Candidates',
      value: stats.registeredCandidates ?? stats.pipelineCandidates ?? 0,
      icon: Users,
      color: 'text-[var(--text-primary)]',
      bg: 'bg-[var(--glass-hover)] border border-[var(--glass-border)]',
      hint: 'Verified candidate accounts',
    },
    {
      label: 'Pending Requests',
      value: stats.pendingRequests ?? 0,
      icon: Clock,
      color: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-500/15 border border-amber-500/25',
      hint: stats.pendingRequests > 0 ? 'Awaiting your response' : 'No active offers',
    },
    {
      label: 'Scheduled Interviews',
      value: stats.scheduledInterviews ?? 0,
      icon: CalendarCheck,
      color: 'text-emerald-600 dark:text-emerald-400',
      bg: 'bg-emerald-500/15 border border-emerald-500/25',
      hint: 'Confirmed live mock sessions',
    },
    {
      label: 'Completed Evaluations',
      value: stats.completedEvaluations ?? 0,
      icon: Award,
      color: 'text-[var(--text-primary)]',
      bg: 'bg-[var(--glass-hover)] border border-[var(--glass-border)]',
      hint: 'Submitted candidate rubrics',
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {items.map((stat) => {
        const Icon = stat.icon;
        return (
          <div
            key={stat.label}
            className="glass-card-hover p-5 flex items-center justify-between"
          >
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                {stat.label}
              </p>
              <p className="text-2xl font-bold text-[var(--text-primary)] mt-1 tracking-tight">
                {stat.value}
              </p>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                {stat.hint}
              </p>
            </div>

            <div className={`w-12 h-12 rounded-2xl ${stat.bg} ${stat.color} flex items-center justify-center shrink-0 shadow-2xs`}>
              <Icon className="w-5 h-5" />
            </div>
          </div>
        );
      })}
    </div>
  );
}

