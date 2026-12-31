import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { RiGithubFill } from 'react-icons/ri';
import { LEGAL_AND_CONTACT_CONTENT, NAV_ITEMS } from './landingData';

/**
 * Section 10: Landing Footer & Contact Anchor (#contact)
 * Includes branding, main navigation links, verified feature links,
 * Privacy Policy, Terms & Conditions, and copyright without fabricated handles/addresses.
 */
export default function LandingFooter({ logo, isAuthenticated }) {
  const [activeDocKey, setActiveDocKey] = useState(null);
  const activeDoc = activeDocKey ? LEGAL_AND_CONTACT_CONTENT[activeDocKey] : null;

  useEffect(() => {
    if (!activeDocKey) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setActiveDocKey(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDocKey]);

  const scrollToSection = (id) => (e) => {
    const el = document.getElementById(id);
    if (el) {
      e.preventDefault();
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const featureLinks = [
    { label: 'AI Mock Interviews', to: isAuthenticated ? '/interview' : '/register' },
    { label: 'Resume Analysis', to: isAuthenticated ? '/resume' : '/register' },
    { label: 'Skill Gap Analysis', to: isAuthenticated ? '/dashboard' : '/register' },
    { label: 'Performance Reports', to: isAuthenticated ? '/reports' : '/register' },
    { label: 'HR Simulator', to: isAuthenticated ? '/hr-coach' : '/register' },
    { label: 'Live Expert Sessions', to: isAuthenticated ? '/candidate/interviewers' : '/register' },
  ];

  return (
    <footer id="contact" className="scroll-mt-16 bg-[var(--surface-card)] border-t border-[var(--border-color)] text-[var(--text-secondary)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-10">
          {/* Brand Column */}
          <div className="md:col-span-5 space-y-3.5">
            <div className="flex items-center gap-2.5">
              {logo}
              <div>
                <p className="font-display text-base font-bold text-[var(--text-primary)] tracking-tight">
                  MaVi AI Interview
                </p>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Interview Preparation Platform
                </p>
              </div>
            </div>

            <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-sm">
              Structured AI mock interviews, resume evaluation, skill-gap insights, and performance reports built to help students and professionals prepare with clarity.
            </p>

            {/* Verified Project Repository Link */}
            <div className="pt-1 flex items-center gap-2.5">
              <a
                href="https://github.com/Mayur51015/Ai_Interview-"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="MaVi AI Interview Project Repository on GitHub"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-[var(--border-color)] bg-[var(--surface-subtle)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] transition-colors"
              >
                <RiGithubFill className="w-4 h-4" />
                <span>Project Repository</span>
              </a>
              <button
                type="button"
                onClick={() => setActiveDocKey('contact')}
                className="inline-flex items-center px-3 py-1.5 rounded-md border border-[var(--border-color)] bg-[var(--surface-subtle)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--text-primary)] transition-colors"
              >
                Contact &amp; Support Info
              </button>
            </div>
          </div>

          {/* Main Navigation Column */}
          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
              Navigation
            </h3>
            <ul className="space-y-2 text-sm">
              {NAV_ITEMS.map((item) => (
                <li key={item.targetId}>
                  <a
                    href={`#${item.targetId}`}
                    onClick={scrollToSection(item.targetId)}
                    className="hover:text-[var(--text-primary)] transition-colors"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
              <li>
                <a
                  href="#preview"
                  onClick={scrollToSection('preview')}
                  className="hover:text-[var(--text-primary)] transition-colors"
                >
                  Platform Preview
                </a>
              </li>
              <li>
                <a
                  href="#faq"
                  onClick={scrollToSection('faq')}
                  className="hover:text-[var(--text-primary)] transition-colors"
                >
                  FAQ
                </a>
              </li>
            </ul>
          </div>

          {/* Platform Features Column */}
          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
              Features
            </h3>
            <ul className="space-y-2 text-sm">
              {featureLinks.map((item) => (
                <li key={item.label}>
                  <Link to={item.to} className="hover:text-[var(--text-primary)] transition-colors">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Account & Legal Column */}
          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
              Account &amp; Policies
            </h3>
            <ul className="space-y-2 text-sm">
              <li>
                <Link to="/login" className="hover:text-[var(--text-primary)] transition-colors">
                  Login
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-[var(--text-primary)] transition-colors">
                  Get Started
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setActiveDocKey('contact')}
                  className="hover:text-[var(--text-primary)] transition-colors text-left"
                >
                  Contact Guidance
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setActiveDocKey('privacy')}
                  className="hover:text-[var(--text-primary)] transition-colors text-left"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setActiveDocKey('terms')}
                  className="hover:text-[var(--text-primary)] transition-colors text-left"
                >
                  Terms &amp; Conditions
                </button>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="mt-10 pt-5 border-t border-[var(--border-color)] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--text-muted)]">
          <p>© {new Date().getFullYear()} MaVi AI Interview. All rights reserved.</p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setActiveDocKey('privacy')}
              className="hover:text-[var(--text-primary)] transition-colors"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setActiveDocKey('terms')}
              className="hover:text-[var(--text-primary)] transition-colors"
            >
              Terms &amp; Conditions
            </button>
            <button
              type="button"
              onClick={() => setActiveDocKey('contact')}
              className="hover:text-[var(--text-primary)] transition-colors"
            >
              Contact
            </button>
          </div>
        </div>
      </div>

      {/* Accessible Dialog for Contact / Privacy / Terms */}
      {activeDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="landing-legal-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          onClick={() => setActiveDocKey(null)}
        >
          <div
            className="w-full max-w-lg erp-card p-6 space-y-4 shadow-erp-elevated"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border-color)] pb-3.5">
              <div>
                <h4 id="landing-legal-modal-title" className="text-base font-bold text-[var(--text-primary)]">
                  {activeDoc.title}
                </h4>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">{activeDoc.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveDocKey(null)}
                aria-label="Close dialog"
                className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-sm text-[var(--text-secondary)] leading-relaxed">
              {activeDoc.body.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>

            <div className="pt-3 border-t border-[var(--border-color)] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveDocKey(null)}
                className="btn-primary px-4 py-2 rounded-md text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </footer>
  );
}
