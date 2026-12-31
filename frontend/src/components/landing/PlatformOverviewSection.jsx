import { BrainCircuit, FileSearch, Target, ClipboardCheck } from 'lucide-react';
import { PLATFORM_OVERVIEW_PILLARS } from './landingData';

const OVERVIEW_ICONS = [BrainCircuit, FileSearch, Target, ClipboardCheck];

/**
 * Section 3: Platform Overview
 * Introduces the unified interview preparation architecture cleanly before detailed module cards.
 */
export default function PlatformOverviewSection() {
  return (
    <section id="overview" className="scroll-mt-16 py-12 lg:py-14 bg-[var(--bg-secondary)] border-b border-[var(--border-color)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-8">
          <span className="badge-primary mb-2.5">Platform Overview</span>
          <h2 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight">
            Everything You Need to Prepare for Your Next Interview
          </h2>
          <p className="mt-2 text-sm text-[var(--text-secondary)] leading-relaxed">
            Preparing for interviews involves more than memorizing answers. Mavi-AI brings interview practice, resume evaluation and career preparation tools together to help students understand their strengths and improve their readiness.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {PLATFORM_OVERVIEW_PILLARS.map((item, idx) => {
            const Icon = OVERVIEW_ICONS[idx] || BrainCircuit;
            return (
              <div key={item.code} className="erp-card p-5">
                <div className="flex items-center justify-between mb-3">
                  <div className="w-9 h-9 rounded-md bg-[var(--accent-subtle)] text-[var(--accent-primary)] border border-[var(--accent-border)] flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-xs font-mono font-semibold text-[var(--text-muted)]">
                    {item.code}
                  </span>
                </div>
                <h3 className="erp-card-title">{item.title}</h3>
                <p className="mt-1.5 text-[13px] text-[var(--text-secondary)] leading-relaxed">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
