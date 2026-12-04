import { useState } from 'react';
import {
  MessageSquareText,
  FileCheck2,
  BarChart3,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Quote,
  ArrowRight,
  Mic,
} from 'lucide-react';
import Reveal from './Reveal';

const SHOWCASE_TABS = [
  {
    id: 'interview',
    label: 'Interview Interface Preview',
    shortLabel: 'Interview Interface',
    icon: MessageSquareText,
    caption:
      'Focused practice interface displaying prompt metadata, structured answering flow, and adaptive follow-up logic.',
  },
  {
    id: 'resume',
    label: 'Resume Analysis Preview',
    shortLabel: 'Resume Analysis',
    icon: FileCheck2,
    caption:
      'ATS screening, keyword alignment against a pasted job description, and one-click custom mock question launch.',
  },
  {
    id: 'report',
    label: 'Performance Report Preview',
    shortLabel: 'Performance Report',
    icon: BarChart3,
    caption:
      'Transparent multi-criterion rubric scorecard with quoted candidate answer evidence and targeted growth priorities.',
  },
];

/**
 * Product Showcase Section (#product)
 * Displays three polished interactive UI mockups reflecting MaVi's actual modules.
 */
export default function ProductShowcaseSection() {
  const [activeTab, setActiveTab] = useState('interview');
  const activeConfig = SHOWCASE_TABS.find((t) => t.id === activeTab) || SHOWCASE_TABS[0];

  return (
    <section id="product" className="scroll-mt-20 py-20 lg:py-24 bg-[var(--bg-primary)] border-b border-[var(--glass-border)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
            <div className="max-w-2xl">
              <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider glass-surface-strong text-[var(--text-primary)] mb-4">
                Product Showcase
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[var(--text-primary)] tracking-tight">
                Designed Around Real Workflows, Not Cluttered Dashboards
              </h2>
              <p className="mt-3.5 text-base text-[var(--text-secondary)] leading-relaxed">
                Explore illustrative previews of MaVi’s interview runner, resume intelligence workspace, and rubric-backed performance reporting.
              </p>
            </div>

            {/* Interactive Tab Controls */}
            <div
              role="tablist"
              aria-label="Product showcase views"
              className="flex flex-wrap gap-1.5 p-1.5 rounded-xl glass-surface self-start lg:self-auto"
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
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all duration-150 ${
                      isActive
                        ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] shadow-2xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{tab.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </Reveal>

        {/* Main Showcase Browser Frame */}
        <Reveal delay={0.05}>
          <div className="rounded-2xl glass-surface-strong p-3 sm:p-4">
            <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--bg-elevated)]/90 backdrop-blur-md overflow-hidden">
              {/* Top App Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 bg-[var(--glass-surface)] border-b border-[var(--glass-border)]">
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--glass-border-strong)]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--glass-border-strong)]" />
                    <span className="w-2.5 h-2.5 rounded-full bg-[var(--glass-border-strong)]" />
                  </div>
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    {activeConfig.label}
                  </span>
                </div>
                <span className="text-[11px] font-mono text-[var(--text-muted)]">
                  Illustrative interface preview · Non-live sample view
                </span>
              </div>

              {/* Active Mockup Body */}
              <div className="p-5 sm:p-8">
                {activeTab === 'interview' && <InterviewPreviewPanel />}
                {activeTab === 'resume' && <ResumePreviewPanel />}
                {activeTab === 'report' && <ReportPreviewPanel />}
              </div>
            </div>

            <p className="mt-3 px-2 text-xs text-[var(--text-muted)]">{activeConfig.caption}</p>
          </div>
        </Reveal>

        {/* Secondary Mini Switcher Strip for Quick Scannability */}
        <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
          {SHOWCASE_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`text-left rounded-xl border p-4 transition-all duration-150 ${
                  isActive
                    ? 'glass-surface-strong border-[var(--glass-border-strong)] shadow-2xs'
                    : 'glass-card hover:border-[var(--glass-border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center border ${
                        isActive
                          ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-transparent'
                          : 'bg-[var(--glass-surface-strong)] text-[var(--text-primary)] border-[var(--glass-border)]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-sm font-bold text-[var(--text-primary)]">{tab.label}</span>
                  </div>
                  <ArrowRight
                    className={`w-4 h-4 transition-transform ${
                      isActive ? 'text-[var(--text-primary)] translate-x-0.5' : 'text-[var(--text-muted)]'
                    }`}
                  />
                </div>
                <p className="mt-2 text-xs text-[var(--text-secondary)] leading-relaxed">{tab.caption}</p>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function InterviewPreviewPanel() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Main Question & Answer Workspace */}
      <div className="lg:col-span-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--glass-border)]">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-1 rounded-md text-xs font-mono font-bold bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]">
              Question 2 of 5
            </span>
            <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-[var(--glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border)]">
              System Architecture & Reliability
            </span>
            <span className="px-2.5 py-1 rounded-md text-xs font-medium bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25">
              Intermediate
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--text-muted)]">
            <Clock className="w-3.5 h-3.5" />
            <span>Est. 2 min</span>
          </span>
        </div>

        <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-2">
            Active Prompt
          </p>
          <p className="text-base sm:text-lg font-semibold text-[var(--text-primary)] leading-relaxed">
            How would you design an idempotent API endpoint for submitting critical interview answers so concurrent retries never duplicate responses or skip questions?
          </p>
        </div>

        <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass-surface)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-secondary)]">Candidate Response Draft</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-[var(--glass-surface-strong)] text-[var(--text-primary)] border border-[var(--glass-border)]">
              <Mic className="w-3.5 h-3.5 text-[var(--text-primary)]" />
              <span>Text / Voice Mode Supported</span>
            </span>
          </div>
          <div className="rounded-lg bg-[var(--glass-surface-subtle)] border border-[var(--glass-border)] p-3.5 text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
            Pair an atomic conditional update on the interview progress pointer with a unique compound database index on (interviewId, questionNumber), guarded by a leased operation lock...
          </div>
          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-[var(--text-muted)]">
              Atomic submission lock & schema validation active
            </span>
            <span className="px-3.5 py-1.5 rounded-lg bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-xs font-semibold">
              Submit & Evaluate Answer
            </span>
          </div>
        </div>
      </div>

      {/* Right Adaptive Engine Context */}
      <div className="lg:col-span-4 space-y-4">
        <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
            <Sparkles className="w-4 h-4 text-[var(--text-primary)]" />
            <span>Adaptive Flow Logic</span>
          </div>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            After evaluating your response, MaVi selects the next step based on rubric evidence:
          </p>
          <div className="space-y-2 text-xs">
            <div className="p-2.5 rounded-lg bg-[var(--glass-surface-strong)] border border-[var(--glass-border)]">
              <p className="font-semibold text-[var(--text-primary)]">Probe Edge Cases</p>
              <p className="text-[var(--text-muted)] mt-0.5">Triggered when core logic holds but failure recovery is brief.</p>
            </div>
            <div className="p-2.5 rounded-lg bg-[var(--glass-surface-strong)] border border-[var(--glass-border)]">
              <p className="font-semibold text-[var(--text-primary)]">Scaffold Foundation</p>
              <p className="text-[var(--text-muted)] mt-0.5">Steps back cleanly if key concepts are missing.</p>
            </div>
            <div className="p-2.5 rounded-lg bg-[var(--glass-surface-strong)] border border-[var(--glass-border)]">
              <p className="font-semibold text-[var(--text-primary)]">Advance Competency</p>
              <p className="text-[var(--text-muted)] mt-0.5">Moves immediately to the next domain topic when mastered.</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ResumePreviewPanel() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--glass-border)]">
          <div>
            <p className="text-sm font-bold text-[var(--text-primary)]">
              Resume Screening & Job Description Matcher
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Target Role Benchmark: Backend Software Engineer
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
            PDF & DOCX Supported
          </span>
        </div>

        {/* Extracted & Gap Skill Classification */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              Matched Skills
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {['Node.js', 'REST APIs', 'SQL', 'Express'].map((s) => (
                <span key={s} className="px-2 py-0.5 rounded bg-[var(--glass-surface-strong)] text-[11px] font-medium text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                  {s}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              Needs Depth
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {['Redis Caching', 'Distributed Locks'].map((s) => (
                <span key={s} className="px-2 py-0.5 rounded bg-[var(--glass-surface-strong)] text-[11px] font-medium text-amber-700 dark:text-amber-300 border border-amber-500/25">
                  {s}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
              Critical Gaps
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {['Container CI/CD', 'Observability'].map((s) => (
                <span key={s} className="px-2 py-0.5 rounded bg-[var(--glass-surface-strong)] text-[11px] font-medium text-rose-700 dark:text-rose-300 border border-rose-500/25">
                  {s}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] p-4 space-y-2">
          <p className="text-xs font-bold text-[var(--text-primary)]">
            Actionable Resume Diagnostics
          </p>
          <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>Quantify system throughput or latency impact across project bullet points.</span>
            </li>
            <li className="flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>Surface observability tooling and CI deployment ownership near top experience entries.</span>
            </li>
          </ul>
        </div>
      </div>

      {/* Right Column: Resume-to-Interview Bridge */}
      <div className="lg:col-span-5 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] p-5 flex flex-col justify-between space-y-4">
        <div className="space-y-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
            <Sparkles className="w-4 h-4 text-[var(--text-primary)]" />
            <span>Resume-Tailored Mock Launch</span>
          </span>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Turn any parsed resume project or missing JD keyword directly into an interview prompt:
          </p>
          <div className="rounded-lg bg-[var(--glass-surface-strong)] border border-[var(--glass-border)] p-3.5 text-xs text-[var(--text-primary)] leading-relaxed">
            “Your resume highlights API concurrency work. Walk through how you validated lock timeouts and prevented race conditions in production.”
          </div>
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-[var(--glass-border)] text-xs">
          <span className="text-[var(--text-muted)]">Version history tracked automatically</span>
          <span className="font-semibold text-[var(--text-primary)]">Practice Prompt →</span>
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
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--glass-border)]">
          <div>
            <p className="text-sm font-bold text-[var(--text-primary)]">
              Dimensioned Evaluation Scorecard
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              Illustrative breakdown using Technical Competence fixed weights
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-md text-xs font-mono font-bold bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]">
            Rubric Scale: 0–10
          </span>
        </div>

        <div className="space-y-3">
          {sampleDimensions.map((dim) => (
            <div key={dim.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--text-primary)]">
                  {dim.label}{' '}
                  <span className="font-mono text-[var(--text-muted)] font-normal">({dim.weight})</span>
                </span>
                <span className="font-mono font-bold text-[var(--text-primary)]">{dim.score}</span>
              </div>
              <div className="h-2 rounded-full bg-[var(--glass-surface-strong)] overflow-hidden border border-[var(--glass-border)]">
                <div
                  className="h-full rounded-full bg-[var(--btn-primary-bg)]"
                  style={{ width: dim.width }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Right Column: Verifiable Evidence Citations */}
      <div className="lg:col-span-5 space-y-3.5">
        <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
              <Quote className="w-3.5 h-3.5 text-[var(--text-primary)]" />
              <span>Evidence Citation Guard</span>
            </span>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
              Verbatim Verified
            </span>
          </div>

          <blockquote className="rounded-lg bg-[var(--glass-surface-strong)] border border-[var(--glass-border)] p-3 text-xs text-[var(--text-secondary)] italic leading-relaxed">
            “...unique compound database index on (interviewId, questionNumber), guarded by a leased operation lock...”
          </blockquote>

          <div className="text-xs text-[var(--text-secondary)] space-y-1.5 pt-1">
            <p className="font-semibold text-[var(--text-primary)]">Next Focus Drill</p>
            <p className="leading-relaxed">
              Expand on lock expiry handling and stale worker fencing when a downstream request stalls past lease duration.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
