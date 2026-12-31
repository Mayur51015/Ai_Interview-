import { useState } from 'react';
import {
  LayoutDashboard,
  MessageSquareText,
  FileCheck2,
  BarChart3,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Quote,
  Mic,
  Target,
} from 'lucide-react';

const SHOWCASE_TABS = [
  {
    id: 'dashboard',
    label: 'Student Dashboard',
    route: '/candidate/dashboard',
    icon: LayoutDashboard,
    caption:
      'Unified candidate workspace displaying onboarding profile context, interview launchers, resume ATS status, and recent reports.',
  },
  {
    id: 'interview',
    label: 'AI Interview Workspace',
    route: '/interview',
    icon: MessageSquareText,
    caption:
      'Focused practice interface with role-tuned prompts, text or voice response input, and adaptive follow-up logic.',
  },
  {
    id: 'resume',
    label: 'Resume Analysis Results',
    route: '/resume',
    icon: FileCheck2,
    caption:
      'ATS analysis, skill extraction, job description keyword matching, and reviewed synchronization back to your profile.',
  },
  {
    id: 'report',
    label: 'Interview Performance Reports',
    route: '/reports',
    icon: BarChart3,
    caption:
      'Weighted 0–10 rubric scorecard citing answer evidence, key strengths, missing concepts, and next focus drills.',
  },
];

/**
 * Section 7: Platform Preview (#preview)
 * Interactive interface previews mirroring real MaVi modules in the ERP visual system.
 */
export default function ProductShowcaseSection() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const activeConfig = SHOWCASE_TABS.find((t) => t.id === activeTab) || SHOWCASE_TABS[0];

  return (
    <section id="preview" className="scroll-mt-16 py-14 lg:py-16 bg-[var(--surface-card)] border-b border-[var(--border-color)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-8">
          <div className="max-w-2xl">
            <span className="badge-primary mb-2.5">Platform Preview</span>
            <h2 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
              Explore the Mavi-AI Experience
            </h2>
            <p className="mt-2 text-sm text-[var(--text-secondary)] leading-relaxed">
              Switch through interactive previews of the Student Dashboard, AI Interview Workspace, Resume Analysis Results, and Performance Reports.
            </p>
          </div>

          {/* 4 Module Switcher Tabs */}
          <div
            role="tablist"
            aria-label="Platform preview views"
            className="flex flex-wrap gap-1 p-1 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-color)] self-start lg:self-auto"
          >
            {SHOWCASE_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    isActive
                      ? 'bg-[var(--btn-primary-bg)] text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Browser Frame Container */}
        <div className="rounded-lg erp-panel-elevated p-2 sm:p-3">
          <div className="rounded-md border border-[var(--border-color)] bg-[var(--bg-canvas)] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[var(--surface-card)] border-b border-[var(--border-color)]">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  {activeConfig.label}
                </span>
                <span className="text-[11px] font-mono text-[var(--text-muted)]">
                  {activeConfig.route}
                </span>
              </div>
              <span className="badge-neutral text-[11px]">
                Sample Interface Preview
              </span>
            </div>

            <div className="p-4 sm:p-6">
              {activeTab === 'dashboard' && <DashboardPreviewPanel />}
              {activeTab === 'interview' && <InterviewPreviewPanel />}
              {activeTab === 'resume' && <ResumePreviewPanel />}
              {activeTab === 'report' && <ReportPreviewPanel />}
            </div>
          </div>

          <p className="mt-2.5 px-1 text-xs text-[var(--text-muted)]">{activeConfig.caption}</p>
        </div>
      </div>
    </section>
  );
}

