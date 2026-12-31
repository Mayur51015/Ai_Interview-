import { UserCheck, FileUp, Mic, BarChart3 } from 'lucide-react';
import { HOW_IT_WORKS_STEPS } from './landingData';

const STEP_ICONS = [UserCheck, FileUp, Mic, BarChart3];

/**
 * Section 5: How It Works (#how-it-works)
 * Clean 4-step preparation workflow.
 */
export default function HowItWorksSection() {
  return (
    <section id="how-it-works" className="scroll-mt-16 py-14 lg:py-16 bg-[var(--bg-canvas)] border-b border-[var(--border-color)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-9">
          <span className="badge-primary mb-2.5">How It Works</span>
          <h2 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
            Your Interview Preparation Journey
          </h2>
          <p className="mt-2 text-sm text-[var(--text-secondary)] leading-relaxed">
            Follow a clear four-step sequence that keeps your profile context, resume feedback, and mock evaluations connected.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {HOW_IT_WORKS_STEPS.map((item, idx) => {
            const Icon = STEP_ICONS[idx] || UserCheck;

            return (
              <div key={item.step} className="h-full erp-card p-5 flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <div className="w-9 h-9 rounded-md bg-[var(--btn-primary-bg)] text-white flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-[var(--surface-subtle)] border border-[var(--border-color)] text-[var(--text-secondary)]">
                    STEP {item.step}
                  </span>
                </div>

                <h3 className="erp-card-title capitalize">{item.title}</h3>

                <p className="mt-2 text-[13px] text-[var(--text-secondary)] leading-relaxed flex-1">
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
