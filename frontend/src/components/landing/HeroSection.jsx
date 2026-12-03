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
    <section className="relative bg-white border-b border-surface-200 overflow-hidden">
      {/* Subtle structural grid accent — clean, low-contrast enterprise backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(#CBD5E1_1px,transparent_1px)] [background-size:28px_28px] opacity-35"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-to-b from-[#F5F7FA]/80 to-transparent"
      />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Left Column: Value Proposition & CTAs */}
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex flex-wrap items-center gap-2 sm:gap-2.5 px-3.5 py-2 sm:py-1.5 rounded-xl sm:rounded-full bg-[#F5F7FA] border border-surface-200 text-xs font-semibold text-[#1E3A5F] shadow-2xs max-w-full">
              {brandMark}
              <span className="h-3.5 w-px bg-surface-300" aria-hidden="true" />
              <span className="text-[#2563EB] font-bold tracking-tight">MaVi AI Interview</span>
              <span className="text-surface-400" aria-hidden="true">·</span>
              <span className="text-[#475569] font-medium">
                Prepare Smarter. Practice Better. Get Interview-Ready.
              </span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.35rem] font-bold text-[#172033] tracking-tight leading-[1.08] text-balance">
              Your Next Opportunity Starts With{' '}
              <span className="text-[#2563EB]">Better Preparation.</span>
            </h1>

            <p className="text-base sm:text-lg text-[#475569] leading-relaxed max-w-xl">
              An AI-powered interview preparation and career intelligence platform built for both{' '}
              <span className="font-semibold text-[#172033]">freshers</span> and{' '}
              <span className="font-semibold text-[#172033]">experienced professionals</span> across
              technical and non-technical career tracks.
            </p>

            {/* Primary & Secondary CTAs */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-2">
              <Link
                to={primaryDestination}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#1E3A5F] hover:bg-[#172E4C] active:bg-[#102033] text-white text-sm font-semibold shadow-sm transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/30 focus:ring-offset-2 group"
              >
                <span>{isAuthenticated ? 'Open Workspace' : 'Start Preparing'}</span>
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </Link>

              <a
                href="#features"
                onClick={scrollToFeatures}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-white hover:bg-[#F5F7FA] text-[#172033] text-sm font-semibold border border-surface-300 shadow-2xs transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-surface-400/30"
              >
                <span>Explore Features</span>
              </a>
            </div>

            {/* Grounded Platform Scope Indicators (No Fake Stats) */}
            <div className="pt-4 border-t border-surface-200 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-[#475569]">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Technical & Non-Technical Tracks</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>Fresher to Leadership Tiers</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>AI + Live Expert Sessions</span>
              </div>
            </div>
          </div>

          {/* Right Column: Illustrative MaVi Interview Dashboard Preview */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-surface-200 bg-[#F5F7FA] p-2.5 sm:p-3 shadow-sm">
              <div className="rounded-xl border border-surface-200 bg-white overflow-hidden">
                {/* Mockup Window Chrome */}
                <div className="flex items-center justify-between px-4 py-2.5 bg-[#F8FAFC] border-b border-surface-200">
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1.5" aria-hidden="true">
                      <span className="w-2.5 h-2.5 rounded-full bg-surface-300" />
                      <span className="w-2.5 h-2.5 rounded-full bg-surface-300" />
                      <span className="w-2.5 h-2.5 rounded-full bg-surface-300" />
                    </div>
                    <span className="ml-2 text-[11px] font-mono text-[#64748B]">
                      mavi.workspace / candidate-hub
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-blue-50 text-[#2563EB] border border-blue-200/70">
                    Workspace Preview
                  </span>
                </div>

                {/* Preview Body — Mirroring MaVi CandidateDashboard */}
                <div className="p-4 sm:p-5 space-y-4">
                  {/* Track & Role Context Header */}
                  <div className="rounded-xl border border-surface-200 bg-[#F8FAFC] p-3.5 sm:p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#1E3A5F]/10 text-[#1E3A5F]">
                          <ShieldCheck className="w-3 h-3 text-[#2563EB]" />
                          Candidate Workspace
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                          Technical Track
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Mid-Level (3–5 yrs)
                        </span>
                      </div>
                      <span className="text-[11px] font-medium text-[#64748B]">
                        Illustrative UI
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <p className="text-sm font-bold text-[#172033]">
                          Target: Full Stack / Backend Engineer
                        </p>
                        <p className="text-xs text-[#64748B] mt-0.5">
                          Recommended focus: API reliability, data consistency, and STAR ownership
                        </p>
                      </div>
                      <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#2563EB] text-white text-[11px] font-semibold shrink-0">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Launch Mock</span>
                      </div>
                    </div>
                  </div>

                  {/* Two Core Practice Modality Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl border border-surface-200 bg-white p-3.5 hover:border-[#2563EB]/40 transition-colors">
                      <div className="flex items-center justify-between mb-2">
                        <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#2563EB] flex items-center justify-center">
                          <BrainCircuit className="w-4 h-4" />
                        </div>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-[#2563EB]">
                          Technical Mock
                        </span>
                      </div>
                      <p className="text-xs font-bold text-[#172033]">
                        Adaptive Technical Session
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-1 leading-relaxed">
                        Role-tuned coding concepts, architecture trade-offs, and dynamic follow-ups.
                      </p>
                    </div>

                    <div className="rounded-xl border border-surface-200 bg-white p-3.5 hover:border-amber-500/40 transition-colors">
                      <div className="flex items-center justify-between mb-2">
                        <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
                          <Compass className="w-4 h-4" />
                        </div>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-800">
                          HR Simulator
                        </span>
                      </div>
                      <p className="text-xs font-bold text-[#172033]">
                        STAR Behavioral Coach
                      </p>
                      <p className="text-[11px] text-[#64748B] mt-1 leading-relaxed">
                        Voice & text behavioral drills structured on Situation, Task, Action, Result.
                      </p>
                    </div>
                  </div>

                  {/* Rubric & Resume Intelligence Strip */}
                  <div className="rounded-xl border border-surface-200 bg-[#F8FAFC] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 font-semibold text-[#172033]">
                        <BarChart3 className="w-4 h-4 text-[#2563EB]" />
                        <span>Dimensioned Rubric Evaluation Structure</span>
                      </div>
                      <span className="font-mono text-[11px] text-[#64748B]">0–10 Scale</span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div className="rounded-lg bg-white border border-surface-200 px-2.5 py-2">
                        <p className="text-[10px] font-medium text-[#64748B]">Correctness</p>
                        <p className="text-xs font-bold font-mono text-[#172033] mt-0.5">30% Weight</p>
                      </div>
                      <div className="rounded-lg bg-white border border-surface-200 px-2.5 py-2">
                        <p className="text-[10px] font-medium text-[#64748B]">Depth & Why</p>
                        <p className="text-xs font-bold font-mono text-[#172033] mt-0.5">25% Weight</p>
                      </div>
                      <div className="rounded-lg bg-white border border-surface-200 px-2.5 py-2">
                        <p className="text-[10px] font-medium text-[#64748B]">Trade-offs</p>
                        <p className="text-xs font-bold font-mono text-[#172033] mt-0.5">15% Weight</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1 text-[11px] text-[#475569]">
                      <span className="inline-flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-[#1E3A5F]" />
                        <span>Resume JD Matcher + Skill Gap Matrix</span>
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium text-[#2563EB]">
                        <Target className="w-3.5 h-3.5" />
                        <span>Role-Aligned</span>
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Preview Footer Caption */}
              <div className="mt-2.5 px-2 flex items-center justify-between text-[11px] text-[#64748B]">
                <span className="inline-flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#1E3A5F]" />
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
