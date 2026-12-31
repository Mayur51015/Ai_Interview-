import { useState, useEffect, useRef, useCallback } from 'react';
import { integrityAPI } from '../api';
import toast from 'react-hot-toast';

/**
 * Privacy-aware Verified Assessment proctoring hook.
 * Only activates when assessmentMode === 'verified' and attemptId exists.
 * Never activates silently in Practice Mode and always stops all tracks cleanly on teardown.
 */
export function useVerifiedProctoring({
  enabled = false,
  attemptId = null,
  policy = null,
  initialTiming = null,
  initialScreenStream = null,
  initialMediaStream = null,
  onTimeExpired,
}) {
  const [timingState, setTimingState] = useState(null);
  const [remainingSecondsState, setRemainingSecondsState] = useState(null);
  const [screenShareStatusState, setScreenShareStatusState] = useState(null);
  const [fullscreenStatusState, setFullscreenStatusState] = useState(null);
  const [cameraStatusState, setCameraStatusState] = useState(null);
  const [microphoneStatusState, setMicrophoneStatusState] = useState(null);
  const [networkStatus, setNetworkStatus] = useState(
    typeof navigator !== 'undefined' && navigator.onLine === false ? 'disconnected' : 'online'
  );
  const [isPausedState, setIsPausedState] = useState(null);
  const [pauseReasonState, setPauseReasonState] = useState(null);
  const [activeWarning, setActiveWarning] = useState(null);
  const [warningCount, setWarningCount] = useState(0);

  const screenStreamRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const queuedEventsRef = useRef([]);
  const expiredTriggeredRef = useRef(false);

  const timing = timingState || initialTiming || null;
  const remainingSeconds =
    remainingSecondsState !== null ? remainingSecondsState : (timing?.remainingSeconds ?? null);
  const isPaused = isPausedState !== null ? isPausedState : Boolean(timing?.isPaused);
  const pauseReason = pauseReasonState !== null ? pauseReasonState : (timing?.pauseReason || '');

  const screenShareStatus =
    screenShareStatusState ||
    (policy?.requireScreenShare ? (initialScreenStream ? 'active' : 'pending') : 'not_required');
  const fullscreenStatus =
    fullscreenStatusState ||
    (policy?.requireFullscreen
      ? (typeof document !== 'undefined' && document.fullscreenElement ? 'active' : 'pending')
      : 'not_required');
  const cameraStatus =
    cameraStatusState ||
    (policy?.monitorCameraPermission
      ? (initialMediaStream?.getVideoTracks()?.length ? 'active' : 'pending')
      : 'not_required');
  const microphoneStatus =
    microphoneStatusState ||
    (policy?.monitorMicrophonePermission
      ? (initialMediaStream?.getAudioTracks()?.length ? 'active' : 'pending')
      : 'not_required');

  const stopAllCaptureTracks = useCallback(() => {
    const activeScreen = screenStreamRef.current || initialScreenStream;
    if (activeScreen) {
      activeScreen.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      screenStreamRef.current = null;
    }
    const activeMedia = mediaStreamRef.current || initialMediaStream;
    if (activeMedia) {
      activeMedia.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      mediaStreamRef.current = null;
    }
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  }, [initialScreenStream, initialMediaStream]);

  const syncTimingFromResult = useCallback((resData) => {
    if (!resData) return;
    if (resData.timing) {
      setTimingState(resData.timing);
      setRemainingSecondsState(resData.timing.remainingSeconds ?? 0);
      setIsPausedState(Boolean(resData.timing.isPaused));
      setPauseReasonState(resData.timing.pauseReason || '');
    }
    if (resData.attempt?.counters?.warningCount !== undefined) {
      setWarningCount(resData.attempt.counters.warningCount);
    }
    if (resData.attempt?.monitoringState) {
      const ms = resData.attempt.monitoringState;
      if (ms.screenShareStatus) setScreenShareStatusState(ms.screenShareStatus);
      if (ms.fullscreenStatus) setFullscreenStatusState(ms.fullscreenStatus);
      if (ms.networkStatus) setNetworkStatus(ms.networkStatus);
    }
    if (resData.warning) {
      if (resData.warning.requiresAcknowledgement) {
        setActiveWarning({
          ...resData.warning,
          eventId: resData.event?.eventId || null,
        });
      } else {
        toast(resData.warning.message, { icon: '⚠️', duration: 4500 });
      }
    }
  }, []);

  const dispatchEvent = useCallback(
    async (eventType, metadata = {}) => {
      if (!enabled || !attemptId) return null;
      const idempotencyKey = `${eventType}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const payload = {
        eventType,
        idempotencyKey,
        clientTimestamp: new Date().toISOString(),
        metadata,
      };

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        queuedEventsRef.current.push(payload);
        try {
          localStorage.setItem(
            `mavi_integrity_queue_${attemptId}`,
            JSON.stringify(queuedEventsRef.current)
          );
        } catch {
          // ignore storage quota errors
        }
        return null;
      }

      try {
        const res = await integrityAPI.recordEvent(attemptId, payload);
        const data = res?.data?.data;
        syncTimingFromResult(data);
        return data;
      } catch {
        queuedEventsRef.current.push(payload);
        return null;
      }
    },
    [enabled, attemptId, syncTimingFromResult]
  );

  // Authoritative server deadline countdown tick
  useEffect(() => {
    if (!enabled || !timing?.serverDeadlineAt) return undefined;
    if (isPaused) return undefined;

    const interval = setInterval(() => {
      const deadlineMs = new Date(timing.serverDeadlineAt).getTime();
      const rem = Math.max(0, Math.round((deadlineMs - Date.now()) / 1000));
      setRemainingSecondsState(rem);
      if (rem === 0 && !expiredTriggeredRef.current) {
        expiredTriggeredRef.current = true;
        onTimeExpired?.();
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [enabled, timing?.serverDeadlineAt, isPaused, onTimeExpired]);

  // Periodic server clock sync every 25s
  useEffect(() => {
    if (!enabled || !attemptId) return undefined;
    const syncTimer = setInterval(async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      try {
        const res = await integrityAPI.getAttemptState(attemptId);
        syncTimingFromResult(res?.data?.data);
      } catch {
        // non-fatal background sync
      }
    }, 25000);
    return () => clearInterval(syncTimer);
  }, [enabled, attemptId, syncTimingFromResult]);

  // Page Visibility API monitor
  useEffect(() => {
    if (!enabled || !attemptId || policy?.monitorTabVisibility === false) return undefined;
    const onVisChange = () => {
      if (document.visibilityState === 'hidden') {
        dispatchEvent('TAB_HIDDEN', { visibilityState: 'hidden' });
      } else if (document.visibilityState === 'visible') {
        dispatchEvent('TAB_VISIBLE', { visibilityState: 'visible' });
      }
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => document.removeEventListener('visibilitychange', onVisChange);
  }, [enabled, attemptId, policy?.monitorTabVisibility, dispatchEvent]);

  // Fullscreen API monitor
  useEffect(() => {
    if (!enabled || !attemptId || !policy?.requireFullscreen) return undefined;
    const onFsChange = () => {
      if (document.fullscreenElement) {
        setFullscreenStatusState('active');
        dispatchEvent('FULLSCREEN_ENTER', { source: 'fullscreenchange' });
      } else {
        setFullscreenStatusState('exited');
        dispatchEvent('FULLSCREEN_EXIT', { source: 'fullscreenchange', reason: 'Exited fullscreen mode' });
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [enabled, attemptId, policy?.requireFullscreen, dispatchEvent]);

  // Network connectivity monitor & offline queue flush
  useEffect(() => {
    if (!enabled || !attemptId || policy?.monitorNetwork === false) return undefined;

    try {
      const saved = localStorage.getItem(`mavi_integrity_queue_${attemptId}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) queuedEventsRef.current = parsed;
      }
    } catch {
      // ignore
    }

    const onOffline = () => {
      setNetworkStatus('disconnected');
      setIsPausedState(true);
      setPauseReasonState('Network connectivity interrupted');
      dispatchEvent('NETWORK_DISCONNECTED', { reason: 'Browser offline event' });
    };

    const onOnline = async () => {
      setNetworkStatus('online');
      const queued = [...queuedEventsRef.current];
      queuedEventsRef.current = [];
      try {
        localStorage.removeItem(`mavi_integrity_queue_${attemptId}`);
      } catch {
        // ignore
      }
      for (const item of queued) {
        await integrityAPI.recordEvent(attemptId, item).catch(() => {});
      }
      await dispatchEvent('NETWORK_RECONNECTED', { reason: 'Browser online restored' });
      toast.success('Connection restored — saved drafts & integrity events synced.');
    };

    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [enabled, attemptId, policy?.monitorNetwork, dispatchEvent]);

  // Attach track.onended listeners on screen & camera/mic streams
  useEffect(() => {
    if (!enabled || !attemptId) return undefined;
    const stream = screenStreamRef.current || initialScreenStream;
    if (stream) {
      stream.getVideoTracks().forEach((track) => {
        track.onended = () => {
          setScreenShareStatusState('stopped');
          if (policy?.pauseOnMandatoryScreenShareStop !== false) {
            setIsPausedState(true);
            setPauseReasonState('Mandatory screen sharing stopped');
          }
          dispatchEvent('SCREEN_SHARE_STOPPED', { reason: 'MediaStreamTrack ended' });
        };
      });
    }

    const media = mediaStreamRef.current || initialMediaStream;
    if (media) {
      media.getVideoTracks().forEach((track) => {
        track.onended = () => {
          setCameraStatusState('lost');
          dispatchEvent('CAMERA_PERMISSION_LOST', { reason: 'Camera track ended' });
        };
      });
      media.getAudioTracks().forEach((track) => {
        track.onended = () => {
          setMicrophoneStatusState('lost');
          dispatchEvent('MICROPHONE_PERMISSION_LOST', { reason: 'Microphone track ended' });
        };
      });
    }
    return undefined;
  }, [
    enabled,
    attemptId,
    initialScreenStream,
    initialMediaStream,
    policy?.pauseOnMandatoryScreenShareStop,
    dispatchEvent,
    screenShareStatus,
  ]);

  const resumeScreenShare = useCallback(async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      toast.error('Screen sharing API is unavailable in this browser.');
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: Boolean(policy?.requireSystemAudio),
      });
      screenStreamRef.current = stream;
      setScreenShareStatusState('active');
      await dispatchEvent('SCREEN_SHARE_STARTED', { reason: 'Candidate resumed screen sharing' });
      toast.success('Screen sharing resumed.');
      return true;
    } catch (err) {
      toast.error(
        err.name === 'NotAllowedError'
          ? 'Screen share permission was cancelled. Grant permission to resume.'
          : 'Could not resume screen sharing.'
      );
      return false;
    }
  }, [policy, dispatchEvent]);

  const reenterFullscreen = useCallback(async () => {
    try {
      if (document.documentElement?.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        setFullscreenStatusState('active');
        return true;
      }
    } catch {
      toast.error('Browser blocked automatic fullscreen. Press F11 or grant permission.');
    }
    return false;
  }, []);

  const acknowledgeActiveWarning = useCallback(async () => {
    if (!attemptId || !activeWarning) return;
    try {
      await integrityAPI.acknowledgeWarning(attemptId, activeWarning.eventId);
    } catch {
      // allow dismissing locally if transient
    }
    setActiveWarning(null);
  }, [attemptId, activeWarning]);

  return {
    timing,
    remainingSeconds,
    screenShareStatus,
    fullscreenStatus,
    cameraStatus,
    microphoneStatus,
    networkStatus,
    isPaused,
    pauseReason,
    warningCount,
    activeWarning,
    resumeScreenShare,
    reenterFullscreen,
    acknowledgeActiveWarning,
    stopAllCaptureTracks,
    syncTimingFromResult,
  };
}

export default useVerifiedProctoring;
