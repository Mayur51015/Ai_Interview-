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
    <div className="glass-card p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[var(--text-primary)] tracking-tight">
            Recent Administrative Activity
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Immutable audit record of governance decisions and privilege changes
          </p>
        </div>

        <Link
          to="/admin/audit-logs"
          className="text-xs font-semibold text-[var(--text-primary)] hover:underline flex items-center gap-1"
        >
          <span>All Audit Logs</span>
          <ArrowRight className="w-3 h-3" />
        </Link>
      </div>

      {loading ? (
        <div className="p-6 text-center text-xs text-[var(--text-muted)]">Loading audit logs...</div>
      ) : logs.length === 0 ? (
        <div className="p-8 text-center border border-dashed border-[var(--glass-border)] rounded-xl space-y-2 glass-surface-subtle">
          <div className="w-10 h-10 rounded-xl bg-[var(--glass-hover)] text-[var(--text-muted)] border border-[var(--glass-border)] flex items-center justify-center mx-auto">
            <Shield className="w-5 h-5" />
          </div>
          <h3 className="text-xs font-bold text-[var(--text-primary)]">No Audit Events Logged</h3>
          <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto leading-relaxed">
            Administrative actions, status modifications, and verification reviews will be audited here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--glass-border)] border border-[var(--glass-border)] rounded-xl overflow-hidden text-xs">
          {logs.slice(0, 5).map((l) => (
            <div
              key={l.id}
              className="p-3.5 glass-surface-subtle hover:bg-[var(--glass-hover)] transition-colors flex items-center justify-between gap-3"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[var(--glass-surface-strong)] border border-[var(--glass-border)] text-[var(--text-primary)] uppercase">
                    {formatAction(l.action)}
                  </span>
                  <span className="text-[var(--text-secondary)] text-[11px] truncate">
                    by <strong>{l.actor?.email || 'Admin'}</strong>
                  </span>
                </div>
                <p className="text-[var(--text-muted)] text-[11px] truncate">
                  Target: {l.resourceType} • {formatDate(l.createdAt)}
                </p>
              </div>

              <span className="font-mono text-[10px] text-[var(--text-muted)] shrink-0 hidden sm:inline">
                {l.ipAddress}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

