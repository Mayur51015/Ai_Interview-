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
      <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 shadow-2xs space-y-3 animate-pulse">
        <div className="w-48 h-5 bg-surface-200 dark:bg-surface-800 rounded" />
        <div className="h-20 bg-surface-100 dark:bg-surface-800/60 rounded-xl" />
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
    <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[#172033] dark:text-white tracking-tight">
            Upcoming & Active Live Sessions
          </h2>
          <p className="text-xs text-[#64748B] dark:text-surface-400 mt-0.5">
            Confirmed recruiter interviews and live connection requests
          </p>
        </div>

        <Link
          to="/live-interview"
          className="text-xs font-semibold text-[#2563EB] dark:text-blue-400 hover:underline flex items-center gap-1"
        >
          <span>Live Connect</span>
          <ArrowRight className="w-3 h-3" />
        </Link>
      </div>

      {activeRequests.length === 0 ? (
        /* Empty State */
        <div className="p-6 text-center border border-dashed border-surface-200 dark:border-surface-800 rounded-xl space-y-2">
          <div className="w-10 h-10 rounded-xl bg-surface-100 dark:bg-surface-800 text-[#64748B] flex items-center justify-center mx-auto">
            <Calendar className="w-5 h-5" />
          </div>
          <h3 className="text-xs font-bold text-[#172033] dark:text-white">
            No Live Interviews Scheduled
          </h3>
          <p className="text-xs text-[#64748B] dark:text-surface-400 max-w-sm mx-auto leading-relaxed">
            When a recruiter books a live mock evaluation or you dispatch a live connection request, it will appear here.
          </p>
          <div className="pt-1">
            <Link
              to="/live-interview"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-[#172033] dark:text-white hover:bg-surface-50 shadow-2xs"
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
                className="p-4 rounded-xl border border-surface-200 dark:border-surface-800 bg-surface-50/60 dark:bg-surface-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-[#172033] dark:text-white">
                      {req.targetRole || 'Live Mock Interview'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                        isAccepted
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/50'
                          : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200/50'
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>

                  <p className="text-xs text-[#64748B] dark:text-surface-400">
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
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-xs transition-colors"
                    >
                      <Video className="w-3.5 h-3.5" />
                      <span>Join Live Room</span>
                    </Link>
                  ) : (
                    <span className="text-xs text-slate-400 italic flex items-center gap-1">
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
        <div className="pt-2 border-t border-surface-100 dark:border-surface-800/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#94A3B8] dark:text-surface-400 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Verified Recruiters Online Now ({verifiedRecruiters.length})
            </span>
            <Link to="/live-interview" className="text-[11px] font-semibold text-[#2563EB] hover:underline">
              Connect
            </Link>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {verifiedRecruiters.slice(0, 4).map((rec) => (
              <div
                key={rec.id || rec.user_id}
                className="px-2.5 py-1.5 rounded-lg border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-800 flex items-center gap-2 shrink-0 shadow-2xs"
              >
                {rec.avatar ? (
                  <img
                    src={rec.avatar}
                    alt={rec.name || rec.company}
                    className="w-5 h-5 rounded-full object-cover border border-slate-200"
                  />
                ) : (
                  <div className="w-5 h-5 rounded-full bg-[#1E3A5F] text-white flex items-center justify-center text-[10px] font-bold">
                    {(rec.name || rec.company || 'R').charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="text-left">
                  <p className="text-[11px] font-bold text-[#172033] dark:text-white leading-none">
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

