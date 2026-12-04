import { Link } from 'react-router-dom';
import { Calendar, Video, ArrowRight, UserCheck, Clock } from 'lucide-react';

/**
 * UpcomingInterviews Component
 * Displays candidate's confirmed or active live interview requests.
 * Filters out expired/cancelled sessions.
 * Optionally surfaces verified online recruiters for live connect.
 */
export default function UpcomingInterviews({
  requests = [],
  verifiedRecruiters = [],
  loading = false,
}) {
  if (loading) {
    return (
      <div className="glass-card p-5 space-y-3 animate-pulse">
        <div className="w-48 h-5 bg-[var(--glass-hover)] rounded" />
        <div className="h-20 bg-[var(--glass-surface-subtle)] rounded-xl" />
      </div>
    );
  }

  // Filter out expired or cancelled requests
  const activeRequests = requests.filter((req) => {
    if (!req) return false;
    const status = (req.status || '').toLowerCase();
    if (['cancelled', 'rejected', 'completed', 'no_match'].includes(status)) return false;
    if (req.expiresAt && status === 'matching') {
      const isExpired = new Date(req.expiresAt).getTime() < Date.now();
      if (isExpired) return false;
    }
    return true;
  });

  const formatDateTime = (dateStr) => {
    if (!dateStr) return 'Scheduled Soon';
    try {
      const d = new Date(dateStr);
      return d.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });
    } catch {
      return 'Scheduled Soon';
    }
  };

  return (
    <div className="glass-card p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[var(--text-primary)] tracking-tight">
            Upcoming & Active Live Sessions
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Confirmed recruiter interviews and live connection requests
          </p>
        </div>

        <Link
          to="/live-interview"
          className="text-xs font-semibold text-[var(--text-primary)] hover:underline flex items-center gap-1"
        >
          <span>Live Connect</span>
          <ArrowRight className="w-3 h-3" />
        </Link>
      </div>

      {activeRequests.length === 0 ? (
        /* Empty State */
        <div className="p-6 text-center border border-dashed border-[var(--glass-border)] rounded-xl space-y-2">
          <div className="w-10 h-10 rounded-xl bg-[var(--glass-hover)] border border-[var(--glass-border)] text-[var(--text-muted)] flex items-center justify-center mx-auto">
            <Calendar className="w-5 h-5" />
          </div>
          <h3 className="text-xs font-bold text-[var(--text-primary)]">
            No Live Interviews Scheduled
          </h3>
          <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto leading-relaxed">
            When a recruiter books a live mock evaluation or you dispatch a live connection request, it will appear here.
          </p>
          <div className="pt-1">
            <Link
              to="/live-interview"
              className="glass-button px-3.5 py-1.5 rounded-xl text-xs font-semibold"
            >
              Request Live Interview
            </Link>
          </div>
        </div>
      ) : (
        /* Real Upcoming Requests */
        <div className="space-y-3">
          {activeRequests.map((req) => {
            const isAccepted = req.status === 'accepted' || req.status === 'in_progress';
            return (
              <div
                key={req.requestId || req.id}
                className="p-4 rounded-xl border border-[var(--glass-border)] bg-[var(--glass-surface-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-[var(--text-primary)]">
                      {req.targetRole || 'Live Mock Interview'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${
                        isAccepted
                          ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
                          : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25'
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>

                  <p className="text-xs text-[var(--text-secondary)]">
                    {req.recruiter?.name ? (
                      <span>With {req.recruiter.name} {req.recruiter.company && `(${req.recruiter.company})`}</span>
                    ) : (
                      <span>Matching with verified corporate recruiter...</span>
                    )}
                    <span> • {formatDateTime(req.createdAt)}</span>
                  </p>
                </div>

                <div className="shrink-0">
                  {isAccepted && req.roomId ? (
                    <Link
                      to={`/live-interview?room=${req.roomId}`}
                      className="btn-primary px-4 py-2 rounded-xl text-xs font-semibold"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Join Live Room</span>
                    </Link>
                  ) : (
                    <span className="text-xs text-[var(--text-muted)] italic flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      Awaiting Recruiter Response
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Secondary: Genuine Verified Online Recruiters */}
      {verifiedRecruiters.length > 0 && (
        <div className="pt-2 border-t border-[var(--glass-border)]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Verified Recruiters Online Now ({verifiedRecruiters.length})
            </span>
            <Link to="/live-interview" className="text-[11px] font-semibold text-[var(--text-primary)] hover:underline">
              Connect
            </Link>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {verifiedRecruiters.slice(0, 4).map((rec) => (
              <div
                key={rec.id || rec.user_id}
                className="px-2.5 py-1.5 rounded-lg border border-[var(--glass-border)] bg-[var(--glass-surface-strong)] flex items-center gap-2 shrink-0 shadow-2xs"
              >
                {rec.avatar ? (
                  <img
                    src={rec.avatar}
                    alt={rec.name || rec.company}
                    className="w-5 h-5 rounded-full object-cover border border-[var(--glass-border)]"
                  />
                ) : (
                  <div className="w-5 h-5 rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] flex items-center justify-center text-[10px] font-bold">
                    {(rec.name || rec.company || 'R').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="text-left">
                  <p className="text-[11px] font-bold text-[var(--text-primary)] leading-none">
                    {rec.company || rec.name}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

