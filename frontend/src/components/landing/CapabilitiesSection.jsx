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
  'ai-mock-interviews': 'bg-blue-50 text-[#2563EB] border-blue-200/70',
  'resume-intelligence': 'bg-indigo-50 text-indigo-700 border-indigo-200/70',
  'skill-gap-analysis': 'bg-emerald-50 text-emerald-700 border-emerald-200/70',
  'hr-simulator': 'bg-amber-50 text-amber-800 border-amber-200/70',
  'live-expert-interviews': 'bg-slate-100 text-[#1E3A5F] border-slate-200',
  'performance-reports': 'bg-cyan-50 text-cyan-800 border-cyan-200/70',
};

/**
 * Platform Capabilities Grid (#features)
 * Highlights all 6 core preparation modules inside MaVi AI Interview.
 */
export default function CapabilitiesSection({ isAuthenticated }) {
  return (
    <section id="features" className="scroll-mt-20 py-20 lg:py-24 bg-[#F5F7FA] border-b border-surface-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="max-w-2xl mb-12 lg:mb-14">
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-white text-[#1E3A5F] border border-surface-200 mb-4">
              Platform Capabilities
            </span>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#172033] tracking-tight">
              Six Connected Modules Built for End-to-End Interview Readiness
            </h2>
            <p className="mt-3.5 text-base text-[#475569] leading-relaxed">
              Every module shares your career track, target role, and resume context—helping you move seamlessly from screening preparation to expert-reviewed performance.
            </p>
          </div>
        </Reveal>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {CAPABILITIES.map((cap, index) => {
            const Icon = ICON_MAP[cap.id] || BrainCircuit;
            const iconTone = TONE_MAP[cap.id] || 'bg-blue-50 text-[#2563EB] border-blue-200/70';
            const linkTarget = isAuthenticated ? cap.route : '/register';

            return (
              <Reveal key={cap.id} delay={index * 0.04}>
                <article className="h-full rounded-2xl bg-white border border-surface-200 p-6 sm:p-7 flex flex-col justify-between shadow-2xs hover:shadow-md hover:border-[#2563EB]/40 transition-all duration-200 group">
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-5">
                      <div
                        className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${iconTone}`}
                      >
                        <Icon className="w-5 h-5" />
                      </div>
                      <span className="px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-[#F5F7FA] text-[#475569] border border-surface-200">
                        {cap.badge}
                      </span>
                    </div>

                    <h3 className="font-display text-lg font-bold text-[#172033] tracking-tight">
                      {cap.title}
                    </h3>

                    <p className="mt-2.5 text-sm text-[#475569] leading-relaxed">
                      {cap.description}
                    </p>

                    <ul className="mt-5 space-y-2 border-t border-surface-100 pt-4">
                      {cap.highlights.map((item) => (
                        <li key={item} className="flex items-start gap-2 text-xs text-[#475569]">
                          <Check className="w-3.5 h-3.5 text-[#2563EB] shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6 pt-3 flex items-center justify-between border-t border-surface-100">
                    <Link
                      to={linkTarget}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E3A5F] group-hover:text-[#2563EB] transition-colors focus:outline-none focus-visible:underline"
                    >
                      <span>{isAuthenticated ? 'Open Module' : 'Start with this module'}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </Link>
                    <span className="text-[11px] font-mono text-surface-400">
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
