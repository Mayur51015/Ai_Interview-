const mongoose = require('mongoose');

/**
 * InterviewSessionLock Schema — Distributed In-Flight Interview Generation Lock.
 *
 * Guarantees that only ONE active interview generation request can be in-flight
 * for a candidate at any given time, across multiple independent backend processes.
 *
 * Features:
 * - Atomic uniqueness on userId across all processes.
 * - Auto-expiration TTL index (120s) prevents permanent deadlock if a server crashes.
 */
const interviewSessionLockSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    processId: {
      type: String,
      default: () => `${process.pid}_${Date.now()}`,
    },
    lockedAt: {
      type: Date,
      default: Date.now,
      expires: 120, // TTL index: auto-deletes lock if process abruptly terminates
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('InterviewSessionLock', interviewSessionLockSchema);
