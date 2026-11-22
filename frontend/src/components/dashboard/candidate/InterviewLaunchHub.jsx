import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { BrainCircuit, Compass, ArrowUpRight, CheckCircle2, Clock, Target, Sparkles } from 'lucide-react';
import { taxonomyAPI } from '../../../api';

/**
 * InterviewLaunchHub Component
 * Primary workspace launcher for candidate's core practice modalities.
 * Personalizes recommendation cards and actionable focus areas based on
 * authoritative backend recommendations (careerTrack, targetRole, experienceLevel).
 */
export default function InterviewLaunchHub({ launchHub = {}, profile = {} }) {
  const [recommendations, setRecommendations] = useState(profile?.domainRecommendations || null);

  useEffect(() => {
    if (profile?.domainRecommendations) {
      setRecommendations(profile.domainRecommendations);
      return;
    }

    let isMounted = true;
    taxonomyAPI
      .getRecommendations({
        careerTrack: profile?.careerTrack,
        experienceLevel: profile?.experienceLevel,
        targetRoleId: profile?.targetRoleId,
        targetRole: profile?.targetRole,
        customRoleTitle: profile?.customRoleTitle,
        functionalDomain: profile?.functionalDomain,
      })
      .then((res) => {
        if (isMounted && res.data?.data?.recommendations) {
          setRecommendations(res.data.data.recommendations);
        }
      })
      .catch((err) => {
        console.debug('Could not fetch recommendations:', err.message);
      });

    return () => {
      isMounted = false;
    };
  }, [
    profile?.careerTrack,
    profile?.experienceLevel,
    profile?.targetRoleId,
    profile?.targetRole,
    profile?.customRoleTitle,
    profile?.functionalDomain,
    profile?.domainRecommendations,
  ]);

  const domainRec = recommendations || {
    domainTitle:
      profile?.careerTrack === 'NON_TECHNICAL'
        ? 'Business & Operations Leadership'
        : 'Technical Engineering Mastery',
    primaryRecommendation:
      'Practice role-tailored technical and behavioral scenarios to benchmark readiness.',
    focusTopics: ['Interview Practice', 'Scenario Analysis', 'Domain Knowledge', 'Communication'],
    badge: profile?.careerTrack === 'NON_TECHNICAL' ? 'Non-Technical Practice' : 'Technical Practice',
  };

  const technicalStats = launchHub?.technical || {};
  const behavioralStats = launchHub?.behavioral || {};
  const track = profile?.careerTrack || 'TECHNICAL';
  const isNonTech = track === 'NON_TECHNICAL';
  const isSeniorOrLead =
    profile?.experienceLevel === 'SENIOR' || profile?.experienceLevel === 'LEADERSHIP';

  const hubs = isNonTech
    ? [
        {
          title: 'Behavioral & Situational Simulator (STAR)',
          tag: 'Primary Commercial Simulation',
          description:
            isSeniorOrLead
              ? 'Master high-stakes stakeholder negotiations, team leadership dilemmas, budget governance, and situational judgment using the STAR framework.'
              : 'Master the STAR framework (Situation, Task, Action, Result) across client discovery, cross-functional collaboration, and workplace conflict resolution.',
          route: '/hr-coach',
          actionText: 'Start Situational Coach',
          icon: Compass,
          badge: domainRec.badge || 'Recommended for Non-Tech',
          badgeColor: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200/50',
          completedCount: behavioralStats.completedCount || 0,
          latestScore: behavioralStats.latestScore || null,
          lastDate: behavioralStats.lastPracticeDate || null,
        },
        {
          title: 'AI Domain & Case Interview',
          tag: 'Functional Expertise',
          description:
            isSeniorOrLead
              ? 'Practice executive domain strategy, business case defenses, unit economics, and operational leadership with real-time AI evaluation.'
              : 'Practice scenario-based interviews tailored to Sales, Marketing, HR policies, Finance, or Operations with real-time AI scoring.',
          route: '/interview',
          actionText: 'Launch Case Interview',
          icon: BrainCircuit,
          badge: 'Domain Assessment',
          badgeColor: 'bg-blue-50 text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-300 border-blue-200/50',
          completedCount: technicalStats.completedCount || 0,
          latestScore: technicalStats.latestScore || null,
          lastDate: technicalStats.lastPracticeDate || null,
        },
      ]
    : [
        {
          title: 'Technical AI Mock Interview',
          tag: 'Core Preparation',
          description:
            isSeniorOrLead
              ? 'Practice complex distributed system design, architectural scalability, concurrency tradeoffs, and engineering leadership with real-time AI evaluation.'
              : 'Practice role-tailored technical questions across algorithms, system design, and frameworks with real-time AI voice or text scoring.',
          route: '/interview',
          actionText: 'Launch Technical Mock',
          icon: BrainCircuit,
          badge: domainRec.badge || 'Recommended for Technical',
          badgeColor: 'bg-blue-50 text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-300 border-blue-200/50',
          completedCount: technicalStats.completedCount || 0,
          latestScore: technicalStats.latestScore || null,
          lastDate: technicalStats.lastPracticeDate || null,
        },
        {
          title: 'Behavioral HR Simulator (STAR)',
          tag: 'Executive & Soft Skills',
          description:
            isSeniorOrLead
              ? 'Master engineering leadership communication, cross-functional alignment, and stakeholder management under pressure.'
              : 'Master the STAR framework (Situation, Task, Action, Result) with simulated engineering collaboration scenarios and structured feedback.',
          route: '/hr-coach',
          actionText: 'Start STAR Coach',
          icon: Compass,
          badge: 'STAR Method',
          badgeColor: 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border-purple-200/50',
          completedCount: behavioralStats.completedCount || 0,
          latestScore: behavioralStats.latestScore || null,
          lastDate: behavioralStats.lastPracticeDate || null,
        },
      ];

  return (
    <div className="space-y-4 font-sans">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[#172033] dark:text-white tracking-tight">
            AI Interview Launch Hub
          </h2>
          <p className="text-xs text-[#64748B] dark:text-surface-400 mt-0.5">
            Role-personalized simulations benchmarked against industry evaluation rubrics
          </p>
        </div>
      </div>

      {/* Role-Aware Practice Recommendation Card */}
      <div className="bg-gradient-to-r from-blue-50/70 via-indigo-50/50 to-white dark:from-surface-900 dark:to-surface-850 border border-blue-200/60 dark:border-surface-800 rounded-2xl p-4 sm:p-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Target className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-[#1E3A5F] dark:text-blue-300 uppercase tracking-wider">
                  Target Role Recommendation: {domainRec.domainTitle}
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-white dark:bg-surface-800 border border-blue-200 dark:border-surface-700 text-[#2563EB] dark:text-blue-300">
                  {domainRec.badge}
                </span>
              </div>
              <p className="text-xs sm:text-sm font-semibold text-[#172033] dark:text-white mt-1 leading-snug">
                {domainRec.primaryRecommendation}
              </p>
            </div>
          </div>
        </div>

        {/* Tailored Focus Topics */}
        <div className="mt-3.5 pt-3 border-t border-blue-100 dark:border-surface-800 flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-bold text-[#64748B] dark:text-surface-400 flex items-center gap-1 shrink-0">
            <Sparkles className="w-3 h-3 text-amber-500" />
            Curated Focus Areas:
          </span>
          {domainRec.focusTopics.map((topic) => (
            <span
              key={topic}
              className="px-2.5 py-1 rounded-lg text-xs font-medium bg-white dark:bg-surface-800 text-[#172033] dark:text-surface-200 border border-surface-200 dark:border-surface-700 shadow-2xs"
            >
              {topic}
            </span>
          ))}
        </div>
      </div>

      {/* Primary Simulation Modalities */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
