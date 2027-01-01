import { Link, useLocation } from 'react-router-dom';
import { ChevronRight, Home } from 'lucide-react';

const ROUTE_LABELS = {
  fresher: 'Candidate',
  candidate: 'Candidate',
  recruiter: 'Recruiter',
  interviewer: 'Interviewer',
  admin: 'Admin',
  dashboard: 'Dashboard',
  interview: 'AI Mock Interview',
  'live-interview': 'Live Interview',
  'hr-coach': 'HR Simulator',
  interviewers: 'Expert Interviewers',
  availability: 'Availability',
  profile: 'My Profile',
  settings: 'Settings',
  resume: 'Resume Analyzer',
  reports: 'Performance Reports',
  community: 'Community Forum',
  onboarding: 'Onboarding',
  recruiters: 'Recruiter Verification',
  'expert-interviewers': 'Interviewer Approvals',
  'review-queue': 'Evaluation Review Queue',
  interviews: 'Interview Monitoring',
  analytics: 'Platform Analytics',
  'audit-logs': 'Security Audit Logs',
  health: 'System Diagnostics',
  candidates: 'Candidate Pipeline',
  users: 'User Directory',
  pending: 'Application Status',
  opportunities: 'Opportunities',
};

/**
 * Educational ERP Breadcrumb Trail
 */
export default function Breadcrumbs({ customCrumbs, className = '' }) {
  const location = useLocation();

  if (customCrumbs) {
    return (
      <nav aria-label="Breadcrumb" className={`flex items-center gap-1.5 text-xs ${className}`}>
        <Link
          to="/dashboard"
          className="text-[var(--text-muted)] hover:text-[var(--accent-primary)] transition-colors flex items-center gap-1"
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
                className="text-[var(--text-muted)] hover:text-[var(--accent-primary)] transition-colors"
              >
                {crumb.label}
              </Link>
            ) : (
              <span className="font-medium text-[var(--text-primary)]">{crumb.label}</span>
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
        className="hover:text-[var(--accent-primary)] transition-colors flex items-center gap-1"
      >
        <Home className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Portal</span>
      </Link>

      {crumbs.map((crumb, idx) => {
        const isLast = idx === crumbs.length - 1;
        return (
          <div key={crumb.to} className="flex items-center gap-1.5 min-w-0">
            <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
            {isLast ? (
              <span className="font-medium text-[var(--text-primary)] truncate max-w-[160px] sm:max-w-none">
                {crumb.label}
              </span>
            ) : (
              <Link
                to={crumb.to}
                className="hover:text-[var(--accent-primary)] transition-colors truncate max-w-[120px] sm:max-w-none"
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
