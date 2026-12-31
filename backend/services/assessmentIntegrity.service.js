const crypto = require('crypto');
const mongoose = require('mongoose');
const AssessmentPolicy = require('../models/AssessmentPolicy');
const AssessmentAttempt = require('../models/AssessmentAttempt');
const IntegrityEvent = require('../models/IntegrityEvent');
const Interview = require('../models/Interview');
const User = require('../models/User');
const mysqlService = require('./mysql.service');
const notificationService = require('./notification.service');
const { encryptEvidencePayload, decryptEvidencePayload } = require('../utils/evidenceCrypto');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

const INTERRUPTION_WARNING_EVENTS = new Set([
  'TAB_HIDDEN',
  'FULLSCREEN_EXIT',
  'SCREEN_SHARE_STOPPED',
]);

const TECHNICAL_INTERRUPTION_EVENTS = new Set([
  'NETWORK_DISCONNECTED',
  'CAMERA_PERMISSION_LOST',
  'MICROPHONE_PERMISSION_LOST',
]);

class AssessmentIntegrityService {
  /**
   * Returns active Verified Assessment policy, creating the default record lazily if needed.
   */
  async getActivePolicy() {
    let policy = await AssessmentPolicy.findOne({ policyKey: 'default_verified_policy' }).lean();
    if (!policy) {
      const created = await AssessmentPolicy.findOneAndUpdate(
        { policyKey: 'default_verified_policy' },
        { $setOnInsert: { policyKey: 'default_verified_policy' } },
        { upsert: true, new: true }
      ).lean();
      policy = created;
    }
    return policy;
  }

  /**
   * Admin policy update with clean validation bounds.
   */
  async updatePolicy(adminContext, updates = {}) {
    const policy = await AssessmentPolicy.findOneAndUpdate(
      { policyKey: 'default_verified_policy' },
      { $setOnInsert: { policyKey: 'default_verified_policy' } },
      { upsert: true, new: true }
    );

    const booleanFields = [
      'requireScreenShare',
      'requireSystemAudio',
      'requireFullscreen',
      'monitorTabVisibility',
      'monitorCameraPermission',
      'monitorMicrophonePermission',
      'monitorNetwork',
      'pauseOnMandatoryScreenShareStop',
      'recordingEnabled',
    ];
    for (const f of booleanFields) {
      if (typeof updates[f] === 'boolean') policy[f] = updates[f];
    }

    if (typeof updates.name === 'string' && updates.name.trim()) {
      policy.name = updates.name.trim().slice(0, 120);
    }
    if (updates.softWarningThreshold !== undefined) {
      policy.softWarningThreshold = Math.max(1, Math.min(20, Number(updates.softWarningThreshold) || 1));
    }
    if (updates.strongWarningThreshold !== undefined) {
      policy.strongWarningThreshold = Math.max(
        policy.softWarningThreshold,
        Math.min(30, Number(updates.strongWarningThreshold) || 2)
      );
    }
    if (updates.adminReviewFlagThreshold !== undefined) {
      policy.adminReviewFlagThreshold = Math.max(
        policy.strongWarningThreshold,
        Math.min(50, Number(updates.adminReviewFlagThreshold) || 4)
      );
    }
    if (updates.maxAllowedPauseSeconds !== undefined) {
      policy.maxAllowedPauseSeconds = Math.max(60, Math.min(3600, Number(updates.maxAllowedPauseSeconds) || 300));
    }
    if (updates.dataRetentionDays !== undefined) {
      policy.dataRetentionDays = Math.max(1, Math.min(365, Number(updates.dataRetentionDays) || 30));
    }
    if (typeof updates.purposeNotice === 'string' && updates.purposeNotice.trim()) {
      policy.purposeNotice = updates.purposeNotice.trim().slice(0, 1000);
    }
    if (typeof updates.retentionNotice === 'string' && updates.retentionNotice.trim()) {
      policy.retentionNotice = updates.retentionNotice.trim().slice(0, 1000);
    }
    policy.updatedBy = adminContext?.email || adminContext?.id || 'admin';
    await policy.save();

    await this._logAdminAudit(adminContext, 'VERIFIED_ASSESSMENT_POLICY_UPDATED', null, {
      policyId: policy._id.toString(),
      requireScreenShare: policy.requireScreenShare,
      requireFullscreen: policy.requireFullscreen,
      softWarningThreshold: policy.softWarningThreshold,
      strongWarningThreshold: policy.strongWarningThreshold,
      adminReviewFlagThreshold: policy.adminReviewFlagThreshold,
      dataRetentionDays: policy.dataRetentionDays,
    });

    return policy.toObject();
  }

  /**
   * Validates pre-assessment consent & required browser readiness prior to creating a Verified attempt.
   */
  validateVerifiedPreflight(policy, consentPayload = {}) {
    if (!consentPayload || consentPayload.consentAccepted !== true) {
      throw ApiError.badRequest(
        'Explicit candidate consent to Verified Assessment monitoring notices is required before starting.'
      );
    }

    if (policy.recordingEnabled && consentPayload.recordingConsentAccepted !== true) {
      throw ApiError.badRequest(
        'Separate explicit recording & retention consent is required when recording is enabled.'
      );
    }

    if (policy.requireScreenShare && !consentPayload.preflightPassed) {
      throw ApiError.badRequest(
        'Mandatory preflight checks (screen-share permission) must pass before starting Verified Assessment Mode.'
      );
    }
  }

