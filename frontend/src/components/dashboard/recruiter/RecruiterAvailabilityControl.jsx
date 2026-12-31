import { useState } from 'react';
import { toast } from 'react-hot-toast';
import { Loader2, CheckCircle2, Clock, CircleOff } from 'lucide-react';
import { recruiterAPI } from '../../../api';

/**
 * RecruiterAvailabilityControl Component
 */
export default function RecruiterAvailabilityControl({
  availability = 'OFFLINE',
  isVerified = false,
  onStatusChange,
}) {
  const [loading, setLoading] = useState(false);
  const currentStatus = (availability || 'OFFLINE').toUpperCase();

  const handleUpdate = async (newStatus) => {
    if (newStatus === currentStatus) return;

    if (newStatus === 'ONLINE' && !isVerified) {
      toast.error('Only verified recruiters can go ONLINE. Verification is pending admin review.');
      return;
    }

    setLoading(true);
    try {
      const res = await recruiterAPI.setAvailability(newStatus);
      if (res.data?.success) {
        toast.success(`Availability status set to ${newStatus}`);
        if (onStatusChange) onStatusChange(newStatus);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update availability status');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="erp-card p-5 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
            Interviewer Status
          </span>
          {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent-primary)]" />}
        </div>

        <span
          className={
            currentStatus === 'ONLINE'
              ? 'badge-success'
              : currentStatus === 'BUSY'
              ? 'badge-warning'
              : 'badge-neutral'
          }
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              currentStatus === 'ONLINE'
                ? 'bg-emerald-500 animate-pulse'
                : currentStatus === 'BUSY'
                ? 'bg-amber-500'
                : 'bg-[var(--text-muted)]'
            }`}
          />
          {currentStatus}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 text-xs">
        <button
          type="button"
          disabled={loading || !isVerified}
          onClick={() => handleUpdate('ONLINE')}
          className={`py-2 px-2 rounded-lg font-medium border transition-colors text-center flex flex-col items-center gap-1 ${
            currentStatus === 'ONLINE'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
              : !isVerified
              ? 'bg-[var(--surface-subtle)] text-[var(--text-muted)] border-[var(--border-color)] cursor-not-allowed opacity-60'
              : 'bg-[var(--surface-card)] border-[var(--border-color)] text-[var(--text-primary)] hover:border-emerald-400'
          }`}
          title={!isVerified ? 'Verification required to accept live matches' : 'Available for live matching'}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Online</span>
        </button>

        <button
          type="button"
          disabled={loading}
          onClick={() => handleUpdate('BUSY')}
          className={`py-2 px-2 rounded-lg font-medium border transition-colors text-center flex flex-col items-center gap-1 ${
            currentStatus === 'BUSY'
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300'
              : 'bg-[var(--surface-card)] border-[var(--border-color)] text-[var(--text-primary)] hover:border-amber-400'
          }`}
          title="In an interview or reviewing evaluations"
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Busy</span>
        </button>

        <button
          type="button"
          disabled={loading}
          onClick={() => handleUpdate('OFFLINE')}
          className={`py-2 px-2 rounded-lg font-medium border transition-colors text-center flex flex-col items-center gap-1 ${
            currentStatus === 'OFFLINE'
              ? 'bg-[var(--accent-subtle)] border-[var(--accent-border)] text-[var(--accent-primary)] font-semibold'
              : 'bg-[var(--surface-card)] border-[var(--border-color)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
          }`}
          title="Not accepting new interview sessions"
        >
          <CircleOff className="w-3.5 h-3.5" />
          <span>Offline</span>
        </button>
      </div>

      <p className="text-[11px] text-[var(--text-muted)]">
        {currentStatus === 'ONLINE'
          ? 'Active in the live pool for candidate mock requests.'
          : currentStatus === 'BUSY'
          ? 'Marked busy. New match offers will queue.'
          : 'Offline. Set to Online when ready to evaluate candidates.'}
      </p>
    </div>
  );
}
