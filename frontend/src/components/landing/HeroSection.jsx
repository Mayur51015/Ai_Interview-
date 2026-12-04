import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BrainCircuit,
  Compass,
  FileText,
  Layers,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  Target,
  BarChart3,
} from 'lucide-react';

/**
 * Hero Section for MaVi AI Interview.
 * Includes headline, product positioning, clear dual CTAs, and an illustrative
 * workspace preview modeled after the actual candidate dashboard experience.
 */
export default function HeroSection({ isAuthenticated, brandMark }) {
  const primaryDestination = isAuthenticated ? '/dashboard' : '/register';

  const scrollToFeatures = (e) => {
    const target = document.getElementById('features');
    if (target) {
      e.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section className="relative bg-[var(--bg-primary)] border-b border-[var(--glass-border)] overflow-hidden">
      {/* Subtle monochrome dot texture */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(133,133,133,0.16)_1px,transparent_1px)] [background-size:28px_28px] opacity-50"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-[var(--bg-secondary)]/80 to-transparent"
      />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Left Column: Value Proposition & CTAs */}
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex flex-wrap items-center gap-2 sm:gap-2.5 px-3.5 py-2 sm:py-1.5 rounded-xl sm:rounded-full glass-surface-strong text-xs font-semibold text-[var(--text-primary)] max-w-full">
              {brandMark}
              <span className="h-3.5 w-px bg-[var(--glass-border-strong)]" aria-hidden="true" />
              <span className="text-[var(--text-primary)] font-bold tracking-tight">MaVi AI Interview</span>
              <span className="text-[var(--text-muted)]" aria-hidden="true">·</span>
              <span className="text-[var(--text-secondary)] font-medium">
                Prepare Smarter. Practice Better. Get Interview-Ready.
              </span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.35rem] font-bold text-[var(--text-primary)] tracking-tight leading-[1.08] text-balance">
              Your Next Opportunity Starts With{' '}
              <span className="text-[var(--text-secondary)]">Better Preparation.</span>
            </h1>

            <p className="text-base sm:text-lg text-[var(--text-secondary)] leading-relaxed max-w-xl">
              An AI-powered interview preparation and career intelligence platform built for both{' '}
              <span className="font-semibold text-[var(--text-primary)]">freshers</span> and{' '}
              <span className="font-semibold text-[var(--text-primary)]">experienced professionals</span> across
              technical and non-technical career tracks.
            </p>

            {/* Primary & Secondary CTAs */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-2">
              <Link
                to={primaryDestination}
                className="btn-primary px-6 py-3 rounded-xl text-sm font-semibold group"
              >
                <span>{isAuthenticated ? 'Open Workspace' : 'Start Preparing'}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </Link>

              <a
                href="#features"
                onClick={scrollToFeatures}
                className="glass-button px-6 py-3 rounded-xl text-sm font-semibold"
              >
                <span>Explore Features</span>
              </a>
            </div>

            {/* Grounded Platform Scope Indicators (No Fake Stats) */}
            <div className="pt-4 border-t border-[var(--glass-border)] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-[var(--text-secondary)]">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Technical & Non-Technical Tracks</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>Fresher to Leadership Tiers</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>AI + Live Expert Sessions</span>
              </div>
            </div>
          </div>

          {/* Right Column: Illustrative MaVi Interview Dashboard Preview */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl glass-surface-strong p-2.5 sm:p-3">
              <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--bg-elevated)]/90 backdrop-blur-md overflow-hidden">
                {/* Mockup Window Chrome */}
                <div className="flex items-center justify-between px-4 py-2.5 bg-[var(--glass-surface)] border-b border-[var(--glass-border)]">
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5" aria-hidden="true">
                      <span className="w-2.5 h-2.5 rounded-full bg-[var(--glass-border-strong)]" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[var(--glass-border-strong)]" />
                      <span className="w-2.5 h-2.5 rounded-full bg-[var(--glass-border-strong)]" />
                    </div>
                    <span className="ml-2 text-[11px] font-mono text-[var(--text-muted)]">
                      mavi.workspace / candidate-hub
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[var(--glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border)]">
                    Workspace Preview
                  </span>
                </div>

                {/* Preview Body — Mirroring MaVi CandidateDashboard */}
                <div className="p-4 sm:p-5 space-y-4">
                  {/* Track & Role Context Header */}
                  <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] p-3.5 sm:p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[var(--glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border)]">
                          <ShieldCheck className="w-3 h-3 text-[var(--text-primary)]" />
                          Candidate Workspace
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--glass-surface)] text-[var(--text-secondary)] border border-[var(--glass-border)]">
                          Technical Track
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25">
                          Mid-Level (3–5 yrs)
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-[var(--text-muted)]">
                        Illustrative UI
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-bold text-[var(--text-primary)]">
                          Target: Full Stack / Backend Engineer
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                          Recommended focus: API reliability, data consistency, and STAR ownership
                        </p>
                      </div>
                      <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-[11px] font-semibold shrink-0">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Launch Mock</span>
                      </div>
                    </div>
                  </div>

                  {/* Two Core Practice Modality Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass-surface)] p-3.5 hover:border-[var(--glass-border-strong)] transition-colors">
                      <div className="flex items-center justify-between mb-2">
                        <div className="w-8 h-8 rounded-lg bg-[var(--glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border)] flex items-center justify-center">
                          <BrainCircuit className="w-4 h-4" />
                        </div>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[var(--glass-surface-strong)] text-[var(--text-secondary)] border border-[var(--glass-border)]">
                          Technical Mock
                        </span>
                      </div>
                      <p className="text-xs font-bold text-[var(--text-primary)]">
                        Adaptive Technical Session
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-relaxed">
                        Role-tuned coding concepts, architecture trade-offs, and dynamic follow-ups.
                      </p>
                    </div>

                    <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass-surface)] p-3.5 hover:border-[var(--glass-border-strong)] transition-colors">
                      <div className="flex items-center justify-between mb-2">
                        <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/25 flex items-center justify-center">
                          <Compass className="w-4 h-4" />
                        </div>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/20">
                          HR Simulator
                        </span>
                      </div>
                      <p className="text-xs font-bold text-[var(--text-primary)]">
                        STAR Behavioral Coach
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-relaxed">
                        Voice & text behavioral drills structured on Situation, Task, Action, Result.
                      </p>
                    </div>
                  </div>

                  {/* Rubric & Resume Intelligence Strip */}
                  <div className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                        <BarChart3 className="w-4 h-4 text-[var(--text-primary)]" />
                        <span>Dimensioned Rubric Evaluation Structure</span>
                      </div>
                      <span className="font-mono text-[11px] text-[var(--text-muted)]">0–10 Scale</span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div className="rounded-lg bg-[var(--glass-surface-strong)] border border-[var(--glass-border)] px-2.5 py-2">
                        <p className="text-[10px] font-medium text-[var(--text-muted)]">Correctness</p>
                        <p className="text-xs font-bold font-mono text-[var(--text-primary)] mt-0.5">30% Weight</p>
                      </div>
                      <div className="rounded-lg bg-[var(--glass-surface-strong)] border border-[var(--glass-border)] px-2.5 py-2">
                        <p className="text-[10px] font-medium text-[var(--text-muted)]">Depth & Why</p>
                        <p className="text-xs font-bold font-mono text-[var(--text-primary)] mt-0.5">25% Weight</p>
                      </div>
                      <div className="rounded-lg bg-[var(--glass-surface-strong)] border border-[var(--glass-border)] px-2.5 py-2">
                        <p className="text-[10px] font-medium text-[var(--text-muted)]">Trade-offs</p>
                        <p className="text-xs font-bold font-mono text-[var(--text-primary)] mt-0.5">15% Weight</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1 text-[11px] text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-[var(--text-primary)]" />
                        <span>Resume JD Matcher + Skill Gap Matrix</span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)]">
                        <Target className="w-3.5 h-3.5" />
                        <span>Role-Aligned</span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Preview Footer Caption */}
              <div className="mt-2.5 px-2 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[var(--text-primary)]" />
                  <span>Unified preparation hub · Preview reflects MaVi workspace modules</span>
                </span>
                <span className="hidden sm:inline font-mono">AI + Live Connect</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