  /**
   * Creates an authoritative Verified AssessmentAttempt linked 1-to-1 with an Interview session.
   */
  async createVerifiedAttempt({
    userId,
    interview,
    consentPayload = {},
    policyOverride = null,
    parentAttempt = null,
  }) {
    const policy = policyOverride || (await this.getActivePolicy());
    this.validateVerifiedPreflight(policy, consentPayload);

    const startedAt = interview.startedAt ? new Date(interview.startedAt) : new Date();
    const durationMinutes = Math.max(5, Math.min(180, Number(interview.targetDurationMinutes || 30)));
    const serverDeadlineAt = new Date(startedAt.getTime() + durationMinutes * 60 * 1000);
    const retentionExpiresAt = new Date(Date.now() + (policy.dataRetentionDays || 30) * 24 * 60 * 60 * 1000);
    const caps = consentPayload.capabilitiesSnapshot || {};

    const attempt = await AssessmentAttempt.create({
      userId,
      interviewId: interview._id,
      attemptNumber: parentAttempt ? (parentAttempt.attemptNumber || 1) + 1 : 1,
      parentAttemptId: parentAttempt ? parentAttempt._id : null,
      reassessmentOfInterviewId: parentAttempt ? parentAttempt.interviewId : null,
      assessmentMode: 'verified',
      policyId: policy._id || null,
      policySnapshot: {
        name: policy.name,
        requireScreenShare: Boolean(policy.requireScreenShare),
        requireSystemAudio: Boolean(policy.requireSystemAudio),
        requireFullscreen: Boolean(policy.requireFullscreen),
        monitorTabVisibility: Boolean(policy.monitorTabVisibility),
        monitorCameraPermission: Boolean(policy.monitorCameraPermission),
        monitorMicrophonePermission: Boolean(policy.monitorMicrophonePermission),
        monitorNetwork: Boolean(policy.monitorNetwork),
        pauseOnMandatoryScreenShareStop: Boolean(policy.pauseOnMandatoryScreenShareStop),
        recordingEnabled: Boolean(policy.recordingEnabled),
        softWarningThreshold: policy.softWarningThreshold || 1,
        strongWarningThreshold: policy.strongWarningThreshold || 2,
        adminReviewFlagThreshold: policy.adminReviewFlagThreshold || 4,
        maxAllowedPauseSeconds: policy.maxAllowedPauseSeconds || 300,
        dataRetentionDays: policy.dataRetentionDays || 30,
      },
      consent: {
        accepted: true,
        acceptedAt: new Date(),
        recordingConsentAccepted: Boolean(consentPayload.recordingConsentAccepted),
        preflightPassed: Boolean(consentPayload.preflightPassed),
        browserSupportedScreenShare: Boolean(caps.screenShareSupported),
        capabilitiesSnapshot: {
          screenShareSupported: Boolean(caps.screenShareSupported),
          fullscreenSupported: Boolean(caps.fullscreenSupported),
          browserLabel: String(caps.browserLabel || '').slice(0, 80),
        },
      },
      timing: {
        startedAt,
        durationMinutes,
        serverDeadlineAt,
        totalPausedSeconds: 0,
      },
      monitoringState: {
        screenShareStatus: policy.requireScreenShare
          ? (caps.screenShareActive ? 'active' : 'pending')
          : 'not_required',
        fullscreenStatus: policy.requireFullscreen
          ? (caps.fullscreenActive ? 'active' : 'pending')
          : 'not_required',
        cameraStatus: policy.monitorCameraPermission
          ? (caps.cameraActive ? 'active' : 'pending')
          : 'not_required',
        microphoneStatus: policy.monitorMicrophonePermission
          ? (caps.microphoneActive ? 'active' : 'pending')
          : 'not_required',
        networkStatus: 'online',
        isPaused: false,
      },
      reviewStatus: 'IN_PROGRESS',
      retention: {
        retentionExpiresAt,
      },
    });

    await Interview.updateOne(
      { _id: interview._id },
      {
        $set: {
          assessmentMode: 'verified',
          integrityAttemptId: attempt._id,
          attemptNumber: attempt.attemptNumber,
          reassessmentOfInterviewId: attempt.reassessmentOfInterviewId,
          serverDeadlineAt,
        },
      }
    );

    return attempt;
  }

  /**
   * Computes authoritative remaining seconds from backend clocks.
   */
  getTimingSnapshot(attempt) {
    if (!attempt || !attempt.timing) return null;
    const nowMs = Date.now();
    const deadlineMs = new Date(attempt.timing.serverDeadlineAt).getTime();
    const refMs =
      attempt.monitoringState?.isPaused && attempt.timing.pausedAt
        ? new Date(attempt.timing.pausedAt).getTime()
        : nowMs;
    const remainingSeconds = Math.max(0, Math.round((deadlineMs - refMs) / 1000));
    const isExpired =
      !attempt.monitoringState?.isPaused &&
      attempt.reviewStatus === 'IN_PROGRESS' &&
      nowMs > deadlineMs;

    return {
      startedAt: attempt.timing.startedAt,
      serverDeadlineAt: attempt.timing.serverDeadlineAt,
      durationMinutes: attempt.timing.durationMinutes,
      totalPausedSeconds: attempt.timing.totalPausedSeconds || 0,
      remainingSeconds,
      isPaused: Boolean(attempt.monitoringState?.isPaused),
      pauseReason: attempt.monitoringState?.pauseReason || '',
      isExpired,
      serverNow: new Date(nowMs),
    };
  }

