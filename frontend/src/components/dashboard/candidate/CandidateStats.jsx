import { BrainCircuit, Award, Clock, Flame } from 'lucide-react';

/**
 * CandidateStats Component
 * Displays 4 core performance metrics backed strictly by real backend data.
 * No fabricated statistics or artificial readiness scores.
 */
export default function CandidateStats({ overview = {}, loading = false }) {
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
      color: 'text-[var(--text-primary)]',
      bg: 'bg-[var(--glass-hover)] border border-[var(--glass-border)]',
      hint: completedAiMocks === 0 ? 'Establish your baseline' : 'Evaluated sessions',
    },
    {
      label: 'Average Score',
      value: hasScore ? `${averageScore}%` : '—',
      icon: Award,
      color: 'text-emerald-600 dark:text-emerald-400',
      bg: 'bg-emerald-500/10 border border-emerald-500/20',
      hint: hasScore ? 'Authentic evaluation score' : 'No scored sessions yet',
    },
    {
      label: 'Practice Time',
      value: durationFormatted,
      icon: Clock,
      color: 'text-[var(--text-primary)]',
      bg: 'bg-[var(--glass-hover)] border border-[var(--glass-border)]',
      hint: 'Recorded session duration',
    },
    {
      label: 'Practice Streak',
      value: `${currentStreak} ${currentStreak === 1 ? 'Day' : 'Days'}`,
      icon: Flame,
      color: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-500/10 border border-amber-500/20',
      hint: currentStreak > 0 ? 'Consistent practice' : 'Practice today to start',
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {statItems.map((stat) => {
        const Icon = stat.icon;
        return (
          <div
            key={stat.label}
            className="glass-card-hover p-5 flex items-center justify-between"
          >
            <div>
              <p className="text-xs font-medium text-[var(--text-muted)]">
                {stat.label}
              </p>
              <p className="text-2xl font-bold text-[var(--text-primary)] mt-1 tracking-tight">
                {stat.value}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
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
