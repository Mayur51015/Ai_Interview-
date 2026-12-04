import { Link } from 'react-router-dom';
import {
  BrainCircuit,
  FileSearch,
  Target,
  Compass,
  Video,
  BarChart3,
  ArrowUpRight,
  Check,
} from 'lucide-react';
import Reveal from './Reveal';
import { CAPABILITIES } from './landingData';

const ICON_MAP = {
  'ai-mock-interviews': BrainCircuit,
  'resume-intelligence': FileSearch,
  'skill-gap-analysis': Target,
  'hr-simulator': Compass,
  'live-expert-interviews': Video,
  'performance-reports': BarChart3,
};

const TONE_MAP = {
  'ai-mock-interviews': 'bg-[var(--glass-hover)] text-[var(--text-primary)] border-[var(--glass-border-strong)]',
  'resume-intelligence': 'bg-[var(--glass-hover)] text-[var(--text-primary)] border-[var(--glass-border-strong)]',
  'skill-gap-analysis': 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
  'hr-simulator': 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25',
  'live-expert-interviews': 'bg-[var(--glass-hover)] text-[var(--text-primary)] border-[var(--glass-border-strong)]',
  'performance-reports': 'bg-[var(--glass-hover)] text-[var(--text-primary)] border-[var(--glass-border-strong)]',
};

/**
 * Platform Capabilities Grid (#features)
 * Highlights all 6 core preparation modules inside MaVi AI Interview.
 */
export default function CapabilitiesSection({ isAuthenticated }) {
  return (
    <section id="features" className="scroll-mt-20 py-20 lg:py-24 bg-[var(--bg-secondary)] border-b border-[var(--glass-border)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="max-w-2xl mb-12 lg:mb-14">
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider glass-surface-strong text-[var(--text-primary)] mb-4">
              Platform Capabilities
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[var(--text-primary)] tracking-tight">
              Six Connected Modules Built for End-to-End Interview Readiness
            </h2>
            <p className="mt-3.5 text-base text-[var(--text-secondary)] leading-relaxed">
              Every module shares your career track, target role, and resume context—helping you move seamlessly from screening preparation to expert-reviewed performance.
            </p>
          </div>
        </Reveal>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {CAPABILITIES.map((cap, index) => {
            const Icon = ICON_MAP[cap.id] || BrainCircuit;
            const iconTone = TONE_MAP[cap.id] || 'bg-[var(--glass-hover)] text-[var(--text-primary)] border-[var(--glass-border-strong)]';
            const linkTarget = isAuthenticated ? cap.route : '/register';

            return (
              <Reveal key={cap.id} delay={index * 0.04}>
                <article className="h-full glass-card-hover p-6 sm:p-7 flex flex-col justify-between group">
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-5">
                      <div
                        className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${iconTone}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-[var(--glass-surface-strong)] text-[var(--text-secondary)] border border-[var(--glass-border)]">
                        {cap.badge}
                      </span>
                    </div>

                    <h3 className="font-display text-lg font-bold text-[var(--text-primary)] tracking-tight">
                      {cap.title}
                    </h3>

                    <p className="mt-2.5 text-sm text-[var(--text-secondary)] leading-relaxed">
                      {cap.description}
                    </p>

                    <ul className="mt-5 space-y-2 border-t border-[var(--glass-border)] pt-4">
                      {cap.highlights.map((item) => (
                        <li key={item} className="flex items-start gap-2 text-xs text-[var(--text-secondary)]">
                          <Check className="w-3.5 h-3.5 text-[var(--text-primary)] shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6 pt-3 flex items-center justify-between border-t border-[var(--glass-border)]">
                    <Link
                      to={linkTarget}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors focus:outline-none focus-visible:underline"
                    >
                      <span>{isAuthenticated ? 'Open Module' : 'Start with this module'}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </Link>
                    <span className="text-[11px] font-mono text-[var(--text-muted)]">
                      {cap.route}
                    </span>
                  </div>
                </article>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