  /**
   * Retrieves candidate's own attempt state (enforces strict ownership).
   */
  async getCandidateAttemptState(userId, attemptIdOrInterviewId) {
    const attempt = await this._findOwnedAttempt(userId, attemptIdOrInterviewId);
    const events = await IntegrityEvent.find({ attemptId: attempt._id })
      .sort({ eventTimestamp: -1 })
      .limit(25)
      .select('eventId eventType eventTimestamp durationSeconds warningLevel warningMessage requiresAcknowledgement acknowledged metadataSummary')
      .lean();

    return {
      attempt,
      timing: this.getTimingSnapshot(attempt),
      recentEvents: events,
    };
  }

  /**
   * Validates answer submission timing & pause state on Verified interviews.
   */
  async assertSubmissionPermitted(userId, interview) {
    if (!interview || interview.assessmentMode !== 'verified') return null;

    const attempt = await AssessmentAttempt.findOne({ interviewId: interview._id });
    if (!attempt) return null;

    if (attempt.userId.toString() !== userId.toString()) {
      throw ApiError.forbidden('You do not own this assessment attempt.');
    }
    if (attempt.monitoringState?.isPaused) {
      throw ApiError.conflict(
        'Assessment is currently paused due to an active interruption. Resume screen sharing or connectivity to continue.'
      );
    }

    const timing = this.getTimingSnapshot(attempt);
    // Allow 15s network transit grace over authoritative deadline
    const graceMs = 15000;
    const deadlineMs = new Date(attempt.timing.serverDeadlineAt).getTime();
    if (Date.now() > deadlineMs + graceMs) {
      attempt.timing.expiredSubmission = true;
      await attempt.save().catch(() => {});
      const err = ApiError.badRequest(
        'Authoritative assessment time limit has expired. Completing session with submitted answers.'
      );
      err.code = 'ASSESSMENT_TIME_EXPIRED';
      throw err;
    }

    return timing;
  }

  /**
   * Marks attempt submitted cleanly when interview completes.
   */
  async markAttemptSubmitted(userId, interviewId) {
    const attempt = await AssessmentAttempt.findOne({ interviewId, userId });
    if (!attempt) return null;

    const now = new Date();
    if (attempt.reviewStatus === 'IN_PROGRESS') {
      attempt.reviewStatus = attempt.flaggedForAdminReview ? 'UNDER_REVIEW' : 'SUBMITTED';
    }
    attempt.timing.submittedAt = now;
    attempt.monitoringState.isPaused = false;
    attempt.monitoringState.pauseReason = '';
    attempt.monitoringState.screenShareStatus =
      attempt.policySnapshot?.requireScreenShare ? 'stopped' : 'not_required';
    attempt.monitoringState.fullscreenStatus =
      attempt.policySnapshot?.requireFullscreen ? 'exited' : 'not_required';
    attempt.counters.totalEventsCount = (attempt.counters.totalEventsCount || 0) + 1;
    await attempt.save();

    await IntegrityEvent.create({
      eventId: crypto.randomUUID(),
      idempotencyKey: `submitted_${attempt._id}`,
      candidateId: userId,
      assessmentId: interviewId,
      attemptId: attempt._id,
      eventType: 'ASSESSMENT_SUBMITTED',
      eventTimestamp: now,
      verificationStatus: 'SERVER_VALIDATED',
      metadataSummary: {
        submittedAfterFlags: Boolean(attempt.flaggedForAdminReview),
        warningCount: attempt.counters.warningCount || 0,
      },
    }).catch(() => {});

    return attempt;
  }

