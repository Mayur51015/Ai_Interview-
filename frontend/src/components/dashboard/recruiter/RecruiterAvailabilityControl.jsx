import { useState } from 'react';
import { toast } from 'react-hot-toast';
import { Radio, Loader2, CheckCircle2, Clock, CircleOff } from 'lucide-react';
import { recruiterAPI } from '../../../api';

/**
 * RecruiterAvailabilityControl Component
 * Allows authorized, verified recruiters to toggle between ONLINE, BUSY, and OFFLINE.
 * Enforces server-side verification restrictions.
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
    <div className="glass-card p-5 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
            Interviewer Status
          </span>
          {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--text-primary)]" />}
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
            currentStatus === 'ONLINE'
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
              : currentStatus === 'BUSY'
              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
              : 'bg-[var(--glass-surface)] text-[var(--text-muted)] border border-[var(--glass-border)]'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              currentStatus === 'ONLINE'
                ? 'bg-emerald-500 animate-pulse'
                : currentStatus === 'BUSY'
                ? 'bg-amber-500'
                : 'bg-slate-400'
            }`}
          />
          {currentStatus}
        </span>
      </div>

      {/* 3-State Radio Options */}
      <div className="grid grid-cols-3 gap-2 text-xs">
        {/* 1. ONLINE */}
        <button
          type="button"
          disabled={loading || !isVerified}
          onClick={() => handleUpdate('ONLINE')}
          className={`py-2 px-2.5 rounded-xl font-semibold border transition-all text-center flex flex-col items-center gap-1 ${
            currentStatus === 'ONLINE'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 shadow-2xs ring-1 ring-emerald-500/40'
              : !isVerified
              ? 'bg-[var(--glass-surface)] text-[var(--text-muted)] border-[var(--glass-border)] cursor-not-allowed opacity-60'
              : 'glass-surface border-[var(--glass-border)] text-[var(--text-primary)] hover:border-emerald-500/40'
          }`}
          title={!isVerified ? 'Verification required to accept live matches' : 'Available for live candidate matching'}
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Online</span>
        </button>

        {/* 2. BUSY */}
        <button
          type="button"
          disabled={loading}
          onClick={() => handleUpdate('BUSY')}
          className={`py-2 px-2.5 rounded-xl font-semibold border transition-all text-center flex flex-col items-center gap-1 ${
            currentStatus === 'BUSY'
              ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300 shadow-2xs ring-1 ring-amber-500/40'
              : 'glass-surface border-[var(--glass-border)] text-[var(--text-primary)] hover:border-amber-500/40'
          }`}
          title="In an interview or reviewing evaluations"
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Busy</span>
        </button>

        {/* 3. OFFLINE */}
        <button
          type="button"
          disabled={loading}
          onClick={() => handleUpdate('OFFLINE')}
          className={`py-2 px-2.5 rounded-xl font-semibold border transition-all text-center flex flex-col items-center gap-1 ${
            currentStatus === 'OFFLINE'
              ? 'glass-surface-strong border-[var(--glass-border-strong)] text-[var(--text-primary)] shadow-2xs ring-1 ring-[var(--glass-border-strong)]'
              : 'glass-surface border-[var(--glass-border)] text-[var(--text-primary)] hover:border-[var(--glass-border-strong)]'
          }`}
          title="Not accepting new interview sessions"
        >
          <CircleOff className="w-3.5 h-3.5" />
          <span>Offline</span>
        </button>
      </div>

      <p className="text-[11px] text-[var(--text-muted)]">
        {currentStatus === 'ONLINE'
          ? 'You are active in the live connect pool and can receive candidate mock requests.'
          : currentStatus === 'BUSY'
          ? 'You are marked busy. Matching algorithm will queue new offers.'
          : 'You are offline. Toggle to Online when ready to evaluate candidates.'}
      </p>
    </div>
  );
}