function DashboardPreviewPanel() {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="erp-card p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Career Direction</p>
          <p className="text-sm font-semibold text-[var(--text-primary)] mt-1">
            Technical Track · Mid-Level
          </p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Target Role configured via onboarding
          </p>
        </div>
        <div className="erp-card p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Practice Activity</p>
          <p className="text-sm font-semibold text-[var(--text-primary)] mt-1">
            Session History &amp; Score Trend
          </p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Logged live after each completed interview
          </p>
        </div>
        <div className="erp-card p-4">
          <p className="text-xs font-medium text-[var(--text-muted)]">Resume Readiness</p>
          <p className="text-sm font-semibold text-[var(--text-primary)] mt-1">
            ATS &amp; Skill Gap Diagnostics
          </p>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            Synced safely from uploaded versions
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="erp-card p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-primary)]">
              Recommended Interview Launchers
            </span>
            <span className="badge-primary text-[10px]">Role-Aware</span>
          </div>
          <div className="space-y-2 text-xs">
            <div className="p-2.5 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] flex items-center justify-between">
              <span className="font-medium text-[var(--text-primary)]">AI Technical Interview Session</span>
              <span className="font-mono text-[var(--accent-primary)]">Launch →</span>
            </div>
            <div className="p-2.5 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] flex items-center justify-between">
              <span className="font-medium text-[var(--text-primary)]">HR Behavioral STAR Round</span>
              <span className="font-mono text-[var(--accent-primary)]">Launch →</span>
            </div>
          </div>
        </div>

        <div className="erp-card p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>Skill Intelligence Overview</span>
            </span>
            <span className="badge-neutral text-[10px]">Target Aligned</span>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="p-2.5 rounded-md bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40">
              <span className="block font-semibold text-emerald-700 dark:text-emerald-300">Met</span>
              <span className="text-[11px] text-[var(--text-secondary)]">Verified</span>
            </div>
            <div className="p-2.5 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40">
              <span className="block font-semibold text-amber-700 dark:text-amber-300">Partial</span>
              <span className="text-[11px] text-[var(--text-secondary)]">Developing</span>
            </div>
            <div className="p-2.5 rounded-md bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/40">
              <span className="block font-semibold text-rose-700 dark:text-rose-300">Gap</span>
              <span className="text-[11px] text-[var(--text-secondary)]">Focus Next</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function InterviewPreviewPanel() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-color)]">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-1 rounded-md text-xs font-mono font-semibold bg-[var(--btn-primary-bg)] text-white">
              Question 2 of 5
            </span>
            <span className="badge-neutral">System Architecture &amp; Reliability</span>
            <span className="badge-warning">Intermediate</span>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--text-muted)]">
            <Clock className="w-3.5 h-3.5" />
            <span>Timed Prompt</span>
          </span>
        </div>

        <div className="erp-card p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
            Active Prompt
          </p>
          <p className="text-sm sm:text-base font-semibold text-[var(--text-primary)] leading-relaxed">
            How would you design an idempotent API endpoint for submitting critical interview answers so concurrent retries never duplicate responses or skip questions?
          </p>
        </div>

        <div className="erp-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">Candidate Answer Input</span>
            <span className="inline-flex items-center gap-1.5 badge-neutral text-[11px]">
              <Mic className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>Text &amp; Speech Input</span>
            </span>
          </div>
          <div className="rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] p-3.5 text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
            Pair an atomic conditional update on the interview progress pointer with a unique compound database index on (interviewId, questionNumber), guarded by a leased operation lock...
          </div>
          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-[var(--text-muted)]">
              Role-calibrated follow-up logic enabled
            </span>
            <span className="px-3.5 py-1.5 rounded-md bg-[var(--btn-primary-bg)] text-white text-xs font-semibold">
              Submit Answer
            </span>
          </div>
        </div>
      </div>

      <div className="lg:col-span-4">
        <div className="erp-card p-4 space-y-3 h-full">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
            Adaptive Flow States
          </p>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            After grading each response, MaVi adapts the conversation path:
          </p>
          <div className="space-y-2 text-xs">
            <div className="p-2.5 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)]">
              <p className="font-semibold text-[var(--text-primary)]">Probe Edge Cases</p>
              <p className="text-[var(--text-muted)] mt-0.5">Follows up when core logic is sound but failure handling is brief.</p>
            </div>
            <div className="p-2.5 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)]">
              <p className="font-semibold text-[var(--text-primary)]">Scaffold Foundation</p>
              <p className="text-[var(--text-muted)] mt-0.5">Clarifies conceptual gaps before increasing complexity.</p>
            </div>
            <div className="p-2.5 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)]">
              <p className="font-semibold text-[var(--text-primary)]">Advance Topic</p>
              <p className="text-[var(--text-muted)] mt-0.5">Transitions cleanly to the next competency area.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ResumePreviewPanel() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-color)]">
          <div>
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Resume Screening &amp; Job Description Matcher
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Sample Target Benchmark: Backend Software Engineer
            </p>
          </div>
          <span className="badge-success">PDF &amp; DOCX Supported</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-md border border-emerald-200 dark:border-emerald-800/50 bg-emerald-50 dark:bg-emerald-950/30 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              Matched Skills
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {['Node.js', 'REST APIs', 'SQL', 'Express'].map((s) => (
                <span key={s} className="px-2 py-0.5 rounded bg-[var(--surface-card)] text-[11px] font-medium text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50">
                  {s}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-md border border-amber-200 dark:border-amber-800/50 bg-amber-50 dark:bg-amber-950/30 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              Needs Depth
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {['Redis Caching', 'Distributed Locks'].map((s) => (
                <span key={s} className="px-2 py-0.5 rounded bg-[var(--surface-card)] text-[11px] font-medium text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/50">
                  {s}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-md border border-rose-200 dark:border-rose-800/50 bg-rose-50 dark:bg-rose-950/30 p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-300">
              Critical Gaps
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {['Container CI/CD', 'Observability'].map((s) => (
                <span key={s} className="px-2 py-0.5 rounded bg-[var(--surface-card)] text-[11px] font-medium text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/50">
                  {s}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="erp-card p-4 space-y-2">
          <p className="text-xs font-semibold text-[var(--text-primary)]">
            Resume Structure &amp; Relevance Feedback
          </p>
          <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>Quantify system throughput or latency impact across project bullets.</span>
            </li>
            <li className="flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>Highlight missing deployment or observability terms matched from your target JD.</span>
            </li>
          </ul>
        </div>
      </div>

      <div className="lg:col-span-5 erp-card p-5 flex flex-col justify-between space-y-4">
        <div className="space-y-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
            Resume-Grounded Practice Prompt
          </span>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Launch targeted questions directly from parsed projects or sync reviewed skills safely to your profile:
          </p>
          <div className="rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] p-3.5 text-xs text-[var(--text-primary)] leading-relaxed">
            “Your resume highlights API concurrency work. Walk through how you validated lock timeouts and prevented duplicate state transitions.”
          </div>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-[var(--border-color)] text-xs">
          <span className="text-[var(--text-muted)]">Personal contact fields remain protected</span>
          <span className="font-semibold text-[var(--accent-primary)]">Review &amp; Sync →</span>
        </div>
      </div>
    </div>
  );
}

function ReportPreviewPanel() {
  const sampleDimensions = [
    { label: 'Technical Correctness', weight: '30%', score: '8.5 / 10', width: '85%' },
    { label: 'Conceptual Understanding', weight: '25%', score: '8.0 / 10', width: '80%' },
    { label: 'Practical Application', weight: '15%', score: '7.5 / 10', width: '75%' },
    { label: 'Problem-Solving & Trade-offs', weight: '15%', score: '7.0 / 10', width: '70%' },
    { label: 'Clarity of Explanation', weight: '15%', score: '8.5 / 10', width: '85%' },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className="lg:col-span-7 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-color)]">
          <div>
            <p className="text-sm font-semibold text-[var(--text-primary)]">
              Dimensioned Evaluation Scorecard
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Sample weighted criteria structure (Technical Competence rubric)
            </p>
          </div>
          <span className="badge-primary font-mono">0–10 Scale</span>
        </div>

        <div className="space-y-3">
          {sampleDimensions.map((dim) => (
            <div key={dim.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--text-primary)]">
                  {dim.label}{' '}
                  <span className="font-mono text-[var(--text-muted)]">({dim.weight})</span>
                </span>
                <span className="font-mono font-semibold text-[var(--text-primary)]">{dim.score}</span>
              </div>
              <div className="h-2 rounded-full bg-[var(--surface-subtle)] overflow-hidden border border-[var(--border-color)]">
                <div
                  className="h-full rounded-full bg-[var(--accent-primary)]"
                  style={{ width: dim.width }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="lg:col-span-5">
        <div className="erp-card p-4 space-y-3 h-full">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
              <Quote className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>Evidence-Grounded Feedback</span>
            </span>
            <span className="badge-success text-[10px]">Sample Excerpt</span>
          </div>

          <blockquote className="rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] p-3 text-xs text-[var(--text-secondary)] italic leading-relaxed">
            “...unique compound database index on (interviewId, questionNumber), guarded by a leased operation lock...”
          </blockquote>

          <div className="text-xs text-[var(--text-secondary)] space-y-1 pt-1">
            <p className="font-semibold text-[var(--text-primary)]">Recommended Improvement Focus</p>
            <p className="leading-relaxed">
              Expand on lock expiry handling and recovery paths when downstream requests exceed the lease duration.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