  /**
   * Centralized Integrity Event Engine:
   * - Enforces ownership & valid attempt state
   * - Deduplicates replay / duplicate rapid transitions cleanly
   * - Pairs start/end interruptions server-side to compute true durations
   * - Applies progressive warning thresholds without ever auto-failing the candidate
   * - Encrypts detailed client context payloads via AES-256-GCM
   */
  async recordEvent(userId, attemptIdOrInterviewId, payload = {}) {
    const attempt = await this._findOwnedAttempt(userId, attemptIdOrInterviewId);
    const {
      eventType,
      idempotencyKey = null,
      clientTimestamp = null,
      metadata = {},
    } = payload;

    if (!IntegrityEvent.INTEGRITY_EVENT_TYPES.includes(eventType)) {
      throw ApiError.badRequest(`Unsupported integrity event type: ${eventType}`);
    }

    const now = new Date();
    const policy = attempt.policySnapshot || {};

    // 1. Idempotency check
    if (idempotencyKey) {
      const existingByKey = await IntegrityEvent.findOne({
        attemptId: attempt._id,
        idempotencyKey: String(idempotencyKey).slice(0, 128),
      }).lean();
      if (existingByKey) {
        return {
          deduplicated: true,
          event: existingByKey,
          attempt,
          timing: this.getTimingSnapshot(attempt),
        };
      }
    }

    // 2. Duplicate / impossible state transition guard within short window or same active state
    const lastSameType = await IntegrityEvent.findOne({
      attemptId: attempt._id,
      eventType,
    })
      .sort({ eventTimestamp: -1 })
      .lean();

    if (lastSameType && now.getTime() - new Date(lastSameType.eventTimestamp).getTime() < 2000) {
      return {
        deduplicated: true,
        event: lastSameType,
        attempt,
        timing: this.getTimingSnapshot(attempt),
      };
    }

    if (eventType === 'TAB_HIDDEN' && attempt.monitoringState?.activeInterruptionType === 'TAB_HIDDEN') {
      return { deduplicated: true, event: lastSameType, attempt, timing: this.getTimingSnapshot(attempt) };
    }
    if (eventType === 'FULLSCREEN_EXIT' && attempt.monitoringState?.fullscreenStatus === 'exited') {
      return { deduplicated: true, event: lastSameType, attempt, timing: this.getTimingSnapshot(attempt) };
    }

    // 3. Sanitize metadata summary & encrypt raw client details
    const cleanReason = typeof metadata?.reason === 'string' ? metadata.reason.slice(0, 200) : '';
    const safeSummary = {
      reason: cleanReason,
      visibilityState: typeof metadata?.visibilityState === 'string' ? metadata.visibilityState.slice(0, 32) : undefined,
      source: typeof metadata?.source === 'string' ? metadata.source.slice(0, 48) : undefined,
    };
    const encryptedMetadata = encryptEvidencePayload({
      clientTimestamp,
      ...metadata,
    });

    // 4. Pair event durations & update attempt monitoring state authoritatively
    let durationSeconds = null;
    let verificationStatus = 'CLIENT_SIGNAL_UNVERIFIED';
    let triggerInterruptionWarning = false;

    switch (eventType) {
      case 'TAB_HIDDEN':
        if (policy.monitorTabVisibility !== false) {
          attempt.counters.tabHiddenCount = (attempt.counters.tabHiddenCount || 0) + 1;
          attempt.monitoringState.activeInterruptionStartedAt = now;
          attempt.monitoringState.activeInterruptionType = 'TAB_HIDDEN';
          triggerInterruptionWarning = true;
        }
        break;

      case 'TAB_VISIBLE': {
        attempt.counters.tabVisibleCount = (attempt.counters.tabVisibleCount || 0) + 1;
        if (
          attempt.monitoringState.activeInterruptionType === 'TAB_HIDDEN' &&
          attempt.monitoringState.activeInterruptionStartedAt
        ) {
          durationSeconds = Math.max(
            0,
            Math.round((now.getTime() - new Date(attempt.monitoringState.activeInterruptionStartedAt).getTime()) / 1000)
          );
          attempt.counters.totalTabAwaySeconds = (attempt.counters.totalTabAwaySeconds || 0) + durationSeconds;
          verificationStatus = 'SERVER_PAIR_COMPUTED';
        }
        attempt.monitoringState.activeInterruptionStartedAt = null;
        attempt.monitoringState.activeInterruptionType = '';
        break;
      }

      case 'FULLSCREEN_EXIT':
        if (policy.requireFullscreen !== false) {
          attempt.counters.fullscreenExitCount = (attempt.counters.fullscreenExitCount || 0) + 1;
          attempt.monitoringState.fullscreenStatus = 'exited';
          triggerInterruptionWarning = true;
        }
        break;

      case 'FULLSCREEN_ENTER':
        attempt.monitoringState.fullscreenStatus = 'active';
        if (lastSameType || attempt.counters.fullscreenExitCount > 0) {
          const lastExit = await IntegrityEvent.findOne({
            attemptId: attempt._id,
            eventType: 'FULLSCREEN_EXIT',
          })
            .sort({ eventTimestamp: -1 })
            .lean();
          if (lastExit) {
            durationSeconds = Math.max(
              0,
              Math.round((now.getTime() - new Date(lastExit.eventTimestamp).getTime()) / 1000)
            );
            verificationStatus = 'SERVER_PAIR_COMPUTED';
          }
        }
        break;

      case 'SCREEN_SHARE_STARTED': {
        attempt.monitoringState.screenShareStatus = 'active';
        const lastStop = await IntegrityEvent.findOne({
          attemptId: attempt._id,
          eventType: 'SCREEN_SHARE_STOPPED',
        })
          .sort({ eventTimestamp: -1 })
          .lean();
        if (lastStop) {
          durationSeconds = Math.max(
            0,
            Math.round((now.getTime() - new Date(lastStop.eventTimestamp).getTime()) / 1000)
          );
          verificationStatus = 'SERVER_PAIR_COMPUTED';
        }
        if (
          attempt.monitoringState.isPaused &&
          String(attempt.monitoringState.pauseReason || '').toLowerCase().includes('screen shar')
        ) {
          this._applyResumeState(attempt, now);
          if (!lastStop) verificationStatus = 'SERVER_VALIDATED';
        }
        break;
      }

      case 'SCREEN_SHARE_STOPPED':
        attempt.counters.screenShareStopCount = (attempt.counters.screenShareStopCount || 0) + 1;
        attempt.monitoringState.screenShareStatus = 'stopped';
        if (policy.requireScreenShare) {
          triggerInterruptionWarning = true;
          if (policy.pauseOnMandatoryScreenShareStop !== false && attempt.reviewStatus === 'IN_PROGRESS') {
            this._applyPauseState(attempt, now, 'Mandatory screen sharing stopped');
            verificationStatus = 'SERVER_VALIDATED';
          }
        }
        break;

      case 'CAMERA_PERMISSION_LOST':
        attempt.counters.cameraLostCount = (attempt.counters.cameraLostCount || 0) + 1;
        attempt.monitoringState.cameraStatus = 'lost';
        break;

      case 'CAMERA_PERMISSION_RESTORED':
        attempt.monitoringState.cameraStatus = 'active';
        break;

      case 'MICROPHONE_PERMISSION_LOST':
        attempt.counters.microphoneLostCount = (attempt.counters.microphoneLostCount || 0) + 1;
        attempt.monitoringState.microphoneStatus = 'lost';
        break;

      case 'MICROPHONE_PERMISSION_RESTORED':
        attempt.monitoringState.microphoneStatus = 'active';
        break;

      case 'NETWORK_DISCONNECTED':
        attempt.counters.networkDisconnectCount = (attempt.counters.networkDisconnectCount || 0) + 1;
        attempt.monitoringState.networkStatus = 'disconnected';
        if (attempt.reviewStatus === 'IN_PROGRESS' && !attempt.monitoringState.isPaused) {
          this._applyPauseState(attempt, now, 'Network connectivity interrupted');
        }
        break;

      case 'NETWORK_RECONNECTED': {
        attempt.monitoringState.networkStatus = 'online';
        const lastDisc = await IntegrityEvent.findOne({
          attemptId: attempt._id,
          eventType: 'NETWORK_DISCONNECTED',
        })
          .sort({ eventTimestamp: -1 })
          .lean();
        if (lastDisc) {
          durationSeconds = Math.max(
            0,
            Math.round((now.getTime() - new Date(lastDisc.eventTimestamp).getTime()) / 1000)
          );
          verificationStatus = 'SERVER_PAIR_COMPUTED';
        }
        if (
          attempt.monitoringState.isPaused &&
          String(attempt.monitoringState.pauseReason || '').toLowerCase().includes('network')
        ) {
          this._applyResumeState(attempt, now);
        }
        break;
      }

      case 'ASSESSMENT_PAUSED':
        this._applyPauseState(attempt, now, cleanReason || 'Assessment paused');
        verificationStatus = 'SERVER_VALIDATED';
        break;

      case 'ASSESSMENT_RESUMED':
        this._applyResumeState(attempt, now);
        verificationStatus = 'SERVER_VALIDATED';
        break;

      default:
        break;
    }

    // 5. Progressive Warning Rule Engine (never auto-fails or cheats-labels on signals)
    let warningLevel = 'none';
    let warningMessage = '';
    let requiresAcknowledgement = false;

    if (triggerInterruptionWarning && INTERRUPTION_WARNING_EVENTS.has(eventType)) {
      attempt.counters.warningCount = (attempt.counters.warningCount || 0) + 1;
      const wCount = attempt.counters.warningCount;
      const softT = policy.softWarningThreshold || 1;
      const strongT = policy.strongWarningThreshold || 2;
      const flagT = policy.adminReviewFlagThreshold || 4;

      if (wCount >= flagT) {
        warningLevel = 'review_flag';
        requiresAcknowledgement = true;
        attempt.counters.unacknowledgedWarningsCount = (attempt.counters.unacknowledgedWarningsCount || 0) + 1;
        attempt.flaggedForAdminReview = true;
        attempt.flagReason = `Reached review threshold (${wCount} interruptions: tab visibility=${attempt.counters.tabHiddenCount}, fullscreen exits=${attempt.counters.fullscreenExitCount}, screen share stops=${attempt.counters.screenShareStopCount}). Signals require human review, not automated judgment.`;
        warningMessage =
          'Multiple interruptions detected. Your session will continue normally and has been marked for routine administrator verification.';
        await Interview.updateOne(
          { _id: attempt.interviewId },
          {
            $set: {
              requiresHumanReview: true,
              reviewReason: attempt.flagReason,
            },
          }
        ).catch(() => {});
      } else if (wCount >= strongT) {
        warningLevel = 'strong';
        requiresAcknowledgement = true;
        attempt.counters.unacknowledgedWarningsCount = (attempt.counters.unacknowledgedWarningsCount || 0) + 1;
        warningMessage =
          'Repeated interruption detected. Please acknowledge this reminder, restore fullscreen/screen share if needed, and remain inside the assessment window.';
      } else if (wCount >= softT) {
        warningLevel = 'soft';
        warningMessage =
          'Integrity Reminder: Assessment window change or interruption detected and logged. You may continue your assessment normally.';
      }
    } else if (TECHNICAL_INTERRUPTION_EVENTS.has(eventType)) {
      warningMessage = 'Technical interruption logged safely; your progress and answers remain preserved.';
    }

    attempt.counters.totalEventsCount = (attempt.counters.totalEventsCount || 0) + 1;
    await attempt.save();

    let createdEvent;
    try {
      createdEvent = await IntegrityEvent.create({
        eventId: crypto.randomUUID(),
        idempotencyKey: idempotencyKey ? String(idempotencyKey).slice(0, 128) : null,
        candidateId: userId,
        assessmentId: attempt.interviewId,
        attemptId: attempt._id,
        eventType,
        clientTimestamp: clientTimestamp ? new Date(clientTimestamp) : null,
        eventTimestamp: now,
        durationSeconds,
        metadataSummary: safeSummary,
        encryptedMetadata,
        verificationStatus,
        warningLevel,
        warningMessage,
        requiresAcknowledgement,
      });
    } catch (err) {
      if (err.code === 11000 && idempotencyKey) {
        const replay = await IntegrityEvent.findOne({ attemptId: attempt._id, idempotencyKey }).lean();
        return { deduplicated: true, event: replay, attempt, timing: this.getTimingSnapshot(attempt) };
      }
      throw err;
    }

    return {
      deduplicated: false,
      event: createdEvent,
      attempt,
      timing: this.getTimingSnapshot(attempt),
      warning: warningLevel !== 'none' ? {
        level: warningLevel,
        message: warningMessage,
        requiresAcknowledgement,
        warningCount: attempt.counters.warningCount,
      } : null,
    };
  }

