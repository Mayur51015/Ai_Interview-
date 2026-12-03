import { Compass, Sliders, Mic, LineChart } from 'lucide-react';
import Reveal from './Reveal';
import { HOW_IT_WORKS_STEPS } from './landingData';

const STEP_ICONS = [Compass, Sliders, Mic, LineChart];

/**
 * How It Works Section (#how-it-works)
 * 4-step workflow from track selection through actionable scorecard improvement.
 */
export default function HowItWorksSection() {
  return (
    <section id="how-it-works" className="scroll-mt-20 py-20 lg:py-24 bg-[#F5F7FA] border-b border-surface-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="text-center max-w-2xl mx-auto mb-14">
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-white text-[#1E3A5F] border border-surface-200 mb-4">
              How It Works
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#172033] tracking-tight">
              A Clear Four-Step Loop From Setup to Interview Readiness
            </h2>
            <p className="mt-3.5 text-base text-[#475569] leading-relaxed">
              Every practice cycle keeps your profile context, interview practice, and skill diagnostics aligned so improvement stays measurable.
            </p>
          </div>
        </Reveal>

        <div className="relative">
          {/* Subtle desktop connector line behind step numbers */}
          <div
            aria-hidden="true"
            className="hidden lg:block absolute top-11 left-[12%] right-[12%] h-px bg-surface-300"
          />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 relative">
            {HOW_IT_WORKS_STEPS.map((item, idx) => {
              const Icon = STEP_ICONS[idx] || Compass;

              return (
                <Reveal key={item.step} delay={idx * 0.06}>
                  <div className="h-full rounded-2xl bg-white border border-surface-200 p-6 shadow-2xs hover:shadow-md hover:border-[#2563EB]/40 transition-all duration-200 flex flex-col">
                    <div className="flex items-center justify-between mb-5">
                      <div className="w-11 h-11 rounded-xl bg-[#1E3A5F] text-white flex items-center justify-center shadow-xs relative z-10">
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-md bg-[#F5F7FA] text-[#1E3A5F] border border-surface-200">
                        Step {item.step}
                      </span>
                    </div>

                    <h3 className="font-display text-lg font-bold text-[#172033] tracking-tight">
                      {item.title}
                    </h3>

                    <p className="mt-2.5 text-sm text-[#475569] leading-relaxed flex-1">
                      {item.description}
                    </p>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
