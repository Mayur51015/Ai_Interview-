import { Link, useLocation } from 'react-router-dom';
import { ChevronRight, Home } from 'lucide-react';

const ROUTE_LABELS = {
  fresher: 'Fresher Track',
  recruiter: 'Recruiter Desk',
  admin: 'Admin Center',
  dashboard: 'Dashboard',
  interview: 'AI Mock Interview',
  'live-interview': 'Live Interview',
  coding: 'Coding Playground',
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
 * Enterprise Breadcrumb Navigation (Zeal ERP Style)
 */
export default function Breadcrumbs({ customCrumbs, className = '' }) {
  const location = useLocation();

  if (customCrumbs) {
    return (
      <nav aria-label="Breadcrumb" className={`flex items-center gap-1.5 text-xs ${className}`}>
        <Link
          to="/dashboard"
          className="text-[#64748B] hover:text-[#1E3A5F] dark:text-surface-400 dark:hover:text-white transition-colors flex items-center gap-1"
        >
          <Home className="w-3.5 h-3.5" />
          <span>Home</span>
        </Link>
        {customCrumbs.map((crumb, idx) => (
          <div key={crumb.to || crumb.label || `crumb-${idx}`} className="flex items-center gap-1.5">
            <ChevronRight className="w-3.5 h-3.5 text-[#64748B] dark:text-surface-600" />
            {crumb.to ? (
              <Link
                to={crumb.to}
                className="text-[#64748B] hover:text-[#1E3A5F] dark:text-surface-400 dark:hover:text-white transition-colors"
              >
                {crumb.label}
              </Link>
            ) : (
              <span className="font-semibold text-[#172033] dark:text-white">{crumb.label}</span>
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
    <nav aria-label="Breadcrumb" className={`flex items-center gap-1.5 text-xs text-[#64748B] dark:text-surface-400 ${className}`}>
      <Link
        to="/dashboard"
        className="hover:text-[#1E3A5F] dark:hover:text-white transition-colors flex items-center gap-1"
      >
        <Home className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Home</span>
      </Link>

      {crumbs.map((crumb, idx) => {
        const isLast = idx === crumbs.length - 1;
        return (
          <div key={crumb.to} className="flex items-center gap-1.5">
            <ChevronRight className="w-3.5 h-3.5 text-surface-400 dark:text-surface-600 shrink-0" />
            {isLast ? (
              <span className="font-semibold text-[#172033] dark:text-white truncate max-w-[150px] sm:max-w-none">
                {crumb.label}
              </span>
            ) : (
              <Link
                to={crumb.to}
                className="hover:text-[#1E3A5F] dark:hover:text-white transition-colors truncate max-w-[120px] sm:max-w-none"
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