  _applyPauseState(attempt, now, reason) {
    if (!attempt.monitoringState.isPaused) {
      attempt.monitoringState.isPaused = true;
      attempt.monitoringState.pauseReason = reason;
      attempt.timing.pausedAt = now;
    }
  }

  _applyResumeState(attempt, now) {
    if (attempt.monitoringState.isPaused && attempt.timing.pausedAt) {
      const pausedSec = Math.max(0, Math.round((now.getTime() - new Date(attempt.timing.pausedAt).getTime()) / 1000));
      const maxTotalPause = attempt.policySnapshot?.maxAllowedPauseSeconds || 300;
      const alreadyPaused = attempt.timing.totalPausedSeconds || 0;
      const creditablePauseSec = Math.max(0, Math.min(pausedSec, Math.max(0, maxTotalPause - alreadyPaused)));

      attempt.timing.totalPausedSeconds = alreadyPaused + pausedSec;
      if (creditablePauseSec > 0) {
        attempt.timing.serverDeadlineAt = new Date(
          new Date(attempt.timing.serverDeadlineAt).getTime() + creditablePauseSec * 1000
        );
      }
      attempt.timing.pausedAt = null;
      attempt.monitoringState.isPaused = false;
      attempt.monitoringState.pauseReason = '';
    } else {
      attempt.monitoringState.isPaused = false;
      attempt.monitoringState.pauseReason = '';
      attempt.timing.pausedAt = null;
    }
  }

