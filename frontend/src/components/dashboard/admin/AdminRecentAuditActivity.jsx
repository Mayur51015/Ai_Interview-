import { Link } from 'react-router-dom';
import { Shield, ArrowRight, User, Clock, FileText } from 'lucide-react';

/**
 * AdminRecentAuditActivity Component
 * Displays the latest immutable events recorded in administrative audit logs.
 * Strictly uses real database audit entries.
 */
export default function AdminRecentAuditActivity({ logs = [], loading = false }) {
  const formatDate = (dateStr) => {
    if (!dateStr) return 'Recently';
    try {
      return new Date(dateStr).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
    } catch {
      return 'Recently';
    }
  };

  const formatAction = (action) => {
    if (!action) return 'SYSTEM_ACTION';
    return action.replace(/_/g, ' ');
  };

  return (
    <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[#172033] dark:text-white tracking-tight">
            Recent Administrative Activity
          </h2>
          <p className="text-xs text-[#64748B] dark:text-surface-400 mt-0.5">
            Immutable audit record of governance decisions and privilege changes
          </p>
        </div>

        <Link
          to="/admin/audit-logs"
          className="text-xs font-semibold text-[#2563EB] dark:text-blue-400 hover:underline flex items-center gap-1"
        >
          <span>All Audit Logs</span>
          <ArrowRight className="w-3 h-3" />
        </Link>
      </div>

      {loading ? (
        <div className="p-6 text-center text-xs text-[#64748B]">Loading audit logs...</div>
      ) : logs.length === 0 ? (
        <div className="p-8 text-center border border-dashed border-surface-200 dark:border-surface-800 rounded-xl space-y-2">
          <div className="w-10 h-10 rounded-xl bg-surface-100 dark:bg-surface-800 text-[#64748B] flex items-center justify-center mx-auto">
            <Shield className="w-5 h-5" />
          </div>
          <h3 className="text-xs font-bold text-[#172033] dark:text-white">No Audit Events Logged</h3>
          <p className="text-xs text-[#64748B] dark:text-surface-400 max-w-sm mx-auto leading-relaxed">
            Administrative actions, status modifications, and verification reviews will be audited here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-surface-100 dark:divide-surface-800 border border-surface-200 dark:border-surface-800 rounded-xl overflow-hidden text-xs">
          {logs.slice(0, 5).map((l) => (
            <div
              key={l.id}
              className="p-3.5 bg-white dark:bg-surface-900 hover:bg-surface-50 dark:hover:bg-surface-800/40 transition-colors flex items-center justify-between gap-3"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-surface-100 dark:bg-surface-800 text-[#172033] dark:text-white uppercase">
                    {formatAction(l.action)}
                  </span>
                  <span className="text-[#64748B] dark:text-surface-400 text-[11px] truncate">
                    by <strong>{l.actor?.email || 'Admin'}</strong>
                  </span>
                </div>
                <p className="text-[#94A3B8] text-[11px] truncate">
                  Target: {l.resourceType} • {formatDate(l.createdAt)}
                </p>
              </div>

              <span className="font-mono text-[10px] text-slate-400 shrink-0 hidden sm:inline">
                {l.ipAddress}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

