import { Link } from 'react-router-dom';
import {
  BrainCircuit,
  FileSearch,
  Target,
  BarChart3,
  Video,
  TrendingUp,
  ArrowUpRight,
  Check,
} from 'lucide-react';
import { CAPABILITIES } from './landingData';

const ICON_MAP = {
  'ai-mock-interviews': BrainCircuit,
  'resume-intelligence': FileSearch,
  'skill-gap-analysis': Target,
  'performance-reports': BarChart3,
  'career-practice': Video,
  'progress-tracking': TrendingUp,
};

/**
 * Section 4: Core Features (#features)
 * Highlights the 6 implemented functional modules across MaVi AI Interview.
 */
export default function CapabilitiesSection({ isAuthenticated }) {
  return (
    <section id="features" className="scroll-mt-16 py-14 lg:py-16 bg-[var(--bg-canvas)] border-b border-[var(--border-color)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-9">
          <span className="badge-primary mb-2.5">Core Features</span>
          <h2 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
            Focused Tools for Complete Interview Preparation
          </h2>
          <p className="mt-2 text-sm text-[var(--text-secondary)] leading-relaxed">
            Each module shares your profile track, target role, and resume context so preparation activities connect end to end.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {CAPABILITIES.map((cap) => {
            const Icon = ICON_MAP[cap.id] || BrainCircuit;
            const linkTarget = isAuthenticated ? cap.route : '/register';

            return (
              <article key={cap.id} className="h-full erp-card-hover p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-3 mb-3.5">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-md bg-[var(--accent-subtle)] text-[var(--accent-primary)] border border-[var(--accent-border)] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <span className="text-[11px] font-mono font-semibold text-[var(--text-muted)]">
                        FEATURE {cap.number}
                      </span>
                    </div>
                    <span className="badge-neutral">{cap.badge}</span>
                  </div>

                  <h3 className="erp-section-title tracking-tight">{cap.title}</h3>

                  <p className="mt-2 text-[13px] text-[var(--text-secondary)] leading-relaxed">
                    {cap.description}
                  </p>

                  <ul className="mt-4 space-y-1.5 border-t border-[var(--border-color)] pt-3">
                    {cap.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2 text-xs text-[var(--text-secondary)]">
                        <Check className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-4 pt-3 flex items-center justify-between border-t border-[var(--border-color)]">
                  <Link
                    to={linkTarget}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-primary)] hover:underline"
                  >
                    <span>{isAuthenticated ? 'Open Workspace' : 'Start Preparing'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                  <span className="text-[11px] font-mono text-[var(--text-muted)]">{cap.route}</span>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
