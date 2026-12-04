import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Mail, Globe, X } from 'lucide-react';
import { RiGithubFill, RiLinkedinFill, RiTwitterXLine } from 'react-icons/ri';
import { LEGAL_AND_CONTACT_CONTENT } from './landingData';

/**
 * Landing Footer Section
 * Provides structured Product, About, Contact, Privacy Policy, Terms,
 * and accessible social/repository links ready for full app navigation.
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

  const productLinks = [
    { label: 'AI Mock Interviews', to: isAuthenticated ? '/interview' : '/register' },
    { label: 'Resume Intelligence', to: isAuthenticated ? '/resume' : '/register' },
    { label: 'Skill Gap Analysis', to: isAuthenticated ? '/dashboard' : '/register' },
    { label: 'HR Interview Simulator', to: isAuthenticated ? '/hr-coach' : '/register' },
    { label: 'Live Expert Interviews', to: isAuthenticated ? '/candidate/interviewers' : '/register' },
    { label: 'Performance Reports', to: isAuthenticated ? '/reports' : '/register' },
  ];

  const aboutLinks = [
    { label: 'Product Showcase', href: '#product', id: 'product' },
    { label: 'Platform Capabilities', href: '#features', id: 'features' },
    { label: 'Career Tracks', href: '#tracks', id: 'tracks' },
    { label: 'How It Works', href: '#how-it-works', id: 'how-it-works' },
    { label: 'Why MaVi', href: '#about', id: 'about' },
    { label: 'FAQ', href: '#faq', id: 'faq' },
  ];

  return (
    <footer className="bg-[var(--bg-primary)] border-t border-[var(--glass-border)] text-[var(--text-secondary)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          {/* Brand Column */}
          <div className="md:col-span-5 space-y-4">
            <div className="flex items-center gap-2.5">
              {logo}
              <div>
                <p className="font-display text-base font-bold text-[var(--text-primary)] tracking-tight">
                  MaVi AI Interview
                </p>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Career Intelligence Platform
                </p>
              </div>
            </div>

            <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-sm">
              Prepare Smarter. Practice Better. Get Interview-Ready. Structured AI and expert-guided interview preparation for freshers and experienced professionals.
            </p>

            {/* Social / External Links */}
            <div className="flex items-center gap-2.5 pt-1">
              <a
                href="https://github.com/Mayur51015/Ai_Interview-"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="MaVi AI Interview on GitHub"
                className="w-9 h-9 rounded-lg border border-[var(--glass-border)] bg-[var(--glass-surface)] hover:bg-[var(--glass-hover)] hover:border-[var(--glass-border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
              >
                <RiGithubFill className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => setActiveDocKey('contact')}
                aria-label="Connect via LinkedIn / Platform Contact"
                className="w-9 h-9 rounded-lg border border-[var(--glass-border)] bg-[var(--glass-surface)] hover:bg-[var(--glass-hover)] hover:border-[var(--glass-border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
              >
                <RiLinkedinFill className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setActiveDocKey('contact')}
                aria-label="Connect via X / Platform Updates"
                className="w-9 h-9 rounded-lg border border-[var(--glass-border)] bg-[var(--glass-surface)] hover:bg-[var(--glass-hover)] hover:border-[var(--glass-border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
              >
                <RiTwitterXLine className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setActiveDocKey('contact')}
                aria-label="Contact MaVi AI Interview"
                className="w-9 h-9 rounded-lg border border-[var(--glass-border)] bg-[var(--glass-surface)] hover:bg-[var(--glass-hover)] hover:border-[var(--glass-border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
              >
                <Mail className="w-4 h-4" />
              </button>
              <a
                href="#product"
                onClick={scrollToSection('product')}
                aria-label="MaVi Platform Overview"
                className="w-9 h-9 rounded-lg border border-[var(--glass-border)] bg-[var(--glass-surface)] hover:bg-[var(--glass-hover)] hover:border-[var(--glass-border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
              >
                <Globe className="w-4 h-4" />
              </a>
            </div>
          </div>

          {/* Product Column */}
          <div className="md:col-span-3 space-y-3.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
              Product
            </h3>
            <ul className="space-y-2.5 text-sm">
              {productLinks.map((item) => (
                <li key={item.label}>
                  <Link
                    to={item.to}
                    className="hover:text-[var(--text-primary)] transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* About Column */}
          <div className="md:col-span-2 space-y-3.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
              About
            </h3>
            <ul className="space-y-2.5 text-sm">
              {aboutLinks.map((item) => (
                <li key={item.label}>
                  <a
                    href={item.href}
                    onClick={scrollToSection(item.id)}
                    className="hover:text-[var(--text-primary)] transition-colors"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Resources & Legal Column */}
          <div className="md:col-span-2 space-y-3.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
              Legal & Support
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <button
                  type="button"
                  onClick={() => setActiveDocKey('contact')}
                  className="hover:text-[var(--text-primary)] transition-colors text-left"
                >
                  Contact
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
                  Terms
                </button>
              </li>
              <li>
                <Link to="/login" className="hover:text-[var(--text-primary)] transition-colors">
                  Sign In
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-[var(--text-primary)] transition-colors">
                  Get Started
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright Row */}
        <div className="mt-12 pt-6 border-t border-[var(--glass-border)] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--text-muted)]">
          <p>
            © {new Date().getFullYear()} MaVi AI Interview. All rights reserved.
          </p>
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
              Terms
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

      {/* Accessible Informational Modal for Contact / Privacy / Terms */}
      {activeDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="landing-legal-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-md"
          onClick={() => setActiveDocKey(null)}
        >
          <div
            className="w-full max-w-lg glass-card p-6 sm:p-7 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[var(--glass-border)] pb-4">
              <div>
                <h4 id="landing-legal-modal-title" className="font-display text-lg font-bold text-[var(--text-primary)]">
                  {activeDoc.title}
                </h4>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">{activeDoc.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveDocKey(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--glass-hover)] transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-sm text-[var(--text-secondary)] leading-relaxed">
              {activeDoc.body.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>

            <div className="pt-3 border-t border-[var(--glass-border)] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveDocKey(null)}
                className="btn-primary px-4 py-2 rounded-lg text-xs font-semibold"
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
