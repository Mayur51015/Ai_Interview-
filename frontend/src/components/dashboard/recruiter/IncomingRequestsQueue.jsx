import { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-hot-toast';
import { Clock, Check, X, User, Loader2 } from 'lucide-react';
import { liveConnectAPI } from '../../../api';

/**
 * IncomingRequestsQueue Component
 */
export default function IncomingRequestsQueue({ onOfferHandled }) {
  const [activeOffer, setActiveOffer] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [countdown, setCountdown] = useState(0);

  const fetchActiveOffer = useCallback(async () => {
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
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchActiveOffer();
    }, 0);
    const interval = setInterval(fetchActiveOffer, 10000);
    return () => {
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [fetchActiveOffer]);

  useEffect(() => {
    if (countdown <= 0) return undefined;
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
    <div className="erp-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="erp-section-title">
            Incoming Interview Requests
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Active candidate matching offers dispatched to your queue
          </p>
        </div>
        {activeOffer && (
          <span className="badge-warning font-mono tabular-nums">
            <Clock className="w-3 h-3" />
            {countdown}s remaining
          </span>
        )}
      </div>

      {loading ? (
        <div className="p-6 text-center text-xs text-[var(--text-muted)] flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-primary)]" />
          <span>Checking incoming request queue...</span>
        </div>
      ) : !activeOffer ? (
        <div className="p-7 text-center border border-dashed border-[var(--border-color)] rounded-lg space-y-2 erp-surface-subtle">
          <div className="w-10 h-10 rounded-lg bg-[var(--surface-card)] text-[var(--text-muted)] border border-[var(--border-color)] flex items-center justify-center mx-auto">
            <Clock className="w-5 h-5" />
          </div>
          <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
            No Pending Interview Requests
          </h3>
          <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto">
            When candidates request a live evaluation matching your domain, offers will appear here.
          </p>
        </div>
      ) : (
        <div className="p-4 rounded-lg erp-surface-subtle border border-[var(--accent-border)] space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              {activeOffer.candidateAvatar ? (
                <img
                  src={activeOffer.candidateAvatar}
                  alt={activeOffer.candidateName}
                  className="w-9 h-9 rounded-lg object-cover border border-[var(--border-color)]"
                />
              ) : (
                <div className="w-9 h-9 rounded-lg bg-[var(--accent-primary)] text-white flex items-center justify-center">
                  <User className="w-4 h-4" />
                </div>
              )}
              <div>
                <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                  {activeOffer.candidateName}
                </h4>
                <p className="text-xs text-[var(--text-secondary)]">
                  Target: <strong>{activeOffer.targetRole}</strong> · Difficulty: {activeOffer.difficulty}
                </p>
              </div>
            </div>

            <span className="badge-primary">Live Offer</span>
          </div>

          {Array.isArray(activeOffer.skillsRequired) && activeOffer.skillsRequired.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {activeOffer.skillsRequired.map((skill, idx) => (
                <span
                  key={skill ? `skill-${skill}-${idx}` : `skill-idx-${idx}`}
                  className="badge-neutral text-[11px]"
                >
                  {skill}
                </span>
              ))}
            </div>
          )}

          <div className="flex items-center gap-2 pt-2 border-t border-[var(--border-color)]">
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => handleResponse('accept')}
              className="btn-primary flex-1 py-2 px-3 text-xs"
            >
              {actionLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              <span>Accept &amp; Start Session</span>
            </button>

            <button
              type="button"
              disabled={actionLoading}
              onClick={() => handleResponse('decline')}
              className="btn-secondary py-2 px-3 text-xs"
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
