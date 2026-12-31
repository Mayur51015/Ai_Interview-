import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { BrainCircuit, Compass, ArrowUpRight, CheckCircle2, Clock, Target, ShieldCheck, Briefcase } from 'lucide-react';
import { taxonomyAPI } from '../../../api';

/**
 * InterviewLaunchHub Component
 */
export default function InterviewLaunchHub({ launchHub = {}, profile = {} }) {
  const [fetchedRec, setFetchedRec] = useState(null);

  useEffect(() => {
    if (profile?.domainRecommendations) return undefined;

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
          setFetchedRec(res.data.data.recommendations);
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

  const recommendations = profile?.domainRecommendations || fetchedRec;

  const domainRec = recommendations || {
    domainTitle:
      profile?.careerTrack === 'NON_TECHNICAL'
        ? 'Business & Operations Practice'
        : 'Technical Engineering Preparation',
    primaryRecommendation:
      'Practice role-tailored technical and behavioral scenarios to benchmark readiness.',
    focusTopics: ['Interview Practice', 'Scenario Analysis', 'Domain Knowledge', 'Communication'],
    badge: profile?.careerTrack === 'NON_TECHNICAL' ? 'Non-Technical Track' : 'Technical Track',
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
          description: isSeniorOrLead
            ? 'Master high-stakes stakeholder negotiations, leadership dilemmas, budget governance, and situational judgment using the STAR framework.'
            : 'Master the STAR framework (Situation, Task, Action, Result) across client discovery, collaboration, and workplace problem solving.',
          route: '/hr-coach',
          actionText: 'Start Situational Coach',
          icon: Compass,
          badge: domainRec.badge || 'Recommended',
          completedCount: behavioralStats.completedCount || 0,
          latestScore: behavioralStats.latestScore || null,
          lastDate: behavioralStats.lastPracticeDate || null,
        },
        {
          title: 'AI Domain & Case Interview',
          tag: 'Functional Expertise',
          description: isSeniorOrLead
            ? 'Practice executive domain strategy, business case defenses, unit economics, and operational leadership with AI rubric scoring.'
            : 'Practice scenario-based interviews tailored to Sales, Marketing, HR, Finance, or Operations with AI scoring.',
          route: '/interview',
          actionText: 'Launch Case Interview',
          icon: BrainCircuit,
          badge: 'Domain Assessment',
          completedCount: technicalStats.completedCount || 0,
          latestScore: technicalStats.latestScore || null,
          lastDate: technicalStats.lastPracticeDate || null,
        },
      ]
    : [
        {
          title: 'Technical AI Mock Interview',
          tag: 'Core Preparation',
          description: isSeniorOrLead
            ? 'Practice distributed system design, architectural scalability, concurrency tradeoffs, and technical leadership with AI scoring.'
            : 'Practice role-tailored technical questions across algorithms, system design, and frameworks with real-time evaluation.',
          route: '/interview',
          actionText: 'Launch Technical Mock',
          icon: BrainCircuit,
          badge: domainRec.badge || 'Recommended',
          completedCount: technicalStats.completedCount || 0,
          latestScore: technicalStats.latestScore || null,
          lastDate: technicalStats.lastPracticeDate || null,
        },
        {
          title: 'Behavioral HR Simulator (STAR)',
          tag: 'Behavioral & Soft Skills',
          description: isSeniorOrLead
            ? 'Practice engineering leadership communication, cross-functional alignment, and stakeholder management under pressure.'
            : 'Master the STAR framework (Situation, Task, Action, Result) with structured behavioral scenarios and feedback.',
          route: '/hr-coach',
          actionText: 'Start STAR Coach',
          icon: Compass,
          badge: 'STAR Method',
          completedCount: behavioralStats.completedCount || 0,
          latestScore: behavioralStats.latestScore || null,
          lastDate: behavioralStats.lastPracticeDate || null,
        },
      ];

  const allHubs = [
    ...hubs,
    {
      title: 'Project Defense & Viva Simulator',
      tag: 'Project & Architecture Defense',
      description:
        'Defend your academic or personal projects across architecture, database choices, security, scaling, and personal contribution with adaptive viva follow-ups.',
      route: '/project-defense',
      actionText: 'Start Project Defense',
      icon: ShieldCheck,
      badge: '6-Area Defense Report',
      completedCount: 0,
      latestScore: null,
      lastDate: null,
    },
    {
      title: 'Role Blueprints from JD',
      tag: 'Job Preparation Blueprint',
      description:
        'Extract required skills, tools, competencies, and competency-mapped practice questions from any Job Description or role framework.',
      route: '/blueprints',
      actionText: 'Build Role Blueprint',
      icon: Briefcase,
      badge: 'JD → Mock Pipeline',
      completedCount: 0,
      latestScore: null,
      lastDate: null,
    },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h2 className="erp-section-title">
          Interview Practice Modules
        </h2>
        <p className="text-xs text-[var(--text-muted)] mt-0.5">
          Role-aligned practice sessions benchmarked against structured evaluation rubrics
        </p>
      </div>

      {/* Role-Aware Recommendation Strip */}
      <div className="erp-card p-4 sm:p-5 space-y-3">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-[var(--accent-subtle)] border border-[var(--accent-border)] text-[var(--accent-primary)] flex items-center justify-center shrink-0">
            <Target className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-semibold text-[var(--accent-primary)]">
                Recommended Focus: {domainRec.domainTitle}
              </span>
              <span className="badge-neutral text-[11px]">
                {domainRec.badge}
              </span>
            </div>
            <p className="text-[13px] font-medium text-[var(--text-primary)] mt-1 leading-snug">
              {domainRec.primaryRecommendation}
            </p>
          </div>
        </div>

        <div className="pt-3 border-t border-[var(--border-color)] flex items-center gap-2 flex-wrap">
          <span className="text-xs font-medium text-[var(--text-muted)] shrink-0">
            Focus Topics:
          </span>
          {(domainRec.focusTopics || []).map((topic) => (
            <span
              key={topic}
              className="px-2.5 py-0.5 rounded-md text-xs bg-[var(--surface-subtle)] text-[var(--text-secondary)] border border-[var(--border-color)]"
            >
              {topic}
            </span>
          ))}
        </div>
      </div>

      {/* Practice & Preparation Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {allHubs.map((hub) => {
          const Icon = hub.icon;
          return (
            <div
              key={hub.route || hub.title}
              className="erp-card-hover p-5 flex flex-col justify-between group"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="w-10 h-10 rounded-lg bg-[var(--accent-subtle)] border border-[var(--accent-border)] text-[var(--accent-primary)] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="badge-neutral text-[11px]">
                    {hub.badge}
                  </span>
                </div>

                <div>
                  <span className="text-[11px] font-medium text-[var(--text-muted)] block">
                    {hub.tag}
                  </span>
                  <h3 className="erp-card-title mt-0.5">
                    {hub.title}
                  </h3>
                  <p className="text-[13px] text-[var(--text-secondary)] mt-1.5 leading-relaxed">
                    {hub.description}
                  </p>
                </div>

                <div className="pt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                  {hub.completedCount > 0 ? (
                    <span className="badge-neutral tabular-nums">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                      {hub.completedCount} {hub.completedCount === 1 ? 'Session' : 'Sessions'}
                    </span>
                  ) : (
                    <span className="text-[var(--text-muted)] text-xs">Not started yet</span>
                  )}

                  {hub.latestScore && (
                    <span className="badge-success tabular-nums">
                      Latest: {hub.latestScore}
                    </span>
                  )}

                  {hub.lastDate && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                      <Clock className="w-3 h-3" />
                      {new Date(hub.lastDate).toLocaleDateString()}
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-4 mt-3 border-t border-[var(--border-color)]">
                <Link
                  to={hub.route}
                  className="btn-secondary w-full py-2 px-3 text-xs font-semibold hover:!bg-[var(--btn-primary-bg)] hover:!text-white hover:!border-transparent"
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
