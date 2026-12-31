import { Link } from 'react-router-dom';
import {
  Users,
  ShieldCheck,
  UserCheck,
  ShieldAlert,
  Video,
  BarChart3,
  Shield,
  Server,
  Settings,
  ArrowRight,
} from 'lucide-react';

/**
 * AdminShortcutsGrid Component
 * Quick-access operational directory covering all administrative governance routes.
 */
export default function AdminShortcutsGrid() {
  const shortcuts = [
    {
      title: 'User Management',
      description: 'Search accounts, manage roles, suspend or review dossiers',
      link: '/admin/users',
      icon: Users,
      badge: 'Directory',
    },
    {
      title: 'Recruiter Verification',
      description: 'Review corporate credentials and evaluate onboarding queue',
      link: '/admin/recruiters',
      icon: ShieldCheck,
      badge: 'Governance',
    },
    {
      title: 'Interviewer Approvals',
      description: 'Approve or review expert interviewers for peer bookings',
      link: '/admin/expert-interviewers',
      icon: UserCheck,
      badge: 'Approvals',
    },
    {
      title: 'Evaluation Review Queue',
      description: 'Audit disputes, low-confidence AI reviews, and overrides',
      link: '/admin/review-queue',
      icon: ShieldAlert,
      badge: 'Audit',
    },
    {
      title: 'Interview Monitoring',
      description: 'Monitor mock interview telemetry, active rooms, and statuses',
      link: '/admin/interviews',
      icon: Video,
      badge: 'Operations',
    },
    {
      title: 'Platform Analytics',
      description: 'Registration growth, interview throughput, and role breakdown',
      link: '/admin/analytics',
      icon: BarChart3,
      badge: 'Telemetry',
    },
    {
      title: 'Audit Logs',
      description: 'Immutable ledger of all administrative security actions',
      link: '/admin/audit-logs',
      icon: Shield,
      badge: 'Security',
    },
    {
      title: 'System Health',
      description: 'MySQL, MongoDB, Supabase, uptime, and response latency',
      link: '/admin/health',
      icon: Server,
      badge: 'Infrastructure',
    },
    {
      title: 'Platform Settings',
      description: 'Inspect platform policies, thresholds, and runtime settings',
      link: '/admin/settings',
      icon: Settings,
      badge: 'Configuration',
    },
  ];

  return (
    <div className="space-y-3">
      <h2 className="erp-section-title">
        Administrative Modules
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {shortcuts.map((sc) => {
          const Icon = sc.icon;
          return (
            <Link
              key={sc.link}
              to={sc.link}
              className="erp-card-hover p-4 flex flex-col justify-between group space-y-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="w-8 h-8 rounded-lg bg-[var(--accent-subtle)] border border-[var(--accent-border)] text-[var(--accent-primary)] flex items-center justify-center group-hover:bg-[var(--btn-primary-bg)] group-hover:text-white transition-colors">
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="badge-neutral text-[11px]">
                    {sc.badge}
                  </span>
                </div>
                <div>
                  <h3 className="erp-card-title">
                    {sc.title}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                    {sc.description}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 text-xs font-medium text-[var(--accent-primary)] pt-1">
                <span>Open Module</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