  /**
   * Candidate acknowledges a progressive integrity warning.
   */
  async acknowledgeWarning(userId, attemptIdOrInterviewId, eventId = null) {
    const attempt = await this._findOwnedAttempt(userId, attemptIdOrInterviewId);
    const now = new Date();

    const filter = { attemptId: attempt._id, requiresAcknowledgement: true, acknowledged: false };
    if (eventId) filter.eventId = eventId;

    const updateRes = await IntegrityEvent.updateMany(filter, {
      $set: { acknowledged: true, acknowledgedAt: now },
    });

    attempt.counters.unacknowledgedWarningsCount = Math.max(
      0,
      (attempt.counters.unacknowledgedWarningsCount || 0) - (updateRes.modifiedCount || 0)
    );
    await attempt.save();

    await IntegrityEvent.create({
      eventId: crypto.randomUUID(),
      candidateId: userId,
      assessmentId: attempt.interviewId,
      attemptId: attempt._id,
      eventType: 'WARNING_ACKNOWLEDGED',
      eventTimestamp: now,
      verificationStatus: 'SERVER_VALIDATED',
      acknowledged: true,
      acknowledgedAt: now,
      metadataSummary: { acknowledgedCount: updateRes.modifiedCount || 0 },
    });

    return { acknowledgedCount: updateRes.modifiedCount || 0, attempt };
  }

  /**
   * Candidate submits a reassessment request citing a legitimate interruption.
   */
  async requestReassessment(userId, attemptIdOrInterviewId, { reason, candidateExplanation = '' } = {}) {
    const attempt = await this._findOwnedAttempt(userId, attemptIdOrInterviewId);
    if (!reason || String(reason).trim().length < 5) {
      throw ApiError.badRequest('Please provide a clear reason (at least 5 characters) for your reassessment request.');
    }

    if (['REASSESSMENT_APPROVED', 'VERIFIED'].includes(attempt.reviewStatus)) {
      throw ApiError.badRequest(`Attempt is already marked as ${attempt.reviewStatus}.`);
    }

    attempt.reviewStatus = 'REASSESSMENT_REQUESTED';
    attempt.flaggedForAdminReview = true;
    attempt.reassessmentRequest = {
      requestedAt: new Date(),
      reason: String(reason).trim().slice(0, 300),
      candidateExplanation: String(candidateExplanation || '').trim().slice(0, 1500),
    };
    await attempt.save();

    return attempt;
  }

