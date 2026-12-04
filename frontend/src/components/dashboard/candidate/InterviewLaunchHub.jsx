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
          badgeColor: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25',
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
          badgeColor: 'bg-[var(--glass-hover)] text-[var(--text-primary)] border-[var(--glass-border-strong)]',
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
          badgeColor: 'bg-[var(--glass-hover)] text-[var(--text-primary)] border-[var(--glass-border-strong)]',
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
          badgeColor: 'bg-[var(--glass-surface-strong)] text-[var(--text-secondary)] border-[var(--glass-border)]',
          completedCount: behavioralStats.completedCount || 0,
          latestScore: behavioralStats.latestScore || null,
          lastDate: behavioralStats.lastPracticeDate || null,
        },
      ];

  return (
    <div className="space-y-4 font-sans">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[var(--text-primary)] tracking-tight">
            AI Interview Launch Hub
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Role-personalized simulations benchmarked against industry evaluation rubrics
          </p>
        </div>
      </div>

      {/* Role-Aware Practice Recommendation Card */}
      <div className="glass-card-strong p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] flex items-center justify-center shrink-0 shadow-xs">
              <Target className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">
                  Target Role Recommendation: {domainRec.domainTitle}
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-[var(--glass-surface)] border border-[var(--glass-border)] text-[var(--text-primary)]">
                  {domainRec.badge}
                </span>
              </div>
              <p className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] mt-1 leading-snug">
                {domainRec.primaryRecommendation}
              </p>
            </div>
          </div>
        </div>

        {/* Tailored Focus Topics */}
        <div className="mt-3.5 pt-3 border-t border-[var(--glass-border)] flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-bold text-[var(--text-muted)] flex items-center gap-1 shrink-0">
            <Sparkles className="w-3 h-3 text-amber-500" />
            Curated Focus Areas:
          </span>
          {domainRec.focusTopics.map((topic) => (
            <span
              key={topic}
              className="px-2.5 py-1 rounded-lg text-xs font-medium bg-[var(--glass-surface-strong)] text-[var(--text-primary)] border border-[var(--glass-border)] shadow-2xs"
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
              className="glass-card-hover p-5 flex flex-col justify-between group"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="w-11 h-11 rounded-xl bg-[var(--glass-hover)] border border-[var(--glass-border)] text-[var(--text-primary)] flex items-center justify-center shrink-0 group-hover:bg-[var(--btn-primary-bg)] group-hover:text-[var(--btn-primary-text)] transition-colors">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${hub.badgeColor}`}>
                    {hub.badge}
                  </span>
                </div>

                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] block">
                    {hub.tag}
                  </span>
                  <h3 className="text-sm font-bold text-[var(--text-primary)] mt-0.5">
                    {hub.title}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-1.5 leading-relaxed">
                    {hub.description}
                  </p>
                </div>

                {/* Real Practice Activity Indicators */}
                <div className="pt-2 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                  {hub.completedCount > 0 ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-primary)] bg-[var(--glass-surface-strong)] border border-[var(--glass-border)] px-2 py-0.5 rounded-md">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      {hub.completedCount} {hub.customCountLabel || (hub.completedCount === 1 ? 'Session' : 'Sessions')}
                    </span>
                  ) : (
                    <span className="text-[var(--text-muted)] italic">Not started yet</span>
                  )}

                  {hub.latestScore && (
                    <span className="font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-md">
                      Latest: {hub.latestScore}
                    </span>
                  )}

                  {hub.lastDate && (
                    <span className="inline-flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                      <Clock className="w-2.5 h-2.5" />
                      {new Date(hub.lastDate).toLocaleDateString()}
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-4 mt-2 border-t border-[var(--glass-border)]">
                <Link
                  to={hub.route}
                  className="glass-button w-full py-2.5 px-3 rounded-xl font-semibold text-xs hover:!bg-[var(--btn-primary-bg)] hover:!text-[var(--btn-primary-text)]"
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
