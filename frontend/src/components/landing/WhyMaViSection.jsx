import {
  ClipboardList,
  FileCheck2,
  Lightbulb,
  Mic,
  BarChart2,
  LayoutDashboard,
  CheckCircle2,
} from 'lucide-react';
import { WHY_MAVI_PILLARS } from './landingData';

const PILLAR_ICONS = {
  'structured-prep': ClipboardList,
  'resume-evaluation': FileCheck2,
  'personalized-insights': Lightbulb,
  'practical-experience': Mic,
  'performance-feedback': BarChart2,
  'centralized-workspace': LayoutDashboard,
};

/**
 * Section 6: Why MaVi (#about)
 */
export default function WhyMaViSection() {
  return (
    <section id="about" className="scroll-mt-16 py-14 lg:py-16 bg-[var(--bg-canvas)] border-b border-[var(--border-color)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Left Column */}
          <div className="lg:col-span-5 space-y-5">
            <div>
              <span className="badge-primary mb-2.5">Why Mavi-AI</span>
              <h2 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
                Make Your Interview Preparation More Structured
              </h2>
              <p className="mt-2.5 text-sm text-[var(--text-secondary)] leading-relaxed">
                Unstructured practice leaves gaps between resume preparation, domain concepts, and clear interview delivery. Mavi-AI organizes these tools into one practical workspace.
              </p>
            </div>

            <div className="erp-card p-5 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
                Designed for Students &amp; Working Professionals
              </p>
              <div className="space-y-2 text-[13px] text-[var(--text-secondary)]">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[var(--accent-primary)] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-[var(--text-primary)]">Freshers &amp; Campus Applicants:</strong> Build confidence on core concepts, project explanations, and STAR behavioral structure.
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[var(--accent-primary)] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-[var(--text-primary)]">Experienced Candidates:</strong> Refine technical trade-offs, system architecture, or functional leadership framing.
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: All 6 Value Propositions */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {WHY_MAVI_PILLARS.map((pillar) => {
              const Icon = PILLAR_ICONS[pillar.id] || ClipboardList;
              return (
                <div key={pillar.id} className="h-full erp-card p-5">
                  <div className="w-9 h-9 rounded-md bg-[var(--accent-subtle)] text-[var(--accent-primary)] border border-[var(--accent-border)] flex items-center justify-center mb-3">
                    <Icon className="w-4 h-4" />
                  </div>
                  <h3 className="erp-card-title capitalize">{pillar.title}</h3>
                  <p className="mt-1.5 text-[13px] text-[var(--text-secondary)] leading-relaxed">
                    {pillar.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
