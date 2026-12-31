import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

/**
 * Section 9: Final Call to Action
 */
export default function FinalCtaSection({ isAuthenticated }) {
  return (
    <section className="py-14 lg:py-16 bg-[var(--bg-secondary)]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="erp-card p-7 sm:p-10 shadow-erp-elevated">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
                Structured Interview Readiness
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                Take the Next Step Towards Your Career Goals
              </h2>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-xl">
                Start preparing for interviews with structured practice, useful feedback and tools designed to help you improve.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
              <Link
                to={isAuthenticated ? '/dashboard' : '/register'}
                className="btn-primary px-5 py-2.5 rounded-lg font-semibold text-sm"
              >
                <span>{isAuthenticated ? 'Open Workspace' : 'Get Started with Mavi-AI'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>

              {!isAuthenticated && (
                <Link
                  to="/login"
                  className="btn-secondary px-5 py-2.5 rounded-lg font-semibold text-sm"
                >
                  Login
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
