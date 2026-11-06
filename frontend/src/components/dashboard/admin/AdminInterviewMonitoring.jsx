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
        return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200/50';
      case 'completed':
        return 'bg-blue-50 text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-300 border-blue-200/50';
      case 'cancelled':
        return 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200/50';
      default:
        return 'bg-slate-100 text-slate-700 dark:bg-surface-800 dark:text-surface-300 border-slate-200';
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
    <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[#172033] dark:text-white tracking-tight">
            Interview Operations Monitoring
          </h2>
          <p className="text-xs text-[#64748B] dark:text-surface-400 mt-0.5">
            Active rooms, scheduled mock sessions, and completion telemetry
          </p>
        </div>

        <Link
          to="/admin/interviews"
          className="text-xs font-semibold text-[#2563EB] dark:text-blue-400 hover:underline flex items-center gap-1"
        >
          <span>All Sessions</span>
          <ArrowRight className="w-3 h-3" />
        </Link>
      </div>

      {/* 4 Status Counters */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="p-3 rounded-xl bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700/60">
          <p className="text-[11px] font-semibold text-[#64748B] dark:text-surface-400">Scheduled / Active</p>
          <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
            {stats.interviews?.scheduled ?? stats.interviews?.inProgress ?? 0}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700/60">
          <p className="text-[11px] font-semibold text-[#64748B] dark:text-surface-400">Matching / In Queue</p>
          <p className="text-lg font-bold text-[#2563EB] mt-0.5">
            {stats.interviews?.inProgress ?? 0}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700/60">
          <p className="text-[11px] font-semibold text-[#64748B] dark:text-surface-400">Completed Sessions</p>
          <p className="text-lg font-bold text-indigo-600 dark:text-indigo-400 mt-0.5">
            {stats.interviews?.completed ?? 0}
          </p>
        </div>
        <div className="p-3 rounded-xl bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700/60">
          <p className="text-[11px] font-semibold text-[#64748B] dark:text-surface-400">Cancelled / Expired</p>
          <p className="text-lg font-bold text-[#64748B] dark:text-surface-400 mt-0.5">
            {stats.interviews?.cancelled ?? 0}
          </p>
        </div>
      </div>

      {/* Recent Sessions List */}
      {loading ? (
        <div className="p-6 text-center text-xs text-[#64748B]">Loading sessions...</div>
      ) : interviews.length === 0 ? (
        <div className="p-6 text-center border border-dashed border-surface-200 dark:border-surface-800 rounded-xl space-y-1">
          <p className="text-xs font-semibold text-[#172033] dark:text-white">No Recent Live Sessions</p>
          <p className="text-[11px] text-[#64748B]">Candidate-recruiter interview requests will populate here.</p>
        </div>
      ) : (
        <div className="divide-y divide-surface-100 dark:divide-surface-800 border border-surface-200 dark:border-surface-800 rounded-xl overflow-hidden text-xs">
          {interviews.slice(0, 4).map((s) => (
            <div
              key={s.id}
              className="p-3 bg-white dark:bg-surface-900 hover:bg-surface-50 dark:hover:bg-surface-800/40 transition-colors flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[#172033] dark:text-white truncate">
                    {s.targetRole}
                  </span>
                  <span className={`px-2 py-0.2 rounded text-[10px] font-semibold uppercase tracking-wider border ${getStatusBadge(s.status)}`}>
                    {s.status}
                  </span>
                </div>
                <p className="text-[#64748B] dark:text-surface-400 mt-0.5 truncate">
                  Candidate: {s.candidate?.name} • Interviewer: {s.recruiter?.name || 'Awaiting Match'} • {formatDate(s.createdAt)}
                </p>
              </div>

              {s.roomId && s.status === 'in_progress' && (
                <Link
                  to={`/live-interview?room=${s.roomId}`}
                  className="px-2.5 py-1 rounded-lg font-semibold bg-[#2563EB] text-white text-[11px] hover:bg-[#1D4ED8] shrink-0"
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

