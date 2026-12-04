import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import Reveal from './Reveal';

/**
 * Final Conversion CTA Section
 * Clean, authoritative call to action matching the MaVi brand identity.
 */
export default function FinalCtaSection({ isAuthenticated }) {
  return (
    <section className="py-20 lg:py-24 bg-[var(--bg-secondary)]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="rounded-3xl glass-surface-strong p-8 sm:p-12 lg:p-14 relative overflow-hidden">
            {/* Subtle structural grid accent inside CTA card */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(133,133,133,0.18)_1px,transparent_1px)] [background-size:24px_24px] opacity-35"
            />

            <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-8">
              <div className="max-w-2xl space-y-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Prepare Smarter. Practice Better. Get Interview-Ready.
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[var(--text-primary)]">
                  Take the Next Step Towards Your Career.
                </h2>
                <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-xl">
                  Configure your target track and experience tier, run realistic technical or non-technical mock interviews, and build verifiable readiness at your own pace.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
                <Link
                  to={isAuthenticated ? '/dashboard' : '/register'}
                  className="btn-primary px-6 py-3.5 rounded-xl font-semibold text-sm group"
                >
                  <span>{isAuthenticated ? 'Go to Dashboard' : 'Get Started'}</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </Link>

                {!isAuthenticated && (
                  <Link
                    to="/login"
                    className="glass-button px-5 py-3.5 rounded-xl font-semibold text-sm"
                  >
                    Sign In
                  </Link>
                )}
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
