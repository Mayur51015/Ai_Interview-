import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Video, ArrowRight, Clock } from 'lucide-react';

/**
 * UpcomingInterviews Component
 * Displays active live interview requests and verified online recruiters.
 */
export default function UpcomingInterviews({
  requests = [],
  verifiedRecruiters = [],
  loading = false,
}) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);

  if (loading) {
    return (
      <div className="erp-card p-5 space-y-3 animate-pulse">
        <div className="w-48 h-5 bg-[var(--surface-hover)] rounded" />
        <div className="h-20 bg-[var(--surface-subtle)] rounded-lg" />
      </div>
    );
  }

  const activeRequests = requests.filter((req) => {
    if (!req) return false;
    const status = (req.status || '').toLowerCase();
    if (['cancelled', 'rejected', 'completed', 'no_match'].includes(status)) return false;
    if (req.expiresAt && status === 'matching') {
      const isExpired = new Date(req.expiresAt).getTime() < nowMs;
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
    <div className="erp-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="erp-section-title">
            Upcoming &amp; Active Live Sessions
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Confirmed recruiter interviews and live connection requests
          </p>
        </div>

        <Link
          to="/live-interview"
          className="text-xs font-medium text-[var(--accent-primary)] hover:underline flex items-center gap-1 shrink-0"
        >
          <span>Live Connect</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {activeRequests.length === 0 ? (
        <div className="p-6 text-center border border-dashed border-[var(--border-color)] rounded-lg space-y-2 erp-surface-subtle">
          <div className="w-9 h-9 rounded-lg bg-[var(--surface-card)] border border-[var(--border-color)] text-[var(--text-muted)] flex items-center justify-center mx-auto">
            <Calendar className="w-4 h-4" />
          </div>
          <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
            No Live Interviews Scheduled
          </h3>
          <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto leading-relaxed">
            Confirmed expert bookings and live recruiter requests will appear here.
          </p>
          <div className="pt-1">
            <Link
              to="/live-interview"
              className="btn-secondary px-3.5 py-1.5 text-xs font-medium"
            >
              Request Live Interview
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {activeRequests.map((req) => {
            const isAccepted = req.status === 'accepted' || req.status === 'in_progress';
            return (
              <div
                key={req.requestId || req.id}
                className="p-3.5 rounded-lg erp-surface-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[13px] text-[var(--text-primary)]">
                      {req.targetRole || 'Live Mock Interview'}
                    </span>
                    <span className={isAccepted ? 'badge-success uppercase text-[10px]' : 'badge-warning uppercase text-[10px]'}>
                      {req.status}
                    </span>
                  </div>

                  <p className="text-xs text-[var(--text-secondary)]">
                    {req.recruiter?.name ? (
                      <span>With {req.recruiter.name} {req.recruiter.company && `(${req.recruiter.company})`}</span>
                    ) : (
                      <span>Matching with verified recruiter...</span>
                    )}
                    <span> · {formatDateTime(req.createdAt)}</span>
                  </p>
                </div>

                <div className="shrink-0">
                  {isAccepted && req.roomId ? (
                    <Link
                      to={`/live-interview?room=${req.roomId}`}
                      className="btn-primary px-3.5 py-1.5 text-xs font-semibold"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Join Room</span>
                    </Link>
                  ) : (
                    <span className="text-xs text-[var(--text-muted)] flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      Awaiting Recruiter
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {verifiedRecruiters.length > 0 && (
        <div className="pt-2.5 border-t border-[var(--border-color)]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-[var(--text-muted)] flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Verified Recruiters Online ({verifiedRecruiters.length})
            </span>
            <Link to="/live-interview" className="text-xs font-medium text-[var(--accent-primary)] hover:underline">
              Connect
            </Link>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {verifiedRecruiters.slice(0, 4).map((rec) => (
              <div
                key={rec.id || rec.user_id}
                className="px-2.5 py-1.5 rounded-md border border-[var(--border-color)] bg-[var(--surface-card)] flex items-center gap-2 shrink-0"
              >
                {rec.avatar ? (
                  <img
                    src={rec.avatar}
                    alt={rec.name || rec.company}
                    className="w-5 h-5 rounded-full object-cover border border-[var(--border-color)]"
                  />
                ) : (
                  <div className="w-5 h-5 rounded-full bg-[var(--accent-primary)] text-white flex items-center justify-center text-[10px] font-semibold">
                    {(rec.name || rec.company || 'R').charAt(0).toUpperCase()}
                  </div>
                )}
                <p className="text-xs font-medium text-[var(--text-primary)]">
                  {rec.company || rec.name}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
