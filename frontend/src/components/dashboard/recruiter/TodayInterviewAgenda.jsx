import { Link } from 'react-router-dom';
import { Calendar, Video, Clock, CheckCircle2, ArrowRight } from 'lucide-react';

/**
 * TodayInterviewAgenda Component
 * Chronological agenda of confirmed live interviews for this recruiter.
 * Direct "Join Room" button when session is active or ready.
 */
export default function TodayInterviewAgenda({ interviews = [], loading = false }) {
  if (loading) {
    return (
      <div className="glass-card p-5 space-y-3 animate-pulse">
        <div className="w-48 h-5 bg-[var(--glass-hover)] rounded" />
        <div className="h-20 bg-[var(--glass-hover)] rounded-xl" />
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
    <div className="glass-card p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[var(--text-primary)] tracking-tight">
            Today's Scheduled Interview Agenda
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Confirmed 1-on-1 candidate mock evaluations
          </p>
        </div>

        <Link
          to="/live-interview"
          className="text-xs font-semibold text-[var(--text-primary)] hover:underline flex items-center gap-1"
        >
          <span>Live Rooms</span>
          <ArrowRight className="w-3 h-3" />
        </Link>
      </div>

      {interviews.length === 0 ? (
        /* Empty State */
        <div className="p-8 text-center border border-dashed border-[var(--glass-border)] rounded-xl space-y-2 glass-surface-subtle">
          <div className="w-10 h-10 rounded-xl bg-[var(--glass-hover)] text-[var(--text-muted)] border border-[var(--glass-border)] flex items-center justify-center mx-auto">
            <Calendar className="w-5 h-5" />
          </div>
          <h3 className="text-xs font-bold text-[var(--text-primary)]">
            No Interviews Scheduled For Today
          </h3>
          <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto leading-relaxed">
            When you accept candidate match offers or schedule sessions, they will be listed here with direct room links.
          </p>
        </div>
      ) : (
        /* Scheduled Agenda List */
        <div className="space-y-3">
          {interviews.map((session) => (
            <div
              key={session.id}
              className="p-4 rounded-xl glass-surface-subtle border border-[var(--glass-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-[var(--glass-border-strong)] transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={session.candidateAvatar}
                  alt={session.candidateName}
                  className="w-10 h-10 rounded-xl object-cover border border-[var(--glass-border)] shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-xs text-[var(--text-primary)] truncate">
                      {session.candidateName}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                      Confirmed
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] truncate">
                    {session.targetRole} • {formatTime(session.updatedAt)}
                  </p>
                </div>
              </div>

              <div className="shrink-0 flex items-center gap-2 self-end sm:self-auto">
                <Link
                  to={`/live-interview?room=${session.roomId}`}
                  className="btn-primary px-4 py-2 text-xs"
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

