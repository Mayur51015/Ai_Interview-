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
    <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 shadow-2xs space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[#172033] dark:text-white">
            Interviewer Status
          </span>
          {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563EB]" />}
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
            currentStatus === 'ONLINE'
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/50'
              : currentStatus === 'BUSY'
              ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200/50'
              : 'bg-surface-100 text-[#64748B] dark:bg-surface-800 dark:text-surface-400 border border-surface-200'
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
              ? 'bg-emerald-50 border-emerald-300 text-emerald-800 dark:bg-emerald-950/50 dark:border-emerald-700 shadow-2xs ring-1 ring-emerald-400'
              : !isVerified
              ? 'bg-surface-50 text-slate-300 border-surface-200 cursor-not-allowed opacity-60'
              : 'bg-white dark:bg-surface-800 border-surface-200 dark:border-surface-700 text-[#172033] hover:border-emerald-300'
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
              ? 'bg-amber-50 border-amber-300 text-amber-800 dark:bg-amber-950/50 dark:border-amber-700 shadow-2xs ring-1 ring-amber-400'
              : 'bg-white dark:bg-surface-800 border-surface-200 dark:border-surface-700 text-[#172033] hover:border-amber-300'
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
              ? 'bg-slate-100 border-slate-300 text-slate-800 dark:bg-surface-800 dark:border-slate-600 shadow-2xs ring-1 ring-slate-400'
              : 'bg-white dark:bg-surface-800 border-surface-200 dark:border-surface-700 text-[#172033] hover:border-slate-300'
          }`}
          title="Not accepting new interview sessions"
        >
          <CircleOff className="w-3.5 h-3.5" />
          <span>Offline</span>
        </button>
      </div>

      <p className="text-[11px] text-[#64748B] dark:text-surface-400">
        {currentStatus === 'ONLINE'
          ? 'You are active in the live connect pool and can receive candidate mock requests.'
          : currentStatus === 'BUSY'
          ? 'You are marked busy. Matching algorithm will queue new offers.'
          : 'You are offline. Toggle to Online when ready to evaluate candidates.'}
      </p>
    </div>
  );
}

