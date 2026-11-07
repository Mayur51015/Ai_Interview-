import { Link } from 'react-router-dom';
import { BrainCircuit, Compass, Code2, ArrowUpRight, CheckCircle2, Clock } from 'lucide-react';

/**
 * InterviewLaunchHub Component
 * Primary workspace launcher for candidate's 3 core practice modalities.
 * Enriched with real backend practice activity and latest scores.
 */
export default function InterviewLaunchHub({ launchHub = {} }) {
  const technicalStats = launchHub?.technical || {};
  const behavioralStats = launchHub?.behavioral || {};
  const codingStats = launchHub?.coding || {};

  const hubs = [
    {
      title: 'Technical AI Mock Interview',
      tag: 'Core Preparation',
      description:
        'Practice role-tailored technical questions across algorithms, system design, and frameworks with real-time AI voice or text scoring.',
      route: '/interview',
      actionText: 'Launch Technical Mock',
      icon: BrainCircuit,
      badge: 'Interactive AI',
      badgeColor: 'bg-blue-50 text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-300 border-blue-200/50',
      completedCount: technicalStats.completedCount || 0,
      latestScore: technicalStats.latestScore || null,
      lastDate: technicalStats.lastPracticeDate || null,
    },
    {
      title: 'Behavioral HR Simulator (STAR)',
      tag: 'Executive & Soft Skills',
      description:
        'Master the STAR framework (Situation, Task, Action, Result) with simulated HR leadership scenarios and structured feedback.',
      route: '/hr-coach',
      actionText: 'Start STAR Coach',
      icon: Compass,
      badge: 'STAR Method',
      badgeColor: 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200/50',
      completedCount: behavioralStats.completedCount || 0,
      latestScore: behavioralStats.latestScore || null,
      lastDate: behavioralStats.lastPracticeDate || null,
    },
    {
      title: 'Coding Playground',
      tag: 'Hands-on Engineering',
      description:
        'Write, execute, and debug code in a live in-browser code editor with automated test cases and time/space complexity analysis.',
      route: '/coding',
      actionText: 'Open Coding Lab',
      icon: Code2,
      badge: 'Live Execution',
      badgeColor: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200/50',
      completedCount: codingStats.submissionCount || 0,
      latestScore: null,
      lastDate: codingStats.lastPracticeDate || null,
      customCountLabel: 'Submissions',
    },
  ];

  return (
    <div className="space-y-3 font-sans">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[#172033] dark:text-white tracking-tight">
            AI Interview Launch Hub
          </h2>
          <p className="text-xs text-[#64748B] dark:text-surface-400 mt-0.5">
            Select a specialized simulation mode to practice and benchmark your performance
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {hubs.map((hub) => {
          const Icon = hub.icon;
          return (
            <div
              key={hub.route || hub.title}
              className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 shadow-2xs hover:border-[#2563EB]/40 dark:hover:border-blue-500/40 hover:shadow-xs transition-all flex flex-col justify-between group"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="w-11 h-11 rounded-xl bg-surface-100 dark:bg-surface-800 text-[#1E3A5F] dark:text-blue-400 flex items-center justify-center shrink-0 group-hover:bg-[#1E3A5F] group-hover:text-white transition-colors">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${hub.badgeColor}`}>
                    {hub.badge}
                  </span>
                </div>

                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] dark:text-surface-400 block">
                    {hub.tag}
                  </span>
                  <h3 className="text-sm font-bold text-[#172033] dark:text-white mt-0.5">
                    {hub.title}
                  </h3>
                  <p className="text-xs text-[#64748B] dark:text-surface-400 mt-1.5 leading-relaxed">
                    {hub.description}
                  </p>
                </div>

                {/* Real Practice Activity Indicators */}
                <div className="pt-2 flex flex-wrap items-center gap-2 text-[11px] text-[#64748B] dark:text-surface-400">
                  {hub.completedCount > 0 ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#172033] dark:text-surface-200 bg-surface-100 dark:bg-surface-800 px-2 py-0.5 rounded-md">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      {hub.completedCount} {hub.customCountLabel || (hub.completedCount === 1 ? 'Session' : 'Sessions')}
                    </span>
                  ) : (
                    <span className="text-surface-400 italic">Not started yet</span>
                  )}

                  {hub.latestScore && (
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-md">
                      Latest: {hub.latestScore}
                    </span>
                  )}

                  {hub.lastDate && (
                    <span className="inline-flex items-center gap-1 text-[10px] text-surface-400">
                      <Clock className="w-2.5 h-2.5" />
                      {new Date(hub.lastDate).toLocaleDateString()}
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-4 mt-2 border-t border-surface-100 dark:border-surface-800">
                <Link
                  to={hub.route}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl font-semibold text-xs bg-surface-50 dark:bg-surface-800 text-[#172033] dark:text-white border border-surface-200 dark:border-surface-700 hover:bg-[#2563EB] hover:text-white hover:border-[#2563EB] transition-colors shadow-2xs"
                >
                  <span>{hub.actionText}</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
