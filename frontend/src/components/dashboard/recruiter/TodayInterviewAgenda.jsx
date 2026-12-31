import { Link } from 'react-router-dom';
import { Calendar, Video, ArrowRight } from 'lucide-react';

/**
 * TodayInterviewAgenda Component
 */
export default function TodayInterviewAgenda({ interviews = [], loading = false }) {
  if (loading) {
    return (
      <div className="erp-card p-5 space-y-3 animate-pulse">
        <div className="w-48 h-5 bg-[var(--surface-hover)] rounded" />
        <div className="h-20 bg-[var(--surface-hover)] rounded-lg" />
      </div>
    );
  }

  const formatTime = (dateStr) => {
    if (!dateStr) return 'Today';
    try {
      const d = new Date(dateStr);
      return d.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
      });
    } catch {
      return 'Today';
    }
  };

  return (
    <div className="erp-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="erp-section-title">
            Today&apos;s Scheduled Interview Agenda
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Confirmed 1-on-1 candidate mock evaluations
          </p>
        </div>

        <Link
          to="/live-interview"
          className="text-xs font-medium text-[var(--accent-primary)] hover:underline flex items-center gap-1 shrink-0"
        >
          <span>Live Rooms</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {interviews.length === 0 ? (
        <div className="p-7 text-center border border-dashed border-[var(--border-color)] rounded-lg space-y-2 erp-surface-subtle">
          <div className="w-10 h-10 rounded-lg bg-[var(--surface-card)] text-[var(--text-muted)] border border-[var(--border-color)] flex items-center justify-center mx-auto">
            <Calendar className="w-5 h-5" />
          </div>
          <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
            No Interviews Scheduled For Today
          </h3>
          <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto">
            Accepted candidate match offers and scheduled sessions will appear here with room links.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {interviews.map((session) => (
            <div
              key={session.id}
              className="p-3.5 rounded-lg erp-surface-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={session.candidateAvatar}
                  alt={session.candidateName}
                  className="w-9 h-9 rounded-lg object-cover border border-[var(--border-color)] shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-[13px] text-[var(--text-primary)] truncate">
                      {session.candidateName}
                    </span>
                    <span className="badge-success text-[10px]">
                      Confirmed
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] truncate">
                    {session.targetRole} · {formatTime(session.updatedAt)}
                  </p>
                </div>
              </div>

              <div className="shrink-0 flex items-center gap-2 self-end sm:self-auto">
                <Link
                  to={`/live-interview?room=${session.roomId}`}
                  className="btn-primary px-3.5 py-1.5 text-xs"
                >
                  <Video className="w-3.5 h-3.5" />
                  <span>Join Live Room</span>
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
