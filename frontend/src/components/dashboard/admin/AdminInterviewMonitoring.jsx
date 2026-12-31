import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

/**
 * AdminInterviewMonitoring Component
 * Live operational interview status counters and recent sessions.
 */
export default function AdminInterviewMonitoring({ stats = {}, interviews = [], loading = false }) {
  const getStatusClass = (status) => {
    switch (status?.toLowerCase()) {
      case 'accepted':
      case 'in_progress':
        return 'badge-success';
      case 'completed':
        return 'badge-primary';
      case 'cancelled':
        return 'badge-danger';
      default:
        return 'badge-neutral';
    }
  };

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

  return (
    <div className="erp-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="erp-section-title">
            Interview Operations Monitoring
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Active rooms, scheduled mock sessions, and completion telemetry
          </p>
        </div>

        <Link
          to="/admin/interviews"
          className="text-xs font-medium text-[var(--accent-primary)] hover:underline flex items-center gap-1 shrink-0"
        >
          <span>All Sessions</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* 4 Status Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3 rounded-lg erp-surface-subtle">
          <p className="text-[11px] font-medium text-[var(--text-muted)]">Scheduled / Active</p>
          <p className="text-lg font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums">
            {stats.interviews?.scheduled ?? stats.interviews?.inProgress ?? 0}
          </p>
        </div>
        <div className="p-3 rounded-lg erp-surface-subtle">
          <p className="text-[11px] font-medium text-[var(--text-muted)]">In Queue</p>
          <p className="text-lg font-semibold text-[var(--text-primary)] mt-0.5 tabular-nums">
            {stats.interviews?.inProgress ?? 0}
          </p>
        </div>
        <div className="p-3 rounded-lg erp-surface-subtle">
          <p className="text-[11px] font-medium text-[var(--text-muted)]">Completed</p>
          <p className="text-lg font-semibold text-[var(--text-primary)] mt-0.5 tabular-nums">
            {stats.interviews?.completed ?? 0}
          </p>
        </div>
        <div className="p-3 rounded-lg erp-surface-subtle">
          <p className="text-[11px] font-medium text-[var(--text-muted)]">Cancelled</p>
          <p className="text-lg font-semibold text-[var(--text-muted)] mt-0.5 tabular-nums">
            {stats.interviews?.cancelled ?? 0}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="p-6 text-center text-xs text-[var(--text-muted)]">Loading sessions...</div>
      ) : interviews.length === 0 ? (
        <div className="p-6 text-center border border-dashed border-[var(--border-color)] rounded-lg space-y-1 erp-surface-subtle">
          <p className="text-[13px] font-semibold text-[var(--text-primary)]">No Recent Live Sessions</p>
          <p className="text-xs text-[var(--text-muted)]">Candidate-recruiter interview requests will appear here.</p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-color)] border border-[var(--border-color)] rounded-lg overflow-hidden text-xs">
          {interviews.slice(0, 4).map((s) => (
            <div
              key={s.id}
              className="p-3 bg-[var(--surface-card)] hover:bg-[var(--surface-hover)] transition-colors flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[var(--text-primary)] truncate">
                    {s.targetRole}
                  </span>
                  <span className={`${getStatusClass(s.status)} text-[10px] uppercase`}>
                    {s.status}
                  </span>
                </div>
                <p className="text-[var(--text-muted)] mt-0.5 truncate">
                  Candidate: {s.candidate?.name} · Interviewer: {s.recruiter?.name || 'Awaiting Match'} · {formatDate(s.createdAt)}
                </p>
              </div>

              {s.roomId && s.status === 'in_progress' && (
                <Link
                  to={`/live-interview?room=${s.roomId}`}
                  className="btn-primary px-2.5 py-1 text-[11px] shrink-0"
                >
                  Join Room
                </Link>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
