const mongoose = require('mongoose');

/**
 * InterviewOperationLock Schema — Distributed In-Flight Lock for Answer and Completion Operations.
 *
 * Phase 5.4.2 Hardened Architecture:
 * - Renewable lock leases with heartbeat capability.
 * - Fencing token (monotonically increasing integer) per lock to guard against stale writes.
 * - Preemption of expired lock leases (crash recovery without waiting for background TTL).
 * - Ownership and fence verification on release.
 * - Assert lock held helper for pre-commit guards.
 */
const interviewOperationLockSchema = new mongoose.Schema(
  {
    lockKey: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    interviewId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Interview',
      required: true,
      index: true,
    },
    operation: {
      type: String,
      enum: ['answer', 'complete'],
      required: true,
    },
    questionNumber: {
      type: Number,
      default: null,
    },
    processId: {
      type: String,
      required: true,
      default: () => `${process.pid}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    },
    fenceToken: {
      type: Number,
      required: true,
      default: 1,
    },
    leaseDurationMs: {
      type: Number,
      default: 30000,
    },
    leaseExpiresAt: {
      type: Date,
      required: true,
    },
    lockedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// TTL index: auto-deletes lock document 120 seconds after lease expiration
interviewOperationLockSchema.index({ leaseExpiresAt: 1 }, { expireAfterSeconds: 120, background: true });

/**
 * Atomically attempt to acquire a distributed lock.
 * If the lock does not exist, creates it with fenceToken = 1.
 * If the lock exists but its lease has EXPIRED, preempts/takes it over atomically with an incremented fenceToken.
 *
 * @param {string} lockKey
 * @param {object} options
 * @param {mongoose.Types.ObjectId|string} options.interviewId
 * @param {'answer'|'complete'} options.operation
 * @param {number} [options.questionNumber]
 * @param {number} [options.leaseDurationMs=30000]
 * @returns {Promise<{ acquired: boolean, processId: string|null, fenceToken: number|null, lockDoc: object|null }>}
 */
interviewOperationLockSchema.statics.acquireLock = async function (
  lockKey,
  { interviewId, operation, questionNumber = null, leaseDurationMs = 30000 }
) {
  const processId = `${process.pid}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const now = new Date();
  const leaseExpiresAt = new Date(now.getTime() + leaseDurationMs);

  try {
    const lockDoc = await this.create({
      lockKey,
      interviewId,
      operation,
      questionNumber,
      processId,
      fenceToken: 1,
      leaseDurationMs,
      leaseExpiresAt,
      lockedAt: now,
    });
    return { acquired: true, processId, fenceToken: 1, lockDoc };
  } catch (err) {
    if (err.code !== 11000) {
      throw err;
    }
  }

  // Duplicate key: lock exists. Check if existing lease has expired.
  const existing = await this.findOne({ lockKey });
  if (existing && existing.leaseExpiresAt && existing.leaseExpiresAt < now) {
    const nextFenceToken = (existing.fenceToken || 0) + 1;
    const takenOver = await this.findOneAndUpdate(
      {
        lockKey,
        leaseExpiresAt: existing.leaseExpiresAt, // atomic CAS on expiry timestamp
      },
      {
        $set: {
          interviewId,
          operation,
          questionNumber,
          processId,
          fenceToken: nextFenceToken,
          leaseDurationMs,
          leaseExpiresAt,
          lockedAt: now,
        },
      },
      { new: true }
    );

    if (takenOver) {
      return { acquired: true, processId, fenceToken: nextFenceToken, lockDoc: takenOver };
    }
  }

  return { acquired: false, processId: null, fenceToken: null, lockDoc: null };
};

/**
 * Renew lock lease if still actively held by processId and matching fenceToken.
 *
 * @param {string} lockKey
 * @param {string} processId
 * @param {number} fenceToken
 * @param {number} [leaseDurationMs=30000]
 * @returns {Promise<boolean>}
 */
interviewOperationLockSchema.statics.renewLease = async function (
  lockKey,
  processId,
  fenceToken,
  leaseDurationMs = 30000
) {
  if (!lockKey || !processId || !fenceToken) return false;
  const now = new Date();
  const newExpiresAt = new Date(now.getTime() + leaseDurationMs);
  try {
    const updated = await this.findOneAndUpdate(
      {
        lockKey,
        processId,
        fenceToken,
        leaseExpiresAt: { $gt: now }, // Can only renew if not already expired
      },
      {
        $set: {
          lockedAt: now,
          leaseExpiresAt: newExpiresAt,
        },
      },
      { new: true }
    );
    return Boolean(updated);
  } catch (_) {
    return false;
  }
};

/**
 * Assert that the lock is still validly held by processId and matching fenceToken.
 *
 * @param {string} lockKey
 * @param {string} processId
 * @param {number} fenceToken
 * @returns {Promise<boolean>}
 */
interviewOperationLockSchema.statics.assertLockHeld = async function (lockKey, processId, fenceToken) {
  if (!lockKey || !processId || !fenceToken) return false;
  const now = new Date();
  try {
    const lock = await this.findOne({
      lockKey,
      processId,
      fenceToken,
      leaseExpiresAt: { $gt: now },
    });
    return Boolean(lock);
  } catch (_) {
    return false;
  }
};

/**
 * Safely release a distributed lock verifying process ownership and fence token.
 *
 * @param {string} lockKey
 * @param {string} processId
 * @param {number} [fenceToken]
 * @returns {Promise<boolean>}
 */
interviewOperationLockSchema.statics.releaseLock = async function (lockKey, processId, fenceToken = null) {
  if (!lockKey || !processId) return false;
  try {
    const query = { lockKey, processId };
    if (fenceToken !== null && fenceToken !== undefined) {
      query.fenceToken = fenceToken;
    }
    const result = await this.deleteOne(query);
    return result.deletedCount > 0;
  } catch (_) {
    return false;
  }
};

/**
 * Start periodic lease renewal heartbeat in background.
 *
 * @param {string} lockKey
 * @param {string} processId
 * @param {number} fenceToken
 * @param {number} [intervalMs=5000]
 * @param {number} [leaseDurationMs=30000]
 * @returns {{ stop: () => void, isLockLost: () => boolean }}
 */
interviewOperationLockSchema.statics.startHeartbeat = function (
  lockKey,
  processId,
  fenceToken,
  intervalMs = 5000,
  leaseDurationMs = 30000
) {
  const self = this;
  let isLost = false;
  const timer = setInterval(async () => {
    try {
      const renewed = await self.renewLease(lockKey, processId, fenceToken, leaseDurationMs);
      if (!renewed) {
        isLost = true;
        clearInterval(timer);
      }
    } catch (_) {
      // Temporary network or DB glitch
    }
  }, intervalMs);

  if (timer.unref) timer.unref();

  return {
    stop: () => clearInterval(timer),
    isLockLost: () => isLost,
  };
};

module.exports = mongoose.model('InterviewOperationLock', interviewOperationLockSchema);
