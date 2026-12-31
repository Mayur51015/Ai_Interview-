import { Users, Clock, CalendarCheck, Award } from 'lucide-react';

/**
 * RecruitmentStatsGrid Component
 */
export default function RecruitmentStatsGrid({ stats = {}, loading = false }) {
  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="erp-card p-5 animate-pulse">
            <div className="w-24 h-3 bg-[var(--surface-hover)] rounded mb-2" />
            <div className="w-16 h-6 bg-[var(--surface-hover)] rounded" />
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
      hint: 'Verified candidate accounts',
    },
    {
      label: 'Pending Requests',
      value: stats.pendingRequests ?? 0,
      icon: Clock,
      hint: stats.pendingRequests > 0 ? 'Awaiting your response' : 'No active offers',
    },
    {
      label: 'Scheduled Interviews',
      value: stats.scheduledInterviews ?? 0,
      icon: CalendarCheck,
      hint: 'Confirmed live sessions',
    },
    {
      label: 'Completed Evaluations',
      value: stats.completedEvaluations ?? 0,
      icon: Award,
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
            className="erp-card p-4 sm:p-5 flex items-center justify-between gap-3"
          >
            <div>
              <p className="text-xs font-medium text-[var(--text-muted)]">
                {stat.label}
              </p>
              <p className="text-2xl font-semibold text-[var(--text-primary)] mt-1 tabular-nums">
                {stat.value}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                {stat.hint}
              </p>
            </div>

            <div className="w-10 h-10 rounded-lg bg-[var(--accent-subtle)] border border-[var(--accent-border)] text-[var(--accent-primary)] flex items-center justify-center shrink-0">
              <Icon className="w-4 h-4" />
            </div>
          </div>
        );
      })}
    </div>
  );
}