  /**
   * Admin paginated list of verified assessment attempts & telemetry summary.
   */
  async listAdminAttempts({ status = 'ALL', flaggedOnly = false, search = '', page = 1, limit = 20 } = {}) {
    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const filter = {};

    if (status && status !== 'ALL') filter.reviewStatus = status;
    if (flaggedOnly === true || flaggedOnly === 'true') filter.flaggedForAdminReview = true;

    const total = await AssessmentAttempt.countDocuments(filter);
    const attempts = await AssessmentAttempt.find(filter)
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .populate('interviewId', 'category role difficulty status totalQuestions overallScore startedAt completedAt')
      .populate('userId', 'name email supabaseId')
      .lean();

    let enriched = attempts.map((a) => ({
      ...a,
      candidateName: a.userId?.name || a.userId?.email?.split('@')[0] || 'Candidate',
      candidateEmail: a.userId?.email || '',
      assessmentTitle: a.interviewId
        ? `${a.interviewId.role} (${a.interviewId.category})`
        : 'Verified Assessment',
      interviewStatus: a.interviewId?.status || '',
      overallScore: a.interviewId?.overallScore ?? null,
    }));

    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      enriched = enriched.filter(
        (item) =>
          item.candidateName.toLowerCase().includes(q) ||
          item.candidateEmail.toLowerCase().includes(q) ||
          item.assessmentTitle.toLowerCase().includes(q)
      );
    }

    return {
      attempts: enriched,
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }

  /**
   * Admin detail inspection of an attempt + full chronological event timeline (decrypting internal metadata).
   */
  async getAdminAttemptDetail(attemptId) {
    if (!mongoose.Types.ObjectId.isValid(attemptId)) {
      throw ApiError.badRequest('Invalid assessment attempt ID');
    }

    const attempt = await AssessmentAttempt.findById(attemptId)
      .populate('interviewId', 'category role difficulty status totalQuestions overallScore startedAt completedAt competencies targetDurationMinutes')
      .populate('userId', 'name email supabaseId')
      .lean();

    if (!attempt) {
      throw ApiError.notFound('Verified assessment attempt not found');
    }

    const rawEvents = await IntegrityEvent.find({ attemptId: attempt._id })
      .sort({ eventTimestamp: 1 })
      .lean();

    const timeline = rawEvents.map((ev) => ({
      ...ev,
      decryptedDetails: ev.encryptedMetadata ? decryptEvidencePayload(ev.encryptedMetadata) : null,
      encryptedMetadata: undefined,
    }));

    return {
      attempt,
      timeline,
    };
  }

  /**
   * Admin review & reassessment decision (NEVER overwrites original submission/report).
   */
  async submitAdminDecision(adminContext, attemptId, { decision, explanation }) {
    const allowedDecisions = [
      'UNDER_REVIEW',
      'VERIFIED',
      'REASSESSMENT_APPROVED',
      'REASSESSMENT_REQUIRED',
      'INVALIDATED',
    ];
    if (!allowedDecisions.includes(decision)) {
      throw ApiError.badRequest(`Decision must be one of: ${allowedDecisions.join(', ')}`);
    }
    if (!explanation || String(explanation).trim().length < 5) {
      throw ApiError.badRequest('Administrator decision explanation (minimum 5 characters) is required.');
    }

    const attempt = await AssessmentAttempt.findById(attemptId).populate('userId', 'name email supabaseId');
    if (!attempt) {
      throw ApiError.notFound('Assessment attempt not found');
    }

    attempt.reviewStatus = decision;
    attempt.flaggedForAdminReview = decision === 'UNDER_REVIEW' || decision === 'REASSESSMENT_REQUIRED';
    attempt.adminDecision = {
      ...(attempt.adminDecision || {}),
      decidedBy: adminContext?.id || adminContext?._id?.toString() || 'admin',
      decidedByEmail: adminContext?.email || '',
      decidedAt: new Date(),
      decision,
      explanation: String(explanation).trim().slice(0, 2000),
      reassessmentSlotAvailable: decision === 'REASSESSMENT_APPROVED' || decision === 'REASSESSMENT_REQUIRED',
    };
    await attempt.save();

    await this._logAdminAudit(adminContext, `ASSESSMENT_INTEGRITY_${decision}`, attempt.userId?.supabaseId, {
      attemptId: attempt._id.toString(),
      interviewId: attempt.interviewId.toString(),
      decision,
      explanation: attempt.adminDecision.explanation,
    });

    // Notify candidate via NotificationService if Supabase UUID exists
    const candidateUuid = attempt.userId?.supabaseId;
    if (candidateUuid) {
      const friendlyTitles = {
        VERIFIED: 'Verified Assessment Approved',
        UNDER_REVIEW: 'Verified Assessment Under Review',
        REASSESSMENT_APPROVED: 'Reassessment Request Approved',
        REASSESSMENT_REQUIRED: 'New Assessment Attempt Required',
        INVALIDATED: 'Assessment Attempt Invalidated',
      };
      await notificationService
        .createNotification({
          userId: candidateUuid,
          type: 'assessment_integrity_decision',
          title: friendlyTitles[decision] || 'Assessment Review Update',
          message: `Administrator update on Attempt #${attempt.attemptNumber}: ${attempt.adminDecision.explanation}`,
          link: decision === 'REASSESSMENT_APPROVED' || decision === 'REASSESSMENT_REQUIRED'
            ? `/interview?reassessmentFrom=${attempt._id}`
            : `/reports?type=ai&id=${attempt.interviewId}`,
          metadata: {
            attemptId: attempt._id.toString(),
            interviewId: attempt.interviewId.toString(),
            decision,
          },
        })
        .catch((err) => logger.warn(`Non-fatal reassessment notification failure: ${err.message}`));
    }

    return attempt;
  }

  /**
   * Lists candidate's own verified attempts (including approved reassessment slots).
   */
  async listCandidateAttempts(userId) {
    return AssessmentAttempt.find({ userId })
      .sort({ createdAt: -1 })
      .limit(20)
      .populate('interviewId', 'category role difficulty status totalQuestions overallScore startedAt completedAt blueprintId')
      .lean();
  }

