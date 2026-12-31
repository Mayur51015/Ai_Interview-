import { Link } from 'react-router-dom';
import { Shield, ArrowRight } from 'lucide-react';

/**
 * AdminRecentAuditActivity Component
 * Displays latest immutable administrative audit events.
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
    <div className="erp-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="erp-section-title">
            Recent Administrative Activity
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Immutable audit record of governance decisions and privilege changes
          </p>
        </div>

        <Link
          to="/admin/audit-logs"
          className="text-xs font-medium text-[var(--accent-primary)] hover:underline flex items-center gap-1 shrink-0"
        >
          <span>All Audit Logs</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {loading ? (
        <div className="p-6 text-center text-xs text-[var(--text-muted)]">Loading audit logs...</div>
      ) : logs.length === 0 ? (
        <div className="p-7 text-center border border-dashed border-[var(--border-color)] rounded-lg space-y-2 erp-surface-subtle">
          <div className="w-10 h-10 rounded-lg bg-[var(--surface-card)] text-[var(--text-muted)] border border-[var(--border-color)] flex items-center justify-center mx-auto">
            <Shield className="w-5 h-5" />
          </div>
          <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">No Audit Events Logged</h3>
          <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto">
            Administrative actions, status modifications, and verification reviews will be logged here.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-color)] border border-[var(--border-color)] rounded-lg overflow-hidden text-xs">
          {logs.slice(0, 5).map((l) => (
            <div
              key={l.id}
              className="p-3 bg-[var(--surface-card)] hover:bg-[var(--surface-hover)] transition-colors flex items-center justify-between gap-3"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-[var(--surface-subtle)] border border-[var(--border-color)] text-[var(--text-primary)] uppercase">
                    {formatAction(l.action)}
                  </span>
                  <span className="text-[var(--text-secondary)] truncate">
                    by <strong className="font-medium text-[var(--text-primary)]">{l.actor?.email || 'Admin'}</strong>
                  </span>
                </div>
                <p className="text-[var(--text-muted)] text-[11px] truncate">
                  Target: {l.resourceType} · {formatDate(l.createdAt)}
                </p>
              </div>

              <span className="font-mono text-[11px] text-[var(--text-muted)] shrink-0 hidden sm:inline">
                {l.ipAddress}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
