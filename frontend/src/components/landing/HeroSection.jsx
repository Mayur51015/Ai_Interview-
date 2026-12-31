import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Compass,
  FileText,
  Layers,
  ShieldCheck,
  CheckCircle2,
  Target,
  BarChart3,
  BrainCircuit,
} from 'lucide-react';

/**
 * Section 2: Hero Section for MaVi AI Interview.
 * Communicates platform purpose immediately paired with a structured preview
 * modeled on the actual Student Workspace dashboard layout.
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
    <section id="home" className="scroll-mt-16 bg-[var(--surface-card)] border-b border-[var(--border-color)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-14 lg:pt-14 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Left Column: Core Headline, Value Statement & CTAs */}
          <div className="lg:col-span-6 space-y-5">
            <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-1.5 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] text-xs font-medium text-[var(--text-primary)] max-w-full">
              {brandMark}
              <span className="h-3.5 w-px bg-[var(--border-strong)]" aria-hidden="true" />
              <span className="font-semibold">MaVi AI Interview</span>
              <span className="hidden sm:inline text-[var(--text-muted)]" aria-hidden="true">·</span>
              <span className="text-[var(--text-secondary)]">Student &amp; Career Preparation Portal</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-[2.5rem] font-bold text-[var(--text-primary)] tracking-tight leading-[1.18]">
              Prepare Smarter. Interview Better.{' '}
              <span className="text-[var(--accent-primary)]">Build Your Career.</span>
            </h1>

            <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-xl">
              Mavi-AI helps students prepare for professional interviews through AI-powered mock interviews, resume analysis, personalized skill-gap insights and performance feedback — all in one platform.
            </p>

            {/* Primary & Secondary CTAs */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
              <Link
                to={primaryDestination}
                className="btn-primary px-5 py-2.5 rounded-lg text-sm font-semibold"
              >
                <span>{isAuthenticated ? 'Open Workspace' : 'Start Preparing'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>

              <a
                href="#features"
                onClick={scrollToFeatures}
                className="btn-secondary px-5 py-2.5 rounded-lg text-sm font-semibold"
              >
                <span>Explore Features</span>
              </a>
            </div>

            <p className="text-xs sm:text-sm text-[var(--text-muted)]">
              Build confidence, identify improvement areas and prepare for your next career opportunity.
            </p>

            {/* Grounded Capability Summary */}
            <div className="pt-4 border-t border-[var(--border-color)] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-[var(--text-secondary)]">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                <span>Technical &amp; Non-Technical Tracks</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                <span>Resume &amp; Skill Gap Diagnostics</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                <span>AI + Live Expert Sessions</span>
              </div>
            </div>
          </div>

          {/* Right Column: Structured Preview Mirroring the Authenticated Candidate Workspace */}
          <div className="lg:col-span-6">
            <div className="rounded-lg erp-panel-elevated p-2">
              <div className="rounded-md border border-[var(--border-color)] bg-[var(--bg-canvas)] overflow-hidden">
                {/* Window Bar */}
                <div className="flex items-center justify-between px-4 py-2.5 bg-[var(--surface-card)] border-b border-[var(--border-color)]">
                  <span className="text-xs font-mono text-[var(--text-secondary)]">
                    mavi / candidate / dashboard
                  </span>
                  <span className="badge-primary text-[11px]">Workspace Preview</span>
                </div>

                {/* Inner Preview Mirrors CandidateDashboard + InterviewLaunchHub */}
                <div className="p-4 space-y-3">
                  {/* Candidate Header Context */}
                  <div className="rounded-md border border-[var(--border-color)] bg-[var(--surface-card)] p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="badge-primary text-[11px]">
                          <ShieldCheck className="w-3 h-3" />
                          Student Workspace
                        </span>
                        <span className="badge-neutral text-[11px]">Technical Track</span>
                        <span className="badge-success text-[11px]">Onboarding Configured</span>
                      </div>
                      <span className="text-[11px] text-[var(--text-muted)]">Interface Preview</span>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-[var(--text-primary)]">
                          Target Role: Full Stack / Software Engineer
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                          Recommended focus: Core fundamentals, API design, and STAR communication
                        </p>
                      </div>
                      <span className="hidden sm:inline-flex items-center px-2.5 py-1.5 rounded-md bg-[var(--btn-primary-bg)] text-white text-xs font-medium shrink-0">
                        Start Mock
                      </span>
                    </div>
                  </div>

                  {/* Core Practice Launchers */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-md border border-[var(--border-color)] bg-[var(--surface-card)] p-3.5">
                      <div className="flex items-center justify-between mb-2">
                        <div className="w-8 h-8 rounded-md bg-[var(--accent-subtle)] text-[var(--accent-primary)] border border-[var(--accent-border)] flex items-center justify-center">
                          <BrainCircuit className="w-4 h-4" />
                        </div>
                        <span className="badge-neutral text-[10px]">AI Mock</span>
                      </div>
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        Role-Aware AI Interview
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-relaxed">
                        Adaptive technical and domain questions matched to your selected experience tier.
                      </p>
                    </div>

                    <div className="rounded-md border border-[var(--border-color)] bg-[var(--surface-card)] p-3.5">
                      <div className="flex items-center justify-between mb-2">
                        <div className="w-8 h-8 rounded-md bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/40 flex items-center justify-center">
                          <Compass className="w-4 h-4" />
                        </div>
                        <span className="badge-warning text-[10px]">HR Coach</span>
                      </div>
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        STAR Behavioral Simulator
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] mt-1 leading-relaxed">
                        Practice behavioral answers structured across Situation, Task, Action, and Result.
                      </p>
                    </div>
                  </div>

                  {/* Rubric & Resume Intelligence Strip */}
                  <div className="rounded-md border border-[var(--border-color)] bg-[var(--surface-card)] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                        <BarChart3 className="w-4 h-4 text-[var(--accent-primary)]" />
                        <span>Evaluation Rubric Dimensions</span>
                      </div>
                      <span className="font-mono text-[11px] text-[var(--text-muted)]">0–10 Scale</span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div className="rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] px-2.5 py-2">
                        <p className="text-[10px] font-medium text-[var(--text-muted)]">Correctness</p>
                        <p className="text-xs font-semibold font-mono text-[var(--text-primary)] mt-0.5">30% Weight</p>
                      </div>
                      <div className="rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] px-2.5 py-2">
                        <p className="text-[10px] font-medium text-[var(--text-muted)]">Depth &amp; Why</p>
                        <p className="text-xs font-semibold font-mono text-[var(--text-primary)] mt-0.5">25% Weight</p>
                      </div>
                      <div className="rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] px-2.5 py-2">
                        <p className="text-[10px] font-medium text-[var(--text-muted)]">Trade-offs</p>
                        <p className="text-xs font-semibold font-mono text-[var(--text-primary)] mt-0.5">15% Weight</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1 text-[11px] text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                        <span>Resume ATS Auditor &amp; Skill Gap Tracker</span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)]">
                        <Target className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                        <span>Track Aligned</span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-2 px-2 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>Structured student portal preview reflecting existing platform modules</span>
                </span>
                <span className="hidden sm:inline font-mono">AI + Expert Mock</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
