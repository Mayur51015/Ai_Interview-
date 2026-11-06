import { Link } from 'react-router-dom';
import {
  Users,
  ShieldCheck,
  Video,
  BarChart3,
  Shield,
  Server,
  Settings,
  ArrowRight,
} from 'lucide-react';

/**
 * AdminShortcutsGrid Component
 * Clear 1-click navigation cards for all 7 primary governance operational areas.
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
      title: 'Interview Monitoring',
      description: 'Real-time mock interview telemetry, active rooms & status',
      link: '/admin/interviews',
      icon: Video,
      badge: 'Live Operations',
    },
    {
      title: 'Platform Analytics',
      description: 'User registration growth, interview throughput & funnel metrics',
      link: '/admin/analytics',
      icon: BarChart3,
      badge: 'Telemetry',
    },
    {
      title: 'Audit Logs',
      description: 'Searchable, immutable ledger of all administrative actions',
      link: '/admin/audit-logs',
      icon: Shield,
      badge: 'Security',
    },
    {
      title: 'System Health',
      description: 'MySQL, MongoDB, Supabase, uptime, and latency status',
      link: '/admin/health',
      icon: Server,
      badge: 'Infrastructure',
    },
    {
      title: 'Platform Settings',
      description: 'Configure platform parameters, interview policies, and flags',
      link: '/admin/settings',
      icon: Settings,
      badge: 'Configuration',
    },
  ];

  return (
    <div className="space-y-3">
      <h2 className="text-base font-bold text-[#172033] dark:text-white tracking-tight">
        Administrative Command Center
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {shortcuts.map((sc, i) => {
          const Icon = sc.icon;
          return (
            <Link
              key={i}
              to={sc.link}
              className="p-4 rounded-2xl border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 hover:border-[#2563EB]/50 hover:shadow-xs transition-all flex flex-col justify-between group space-y-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-[#2563EB] flex items-center justify-center shadow-2xs group-hover:bg-[#2563EB] group-hover:text-white transition-colors">
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-surface-100 dark:bg-surface-800 text-[#64748B] dark:text-surface-300">
                    {sc.badge}
                  </span>
                </div>
                <div>
                  <h3 className="text-xs font-bold text-[#172033] dark:text-white group-hover:text-[#2563EB] transition-colors">
                    {sc.title}
                  </h3>
                  <p className="text-[11px] text-[#64748B] dark:text-surface-400 mt-0.5 leading-relaxed">
                    {sc.description}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] pt-1">
                <span>Manage</span>
                <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

