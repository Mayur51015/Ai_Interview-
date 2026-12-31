import Button from '../ui/Button';
import Badge from '../ui/Badge';
import Modal from '../ui/Modal';
import {
  ShieldCheck,
  Monitor,
  Maximize2,
  Wifi,
  WifiOff,
  Clock,
  AlertTriangle,
  Camera,
  Mic,
} from 'lucide-react';

function formatClock(totalSeconds) {
  if (totalSeconds === null || totalSeconds === undefined) return '--:--';
  const s = Math.max(0, Number(totalSeconds) || 0);
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Compact Zeal ERP status strip + non-punitive pause recovery & progressive warning modal
 * rendered only in Verified Assessment Mode.
 */
export default function VerifiedMonitoringBar({
  attemptNumber = 1,
  remainingSeconds = null,
  screenShareStatus = 'pending',
  fullscreenStatus = 'pending',
  cameraStatus = 'not_required',
  microphoneStatus = 'not_required',
  networkStatus = 'online',
  isPaused = false,
  pauseReason = '',
  warningCount = 0,
  activeWarning = null,
  onResumeScreenShare,
  onReenterFullscreen,
  onAcknowledgeWarning,
}) {
  const isTimeLow = remainingSeconds !== null && remainingSeconds <= 120;

  return (
    <>
      <div className="erp-card p-3 sm:px-4 mb-4 flex flex-wrap items-center justify-between gap-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="primary" dot>
            <ShieldCheck className="w-3.5 h-3.5" />
            Verified Assessment · Attempt #{attemptNumber}
          </Badge>

          {screenShareStatus !== 'not_required' && (
            <Badge variant={screenShareStatus === 'active' ? 'success' : 'warning'} dot>
              <Monitor className="w-3 h-3" />
              Screen: {screenShareStatus === 'active' ? 'Sharing Active' : 'Paused / Stopped'}
            </Badge>
          )}

          {fullscreenStatus !== 'not_required' && (
            <div className="inline-flex items-center gap-1.5">
              <Badge variant={fullscreenStatus === 'active' ? 'success' : 'warning'}>
                <Maximize2 className="w-3 h-3" />
                Fullscreen: {fullscreenStatus === 'active' ? 'On' : 'Exited'}
              </Badge>
              {fullscreenStatus !== 'active' && onReenterFullscreen && (
                <button
                  type="button"
                  onClick={onReenterFullscreen}
                  className="text-[11px] font-semibold text-[var(--accent-primary)] hover:underline"
                >
                  Re-enter
                </button>
              )}
            </div>
          )}

          {cameraStatus !== 'not_required' && (
            <Badge variant={cameraStatus === 'active' ? 'success' : 'warning'}>
              <Camera className="w-3 h-3" />
              Cam: {cameraStatus}
            </Badge>
          )}

          {microphoneStatus !== 'not_required' && (
            <Badge variant={microphoneStatus === 'active' ? 'success' : 'warning'}>
              <Mic className="w-3 h-3" />
              Mic: {microphoneStatus}
            </Badge>
          )}

          <Badge variant={networkStatus === 'online' ? 'neutral' : 'error'} dot>
            {networkStatus === 'online' ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            {networkStatus === 'online' ? 'Connected' : 'Offline — Draft Saved'}
          </Badge>

          {warningCount > 0 && (
            <Badge variant="warning">
              <AlertTriangle className="w-3 h-3" />
              Signals: {warningCount}
            </Badge>
          )}
        </div>

        {/* Authoritative Server Timer */}
        <div
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-mono text-xs font-semibold border ${
            isPaused
              ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
              : isTimeLow
                ? 'bg-red-50 dark:bg-red-950/30 border-red-300 dark:border-red-700 text-red-700 dark:text-red-300'
                : 'bg-[var(--surface-subtle)] border-[var(--border-color)] text-[var(--text-primary)]'
          }`}
          title="Authoritative backend timer"
        >
          <Clock className="w-3.5 h-3.5" />
          <span>{isPaused ? `PAUSED (${formatClock(remainingSeconds)})` : formatClock(remainingSeconds)}</span>
        </div>
      </div>

      {/* Controlled Pause & Recovery Notice */}
      {isPaused && (
        <div
          role="alert"
          className="erp-card p-4 mb-4 border-amber-300 dark:border-amber-700 bg-amber-50/80 dark:bg-amber-950/25 space-y-2.5"
        >
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="space-y-1">
              <h4 className="text-sm font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Assessment Paused — {pauseReason || 'Interruption Recovery Active'}
              </h4>
              <p className="text-xs text-amber-800 dark:text-amber-300">
                Your typed answers and submitted responses remain preserved cleanly. Resume the required connection below to continue.
              </p>
            </div>
            {screenShareStatus !== 'active' && screenShareStatus !== 'not_required' && onResumeScreenShare && (
              <Button size="sm" variant="primary" onClick={onResumeScreenShare} icon={Monitor}>
                Resume Screen Sharing
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Progressive Warning Acknowledgement Modal */}
      <Modal
        isOpen={Boolean(activeWarning)}
        onClose={onAcknowledgeWarning}
        title="Assessment Integrity Reminder"
        description={
          activeWarning?.level === 'review_flag'
            ? 'Routine verification notice — your session remains active.'
            : 'Please review and acknowledge before continuing.'
        }
        maxWidth="md"
        footer={
          <Button variant="primary" onClick={onAcknowledgeWarning}>
            I Understand &amp; Continue
          </Button>
        }
      >
        <div className="space-y-3 text-xs sm:text-sm text-[var(--text-secondary)]">
          <p className="leading-relaxed text-[var(--text-primary)]">{activeWarning?.message}</p>
          <p className="text-xs text-[var(--text-muted)]">
            Integrity events are recorded objectively with timestamps and durations for review context only. Legitimate technical issues can also be explained via reassessment review if needed.
          </p>
          {fullscreenStatus === 'exited' && onReenterFullscreen && (
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                await onReenterFullscreen();
              }}
              icon={Maximize2}
            >
              Re-enter Fullscreen Window
            </Button>
          )}
        </div>
      </Modal>
    </>
  );
}
