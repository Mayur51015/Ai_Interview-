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
            className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 shadow-2xs animate-pulse"
          >
            <div className="w-8 h-8 rounded-xl bg-surface-200 dark:bg-surface-800 mb-3" />
            <div className="w-24 h-4 bg-surface-200 dark:bg-surface-800 rounded mb-2" />
            <div className="w-16 h-7 bg-surface-200 dark:bg-surface-800 rounded" />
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
      color: 'text-[#2563EB]',
      bg: 'bg-blue-50 dark:bg-blue-950/50',
      hint: completedAiMocks === 0 ? 'Establish your baseline' : 'Evaluated sessions',
    },
    {
      label: 'Average Score',
      value: hasScore ? `${averageScore}%` : '—',
      icon: Award,
      color: 'text-emerald-600 dark:text-emerald-400',
      bg: 'bg-emerald-50 dark:bg-emerald-950/50',
      hint: hasScore ? 'Authentic evaluation score' : 'No scored sessions yet',
    },
    {
      label: 'Practice Time',
      value: durationFormatted,
      icon: Clock,
      color: 'text-indigo-600 dark:text-indigo-400',
      bg: 'bg-indigo-50 dark:bg-indigo-950/50',
      hint: 'Recorded session duration',
    },
    {
      label: 'Practice Streak',
      value: `${currentStreak} ${currentStreak === 1 ? 'Day' : 'Days'}`,
      icon: Flame,
      color: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-50 dark:bg-amber-950/50',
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
            className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 shadow-2xs hover:border-surface-300 dark:hover:border-surface-700 transition-colors flex items-center justify-between"
          >
            <div>
              <p className="text-xs font-medium text-[#64748B] dark:text-surface-400">
                {stat.label}
              </p>
              <p className="text-2xl font-bold text-[#172033] dark:text-white mt-1 tracking-tight">
                {stat.value}
              </p>
              <p className="text-[11px] text-[#94A3B8] dark:text-surface-500 mt-0.5">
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
