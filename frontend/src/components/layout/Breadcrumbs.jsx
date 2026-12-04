import { Link, useLocation } from 'react-router-dom';
import { ChevronRight, Home } from 'lucide-react';

const ROUTE_LABELS = {
  fresher: 'Candidate',
  candidate: 'Candidate',
  recruiter: 'Recruiter',
  admin: 'Admin',
  dashboard: 'Dashboard',
  interview: 'AI Mock Interview',
  'live-interview': 'Live Interview',
  'hr-coach': 'AI HR Coach',
  profile: 'My Profile',
  resume: 'Resume Intelligence',
  reports: 'Performance Reports',
  community: 'Community',
  onboarding: 'Onboarding',
  recruiters: 'Recruiter Verification',
  pending: 'Application Status',
};

/**
 * Obsidian Glass Breadcrumb Navigation
 */
export default function Breadcrumbs({ customCrumbs, className = '' }) {
  const location = useLocation();

  if (customCrumbs) {
    return (
      <nav aria-label="Breadcrumb" className={`flex items-center gap-1.5 text-xs ${className}`}>
        <Link
          to="/dashboard"
          className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors flex items-center gap-1"
        >
          <Home className="w-3.5 h-3.5" />
          <span>Home</span>
        </Link>
        {customCrumbs.map((crumb, idx) => (
          <div key={crumb.to || crumb.label || `crumb-${idx}`} className="flex items-center gap-1.5">
            <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            {crumb.to ? (
              <Link
                to={crumb.to}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
              >
                {crumb.label}
              </Link>
            ) : (
              <span className="font-semibold text-[var(--text-primary)]">{crumb.label}</span>
            )}
          </div>
        ))}
      </nav>
    );
  }

  const pathSegments = location.pathname.split('/').filter(Boolean);

  if (pathSegments.length === 0 || location.pathname === '/') {
    return null;
  }

  const crumbs = pathSegments.map((segment, idx) => ({
    label: ROUTE_LABELS[segment.toLowerCase()] || segment.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    to: '/' + pathSegments.slice(0, idx + 1).join('/'),
  }));

  return (
    <nav aria-label="Breadcrumb" className={`flex items-center gap-1.5 text-xs text-[var(--text-muted)] ${className}`}>
      <Link
        to="/dashboard"
        className="hover:text-[var(--text-primary)] transition-colors flex items-center gap-1"
      >
        <Home className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Home</span>
      </Link>

      {crumbs.map((crumb, idx) => {
        const isLast = idx === crumbs.length - 1;
        return (
          <div key={crumb.to} className="flex items-center gap-1.5">
            <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
            {isLast ? (
              <span className="font-semibold text-[var(--text-primary)] truncate max-w-[150px] sm:max-w-none">
                {crumb.label}
              </span>
            ) : (
              <Link
                to={crumb.to}
                className="hover:text-[var(--text-primary)] transition-colors truncate max-w-[120px] sm:max-w-none"
              >
                {crumb.label}
              </Link>
            )}
          </div>
        );
      })}
    </nav>
  );
}
