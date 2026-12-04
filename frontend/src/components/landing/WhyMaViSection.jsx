import { Target, ClipboardCheck, Layers, TrendingUp, CheckCircle2 } from 'lucide-react';
import Reveal from './Reveal';
import { WHY_MAVI_PILLARS } from './landingData';

const PILLAR_ICONS = {
  personalized: Target,
  'structured-feedback': ClipboardCheck,
  'role-specific': Layers,
  'progress-insights': TrendingUp,
};

/**
 * Why MaVi & Platform Philosophy Section (#about)
 * Highlights MaVi's 4 core value pillars and structured preparation approach.
 */
export default function WhyMaViSection() {
  return (
    <section id="about" className="scroll-mt-20 py-20 lg:py-24 bg-[var(--bg-secondary)] border-b border-[var(--glass-border)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left Column: Mission & Product Positioning */}
          <div className="lg:col-span-5">
            <Reveal>
              <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider glass-surface-strong text-[var(--text-primary)] mb-4">
                Why MaVi AI Interview
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[var(--text-primary)] tracking-tight">
                Structured Practice Designed Around How Real Hiring Loops Work
              </h2>
              <p className="mt-4 text-base text-[var(--text-secondary)] leading-relaxed">
                Most candidates fail interviews not from lack of ability, but because they practice with generic question lists and receive vague feedback. MaVi connects your track, target role, resume diagnostics, and rubric scoring in one deliberate preparation system.
              </p>

              <div className="mt-6 glass-card p-5 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                  Built for Every Stage of Career Progression
                </p>
                <div className="space-y-2.5 text-sm text-[var(--text-secondary)]">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[var(--text-primary)] shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-[var(--text-primary)]">Freshers &amp; Graduates:</strong> Strengthen core fundamentals, project articulation, and structured STAR behavioral stories.
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-[var(--text-primary)] shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-[var(--text-primary)]">Experienced Professionals:</strong> Sharpen architectural trade-offs, functional strategy, and executive clarity.
                    </span>
                  </div>
                </div>
              </div>
            </Reveal>
          </div>

          {/* Right Column: Four Pillars Grid */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-5">
            {WHY_MAVI_PILLARS.map((pillar, idx) => {
              const Icon = PILLAR_ICONS[pillar.id] || Target;
              return (
                <Reveal key={pillar.id} delay={idx * 0.05}>
                  <div className="h-full glass-card-hover p-6">
                    <div className="w-10 h-10 rounded-xl bg-[var(--glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border)] flex items-center justify-center mb-4">
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="font-display text-lg font-bold text-[var(--text-primary)] tracking-tight">
                      {pillar.title}
                    </h3>
                    <p className="mt-2 text-sm text-[var(--text-secondary)] leading-relaxed">
                      {pillar.description}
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
