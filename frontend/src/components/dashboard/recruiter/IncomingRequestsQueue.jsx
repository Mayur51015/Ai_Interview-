import { useState, useEffect } from 'react';
import { toast } from 'react-hot-toast';
import { Clock, Check, X, User, Loader2, Sparkles } from 'lucide-react';
import { liveConnectAPI } from '../../../api';

/**
 * IncomingRequestsQueue Component
 * Displays compact incoming candidate interview offers dispatched by the matching engine.
 * Allows recruiter to accept (creates room & schedules) or decline with real-time feedback.
 */
export default function IncomingRequestsQueue({ onOfferHandled }) {
  const [activeOffer, setActiveOffer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [countdown, setCountdown] = useState(0);

  const fetchActiveOffer = async () => {
    try {
      const res = await liveConnectAPI.getActiveOffer();
      if (res.data?.success && res.data?.data) {
        setActiveOffer(res.data.data);
        setCountdown(res.data.data.secondsRemaining || 60);
      } else {
        setActiveOffer(null);
      }
    } catch {
      setActiveOffer(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchActiveOffer();
    const interval = setInterval(fetchActiveOffer, 10000); // Poll every 10s for incoming offers
    return () => clearInterval(interval);
  }, []);

  // Countdown timer
  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          setActiveOffer(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  const handleResponse = async (action) => {
    if (!activeOffer?.assignmentId || actionLoading) return;
    setActionLoading(true);

    try {
      const res = await liveConnectAPI.respondToOffer(activeOffer.assignmentId, {
        accept: action === 'accept',
        action,
      });
      if (res.data?.success) {
        toast.success(action === 'accept' ? 'Interview offer accepted! Room created.' : 'Offer declined.');
        setActiveOffer(null);
        if (onOfferHandled) onOfferHandled();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to respond to offer');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[#172033] dark:text-white tracking-tight">
            Incoming Interview Requests
          </h2>
          <p className="text-xs text-[#64748B] dark:text-surface-400 mt-0.5">
            Active candidate matching offers dispatched to your queue
          </p>
        </div>
        {activeOffer && (
          <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200/50">
            <Clock className="w-3 h-3 animate-spin" />
            {countdown}s remaining
          </span>
        )}
      </div>

      {loading ? (
        <div className="p-6 text-center text-xs text-[#64748B] flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#2563EB]" />
          <span>Checking incoming request queue...</span>
        </div>
      ) : !activeOffer ? (
        <div className="p-8 text-center border border-dashed border-surface-200 dark:border-surface-800 rounded-xl space-y-2">
          <div className="w-10 h-10 rounded-xl bg-surface-100 dark:bg-surface-800 text-[#64748B] flex items-center justify-center mx-auto">
            <Clock className="w-5 h-5" />
          </div>
          <h3 className="text-xs font-bold text-[#172033] dark:text-white">
            No Pending Interview Requests
          </h3>
          <p className="text-xs text-[#64748B] dark:text-surface-400 max-w-sm mx-auto leading-relaxed">
            When candidates request a mock evaluation matching your technical domain, new requests will appear here.
          </p>
        </div>
      ) : (
        <div className="p-4 rounded-xl border border-[#2563EB]/30 bg-blue-50/30 dark:bg-blue-950/20 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              {activeOffer.candidateAvatar ? (
                <img
                  src={activeOffer.candidateAvatar}
                  alt={activeOffer.candidateName}
                  className="w-10 h-10 rounded-xl object-cover border border-blue-200"
                />
              ) : (
                <div className="w-10 h-10 rounded-xl bg-[#1E3A5F] text-white flex items-center justify-center font-bold text-xs">
                  <User className="w-5 h-5" />
                </div>
              )}
              <div>
                <h4 className="text-sm font-bold text-[#172033] dark:text-white">
                  {activeOffer.candidateName}
                </h4>
                <p className="text-xs text-[#64748B] dark:text-surface-400">
                  Target: <strong>{activeOffer.targetRole}</strong> • Difficulty: {activeOffer.difficulty}
                </p>
              </div>
            </div>

            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-[#2563EB] text-white shadow-2xs">
              Live Offer
            </span>
          </div>

          {Array.isArray(activeOffer.skillsRequired) && activeOffer.skillsRequired.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {activeOffer.skillsRequired.map((skill, idx) => (
                <span
                  key={skill ? `skill-${skill}-${idx}` : `skill-idx-${idx}`}
                  className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white dark:bg-surface-800 border border-surface-200 text-[#172033]"
                >
                  {skill}
                </span>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2 pt-2 border-t border-blue-100 dark:border-blue-900/40">
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => handleResponse('accept')}
              className="flex-1 py-2 px-3 rounded-xl font-semibold text-xs bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-xs transition-colors flex items-center justify-center gap-1.5"
            >
              {actionLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              <span>Accept & Book Session</span>
            </button>

            <button
              type="button"
              disabled={actionLoading}
              onClick={() => handleResponse('decline')}
              className="py-2 px-3 rounded-xl font-semibold text-xs border border-surface-300 dark:border-surface-700 text-[#64748B] hover:bg-surface-100 transition-colors flex items-center justify-center gap-1.5"
            >
              <X className="w-3.5 h-3.5" />
              <span>Decline</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

