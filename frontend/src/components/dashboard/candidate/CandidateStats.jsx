import { BrainCircuit, Award, Clock, Flame } from 'lucide-react';

/**
 * CandidateStats Component
 * Uniform ERP metric tiles backed strictly by backend records.
 */
export default function CandidateStats({ overview = {}, loading = false }) {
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

  const completedAiMocks = overview.completedAiMocks ?? overview.totalInterviews ?? 0;
  const averageScore = overview.averageScore;
  const durationFormatted = overview.totalDurationFormatted || '0 mins';
  const currentStreak = overview.practiceStreakDays ?? overview.currentStreak ?? 0;

  const hasScore = averageScore !== null && averageScore !== undefined;

  const statItems = [
    {
      label: 'Completed AI Mocks',
      value: completedAiMocks,
      icon: BrainCircuit,
      hint: completedAiMocks === 0 ? 'Establish your baseline' : 'Evaluated sessions',
    },
    {
      label: 'Average Score',
      value: hasScore ? `${averageScore}%` : '—',
      icon: Award,
      hint: hasScore ? 'Across evaluated sessions' : 'No scored sessions yet',
    },
    {
      label: 'Practice Time',
      value: durationFormatted,
      icon: Clock,
      hint: 'Total recorded duration',
    },
    {
      label: 'Practice Streak',
      value: `${currentStreak} ${currentStreak === 1 ? 'Day' : 'Days'}`,
      icon: Flame,
      hint: currentStreak > 0 ? 'Active streak' : 'Practice today to start',
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {statItems.map((stat) => {
        const Icon = stat.icon;
        return (
          <div
            key={stat.label}
            className="erp-card p-4 sm:p-5 flex items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-xs font-medium text-[var(--text-muted)]">
                {stat.label}
              </p>
              <p className="text-2xl font-semibold text-[var(--text-primary)] mt-1 tabular-nums">
                {stat.value}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 truncate">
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