  /**
   * Launches a fresh equivalent Interview attempt after Admin approves/requires reassessment.
   * Preserves original attempt, answers, scores, and report 100% untouched.
   */
  async startApprovedReassessment(userId, sourceAttemptId, consentPayload = {}) {
    const parentAttempt = await this._findOwnedAttempt(userId, sourceAttemptId);
    if (!['REASSESSMENT_APPROVED', 'REASSESSMENT_REQUIRED'].includes(parentAttempt.reviewStatus)) {
      throw ApiError.forbidden('This assessment attempt is not authorized for reassessment.');
    }
    if (parentAttempt.adminDecision?.approvedNewInterviewId) {
      throw ApiError.conflict('A reassessment attempt has already been created from this decision.');
    }

    const originalInterview = await Interview.findById(parentAttempt.interviewId).lean();
    if (!originalInterview) {
      throw ApiError.notFound('Original interview template could not be found.');
    }

    const interviewService = require('./interview.service');
    const started = await interviewService.startInterview(userId, {
      category: originalInterview.category,
      role: originalInterview.role,
      difficulty: originalInterview.difficulty,
      totalQuestions: originalInterview.totalQuestions,
      configurationId: originalInterview.configurationId || null,
      interviewType: originalInterview.interviewType || null,
      competencies: originalInterview.competencies || [],
      durationMinutes: originalInterview.targetDurationMinutes || 30,
      careerTrack: originalInterview.careerTrack,
      experienceLevel: originalInterview.experienceLevel,
      blueprintId: originalInterview.blueprintId || null,
      assessmentMode: 'verified',
      integrityConsent: consentPayload,
      parentAttempt,
    });

    // Link forward reference on parent attempt without modifying original interview/report/responses
    parentAttempt.adminDecision.reassessmentSlotAvailable = false;
    parentAttempt.adminDecision.approvedNewInterviewId = started.interview._id;
    parentAttempt.adminDecision.approvedNewAttemptId = started.attempt?._id || null;
    await parentAttempt.save();

    return started;
  }

  /**
   * Securely deletes encrypted metadata for a specific attempt or expired retention window.
   */
  async purgeAttemptEvidence(adminContext, attemptId) {
    const attempt = await AssessmentAttempt.findById(attemptId);
    if (!attempt) {
      throw ApiError.notFound('Assessment attempt not found');
    }

    await IntegrityEvent.updateMany(
      { attemptId: attempt._id },
      { $unset: { encryptedMetadata: 1 }, $set: { 'metadataSummary.purged': true } }
    );
    attempt.retention.evidenceDeletedAt = new Date();
    attempt.retention.deletedBy = adminContext?.email || 'admin';
    await attempt.save();

    await this._logAdminAudit(adminContext, 'INTEGRITY_EVIDENCE_PURGED', null, {
      attemptId: attempt._id.toString(),
    });

    return { purged: true, attemptId: attempt._id };
  }

  async purgeExpiredEvidence(adminContext) {
    const now = new Date();
    const expiredAttempts = await AssessmentAttempt.find({
      'retention.retentionExpiresAt': { $lte: now },
      'retention.evidenceDeletedAt': null,
    }).select('_id');

    const ids = expiredAttempts.map((a) => a._id);
    if (ids.length > 0) {
      await IntegrityEvent.updateMany(
        { attemptId: { $in: ids } },
        { $unset: { encryptedMetadata: 1 }, $set: { 'metadataSummary.purged': true } }
      );
      await AssessmentAttempt.updateMany(
        { _id: { $in: ids } },
        { $set: { 'retention.evidenceDeletedAt': now, 'retention.deletedBy': 'retention_policy_purge' } }
      );
    }

    await this._logAdminAudit(adminContext, 'INTEGRITY_RETENTION_PURGE', null, {
      purgedAttemptsCount: ids.length,
    });

    return { purgedAttemptsCount: ids.length };
  }

  async _findOwnedAttempt(userId, attemptIdOrInterviewId) {
    if (!mongoose.Types.ObjectId.isValid(attemptIdOrInterviewId)) {
      throw ApiError.badRequest('Invalid assessment attempt or interview ID');
    }
    const oid = new mongoose.Types.ObjectId(attemptIdOrInterviewId);
    const attempt = await AssessmentAttempt.findOne({
      $or: [{ _id: oid }, { interviewId: oid }],
    });
    if (!attempt) {
      throw ApiError.notFound('Verified assessment attempt not found');
    }
    if (attempt.userId.toString() !== userId.toString()) {
      throw ApiError.forbidden('You do not have access to this assessment integrity record');
    }
    return attempt;
  }

  async _logAdminAudit(adminContext, action, targetUserId, metadata = {}) {
    try {
      await mysqlService.query(
        `INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details)
         VALUES (?, ?, ?, ?, ?)`,
        [
          adminContext?.id || null,
          action,
          'assessment_attempts',
          metadata?.attemptId || targetUserId || null,
          JSON.stringify({ targetUserId: targetUserId || null, ...metadata }),
        ]
      );
    } catch (err) {
      logger.warn(`[IntegrityAudit] Non-fatal MySQL audit log failure (${action}): ${err.message}`);
    }
  }
}

module.exports = new AssessmentIntegrityService();
