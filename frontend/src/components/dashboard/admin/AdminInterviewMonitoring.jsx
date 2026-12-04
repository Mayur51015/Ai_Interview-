import { Link } from 'react-router-dom';
import { Video, ArrowRight, Clock, CheckCircle2, AlertCircle } from 'lucide-react';

/**
 * AdminInterviewMonitoring Component
 * Displays live operational interview status, scheduled sessions, and recent session activity.
 * Exposes links to /admin/interviews while respecting candidate privacy.
 */
export default function AdminInterviewMonitoring({ stats = {}, interviews = [], loading = false }) {
  const getStatusBadge = (status) => {
    switch (status?.toLowerCase()) {
      case 'accepted':
      case 'in_progress':
        return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
      case 'completed':
        return 'bg-[var(--glass-surface-strong)] text-[var(--text-primary)] border-[var(--glass-border-strong)]';
      case 'cancelled':
        return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
      default:
        return 'bg-[var(--glass-surface)] text-[var(--text-secondary)] border-[var(--glass-border)]';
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
    <div className="glass-card p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[var(--text-primary)] tracking-tight">
            Interview Operations Monitoring
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Active rooms, scheduled mock sessions, and completion telemetry
          </p>
        </div>

        <Link
          to="/admin/interviews"
          className="text-xs font-semibold text-[var(--text-primary)] hover:underline flex items-center gap-1"
        >
          <span>All Sessions</span>
          <ArrowRight className="w-3 h-3" />
        </Link>
      </div>

      {/* 4 Status Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3 rounded-xl glass-surface-subtle border border-[var(--glass-border)]">
          <p className="text-[11px] font-semibold text-[var(--text-muted)]">Scheduled / Active</p>
          <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
            {stats.interviews?.scheduled ?? stats.interviews?.inProgress ?? 0}
          </p>
        </div>
        <div className="p-3 rounded-xl glass-surface-subtle border border-[var(--glass-border)]">
          <p className="text-[11px] font-semibold text-[var(--text-muted)]">Matching / In Queue</p>
          <p className="text-lg font-bold text-[var(--text-primary)] mt-0.5">
            {stats.interviews?.inProgress ?? 0}
          </p>
        </div>
        <div className="p-3 rounded-xl glass-surface-subtle border border-[var(--glass-border)]">
          <p className="text-[11px] font-semibold text-[var(--text-muted)]">Completed Sessions</p>
          <p className="text-lg font-bold text-[var(--text-primary)] mt-0.5">
            {stats.interviews?.completed ?? 0}
          </p>
        </div>
        <div className="p-3 rounded-xl glass-surface-subtle border border-[var(--glass-border)]">
          <p className="text-[11px] font-semibold text-[var(--text-muted)]">Cancelled / Expired</p>
          <p className="text-lg font-bold text-[var(--text-muted)] mt-0.5">
            {stats.interviews?.cancelled ?? 0}
          </p>
        </div>
      </div>

      {/* Recent Sessions List */}
      {loading ? (
        <div className="p-6 text-center text-xs text-[var(--text-muted)]">Loading sessions...</div>
      ) : interviews.length === 0 ? (
        <div className="p-6 text-center border border-dashed border-[var(--glass-border)] rounded-xl space-y-1 glass-surface-subtle">
          <p className="text-xs font-semibold text-[var(--text-primary)]">No Recent Live Sessions</p>
          <p className="text-[11px] text-[var(--text-muted)]">Candidate-recruiter interview requests will populate here.</p>
        </div>
      ) : (
        <div className="divide-y divide-[var(--glass-border)] border border-[var(--glass-border)] rounded-xl overflow-hidden text-xs">
          {interviews.slice(0, 4).map((s) => (
            <div
              key={s.id}
              className="p-3 glass-surface-subtle hover:bg-[var(--glass-hover)] transition-colors flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[var(--text-primary)] truncate">
                    {s.targetRole}
                  </span>
                  <span className={`px-2 py-0.2 rounded text-[10px] font-semibold uppercase tracking-wider border ${getStatusBadge(s.status)}`}>
                    {s.status}
                  </span>
                </div>
                <p className="text-[var(--text-muted)] mt-0.5 truncate">
                  Candidate: {s.candidate?.name} • Interviewer: {s.recruiter?.name || 'Awaiting Match'} • {formatDate(s.createdAt)}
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

