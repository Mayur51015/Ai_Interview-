import { useState, useEffect, useRef } from 'react';
import Card, { CardHeader, CardTitle, CardDescription, CardContent } from '../ui/Card';
import Button from '../ui/Button';
import Badge from '../ui/Badge';
import toast from 'react-hot-toast';
import {
  ShieldCheck,
  Monitor,
  Maximize2,
  Camera,
  Mic,
  Wifi,
  CheckCircle2,
  AlertTriangle,
  ArrowLeft,
  Play,
  Lock,
} from 'lucide-react';

/**
 * Dedicated Pre-Assessment Instructions, Transparent Monitoring Notice & Preflight Screen.
 * Never activates camera, microphone, or screen sharing silently.
 */
export default function PreAssessmentInstructions({
  assessmentTitle = 'Verified AI Assessment',
  durationMinutes = 30,
  totalQuestions = 5,
  attemptNumber = 1,
  policy = {},
  isSubmitting = false,
  onConfirmStart,
  onSwitchToPractice,
  onCancel,
}) {
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [recordingConsentAccepted, setRecordingConsentAccepted] = useState(false);

  const screenSupported =
    typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getDisplayMedia);
  const fullscreenSupported =
    typeof document !== 'undefined' && Boolean(document.documentElement?.requestFullscreen);
  const mediaDevicesSupported =
    typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

  const [screenState, setScreenState] = useState(
    policy.requireScreenShare ? (screenSupported ? 'pending' : 'unsupported') : 'not_required'
  );
  const [mediaState, setMediaState] = useState(
    policy.monitorCameraPermission || policy.monitorMicrophonePermission
      ? (mediaDevicesSupported ? 'pending' : 'unsupported')
      : 'not_required'
  );
  const [preflightError, setPreflightError] = useState('');

  const screenStreamRef = useRef(null);
  const mediaStreamRef = useRef(null);

  const stopPreviewStreams = () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      screenStreamRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => {
        t.onended = null;
        t.stop();
      });
      mediaStreamRef.current = null;
    }
  };

  // Stop streams only if user navigates away before confirming start
  useEffect(() => {
    return () => {
      // Confirmed start passes ownership of refs to parent; handleBack explicitly cleans up
    };
  }, []);

  const handleRequestScreenShare = async () => {
    setPreflightError('');
    if (!screenSupported) {
      setScreenState('unsupported');
      setPreflightError('Your current browser does not support Screen Capture (getDisplayMedia).');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: Boolean(policy.requireSystemAudio),
      });
      screenStreamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      if (track) {
        track.onended = () => {
          setScreenState('pending');
          screenStreamRef.current = null;
          toast('Screen sharing preview ended. Re-share before starting.', { icon: 'ℹ️' });
        };
      }
      setScreenState('granted');
      toast.success('Screen sharing permission verified');
    } catch (err) {
      setScreenState('denied');
      setPreflightError(
        err.name === 'NotAllowedError' || err.name === 'AbortError'
          ? 'Screen sharing permission was cancelled or denied. Click "Share Screen Now" to retry, or switch to Practice Mode.'
          : `Unable to start screen sharing (${err.message || 'unknown error'}).`
      );
    }
  };

  const handleRequestMediaPermissions = async () => {
    setPreflightError('');
    if (!mediaDevicesSupported) {
      setMediaState('unsupported');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: Boolean(policy.monitorCameraPermission),
        audio: Boolean(policy.monitorMicrophonePermission),
      });
      mediaStreamRef.current = stream;
      setMediaState('granted');
      toast.success('Device permissions verified');
    } catch (err) {
      setMediaState('denied');
      setPreflightError(
        `Camera/Microphone permission denied or unavailable (${err.message || 'check browser site permissions'}).`
      );
    }
  };

  const screenReady = !policy.requireScreenShare || screenState === 'granted';
  const mediaReady =
    (!policy.monitorCameraPermission && !policy.monitorMicrophonePermission) ||
    mediaState === 'granted';
  const consentsReady =
    consentAccepted && (!policy.recordingEnabled || recordingConsentAccepted);
  const canStart = screenReady && mediaReady && consentsReady && !isSubmitting;

  const handleStartClick = async () => {
    if (!canStart) return;
    setPreflightError('');

    let fsEntered = false;
    if (policy.requireFullscreen && fullscreenSupported && !document.fullscreenElement) {
      try {
        await document.documentElement.requestFullscreen();
        fsEntered = true;
      } catch {
        // Non-fatal: Fullscreen monitor will prompt cleanly inside active session if blocked
      }
    }

    onConfirmStart({
      screenStream: screenStreamRef.current,
      mediaStream: mediaStreamRef.current,
      consentPayload: {
        consentAccepted: true,
        recordingConsentAccepted: Boolean(policy.recordingEnabled && recordingConsentAccepted),
        preflightPassed: Boolean(screenReady && mediaReady),
        capabilitiesSnapshot: {
          screenShareSupported: screenSupported,
          screenShareActive: Boolean(screenStreamRef.current),
          fullscreenSupported,
          fullscreenActive: fsEntered || Boolean(document.fullscreenElement),
          cameraActive: Boolean(mediaStreamRef.current?.getVideoTracks()?.length),
          microphoneActive: Boolean(mediaStreamRef.current?.getAudioTracks()?.length),
          browserLabel:
            typeof navigator !== 'undefined' ? String(navigator.userAgent || '').slice(0, 80) : '',
        },
      },
    });
  };

  const handleBack = () => {
    stopPreviewStreams();
    onCancel?.();
  };

  return (
    <div className="page-container">
      <div className="max-w-3xl mx-auto space-y-5 pb-12">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-[var(--accent-subtle)] border border-[var(--accent-border)] text-[var(--accent-primary)] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <CardTitle>Pre-Assessment Instructions &amp; Integrity Preflight</CardTitle>
                  <CardDescription>
                    {assessmentTitle} · Attempt #{attemptNumber} · {totalQuestions} Questions · {durationMinutes} Minutes
                  </CardDescription>
                </div>
              </div>
              <Badge variant="primary">Verified Mode</Badge>
            </div>
          </CardHeader>

          <CardContent className="space-y-5 text-xs sm:text-sm">
            {/* Rules & What is Monitored */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="p-4 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-color)] space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-primary)]">
                  Enabled Assessment Checks
                </h4>
                <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
                  {policy.requireScreenShare && (
                    <li className="flex items-center gap-2">
                      <Monitor className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                      <span>Live screen sharing status ({policy.requireSystemAudio ? 'with system audio' : 'video only, no system audio'})</span>
                    </li>
                  )}
                  {policy.requireFullscreen && (
                    <li className="flex items-center gap-2">
                      <Maximize2 className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                      <span>Fullscreen mode recommended; exits are logged cleanly with re-entry option</span>
                    </li>
                  )}
                  {policy.monitorTabVisibility !== false && (
                    <li className="flex items-center gap-2">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span>Browser tab visibility transitions &amp; duration</span>
                    </li>
                  )}
                  {(policy.monitorCameraPermission || policy.monitorMicrophonePermission) && (
                    <li className="flex items-center gap-2">
                      <Camera className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                      <span>Camera/Microphone permission &amp; connection status only</span>
                    </li>
                  )}
                  {policy.monitorNetwork !== false && (
                    <li className="flex items-center gap-2">
                      <Wifi className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>Network disconnection pause protection &amp; draft preservation</span>
                    </li>
                  )}
                </ul>
              </div>

              <div className="p-4 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-color)] space-y-2">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-primary)] flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Privacy &amp; Data Protection Commitments
                </h4>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {policy.purposeNotice}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                  {policy.retentionNotice} Retention window: <strong>{policy.dataRetentionDays || 30} days</strong>.
                  No facial-emotion, gaze, appearance, or automated misconduct judgment is performed.
                </p>
              </div>
            </div>

            {/* Direct Preflight Permission Checks */}
            <div className="space-y-3 border-t border-[var(--border-color)] pt-4">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-primary)]">
                Step 1 — Verify Required Permissions (Timer Does Not Start Yet)
              </h4>

              {policy.requireScreenShare && (
                <div className="p-3.5 rounded-lg border border-[var(--border-color)] bg-[var(--surface-card)] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Monitor className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                    <div>
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        Live Screen Sharing Permission Required
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Choose a screen or window via your browser prompt. {policy.recordingEnabled ? 'Session recording enabled with consent.' : 'Live status check only — video is not permanently stored.'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {screenState === 'granted' ? (
                      <Badge variant="success" dot>Sharing Verified</Badge>
                    ) : screenState === 'unsupported' ? (
                      <Badge variant="error">Browser Unsupported</Badge>
                    ) : (
                      <Button size="sm" variant="outline" onClick={handleRequestScreenShare} icon={Monitor}>
                        {screenState === 'denied' ? 'Retry Screen Share' : 'Share Screen Now'}
                      </Button>
                    )}
                  </div>
                </div>
              )}

              {(policy.monitorCameraPermission || policy.monitorMicrophonePermission) && (
                <div className="p-3.5 rounded-lg border border-[var(--border-color)] bg-[var(--surface-card)] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex items-center gap-1 text-[var(--accent-primary)]">
                      {policy.monitorCameraPermission && <Camera className="w-4 h-4" />}
                      {policy.monitorMicrophonePermission && <Mic className="w-4 h-4" />}
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        Device Permission Status Check
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Monitors stream continuity only; disconnection pauses or logs without accusing misconduct.
                      </p>
                    </div>
                  </div>
                  {mediaState === 'granted' ? (
                    <Badge variant="success" dot>Permissions Granted</Badge>
                  ) : (
                    <Button size="sm" variant="outline" onClick={handleRequestMediaPermissions}>
                      {mediaState === 'denied' ? 'Retry Camera / Mic' : 'Grant Camera / Mic'}
                    </Button>
                  )}
                </div>
              )}

              {policy.requireFullscreen && (
                <div className="p-3.5 rounded-lg border border-[var(--border-color)] bg-[var(--surface-subtle)] flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2">
                    <Maximize2 className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
                    <span className="text-[var(--text-secondary)]">
                      Fullscreen activates cleanly when you click Confirm Consent &amp; Start below.
                    </span>
                  </div>
                  <Badge variant={fullscreenSupported ? 'info' : 'warning'}>
                    {fullscreenSupported ? 'Supported' : 'Manual Window Mode'}
                  </Badge>
                </div>
              )}

              {preflightError && (
                <div role="alert" className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-200 space-y-1.5">
                  <p>{preflightError}</p>
                  {onSwitchToPractice && (
                    <button
                      type="button"
                      onClick={() => {
                        stopPreviewStreams();
                        onSwitchToPractice();
                      }}
                      className="text-xs font-semibold underline hover:opacity-80"
                    >
                      Need unrestricted practice instead? Switch to Practice Mode →
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Step 2 — Explicit Consent Checkboxes */}
            <div className="space-y-2.5 border-t border-[var(--border-color)] pt-4">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-primary)]">
                Step 2 — Explicit Candidate Consent
              </h4>

              <label className="flex items-start gap-2.5 p-3 rounded-lg border border-[var(--border-color)] bg-[var(--surface-subtle)] cursor-pointer text-xs text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={consentAccepted}
                  onChange={(e) => setConsentAccepted(e.target.checked)}
                  className="mt-0.5 rounded border-[var(--border-strong)]"
                />
                <span>
                  I understand what signals are monitored during Verified Assessment Mode, acknowledge the data-collection and privacy notices above, and agree to begin the timed assessment.
                </span>
              </label>

              {policy.recordingEnabled && (
                <label className="flex items-start gap-2.5 p-3 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/20 cursor-pointer text-xs text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={recordingConsentAccepted}
                    onChange={(e) => setRecordingConsentAccepted(e.target.checked)}
                    className="mt-0.5 rounded border-[var(--border-strong)]"
                  />
                  <span>
                    I explicitly consent to encrypted assessment session recording stored strictly for {policy.dataRetentionDays || 30} days for integrity verification review.
                  </span>
                </label>
              )}
            </div>

            {/* Footer Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-color)]">
              <Button variant="ghost" onClick={handleBack} disabled={isSubmitting} icon={ArrowLeft}>
                Back to Configuration
              </Button>
              <Button
                variant="primary"
                onClick={handleStartClick}
                loading={isSubmitting}
                disabled={!canStart}
                icon={canStart ? Play : CheckCircle2}
              >
                {isSubmitting ? 'Starting Verified Assessment...' : 'Confirm Consent & Start Verified Assessment'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
