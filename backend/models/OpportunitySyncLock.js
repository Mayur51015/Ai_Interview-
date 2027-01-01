const mongoose = require('mongoose');

const opportunitySyncLockSchema = new mongoose.Schema(
  {
    lockKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    ownerId: {
      type: String,
      required: true,
      trim: true,
    },
    lockedAt: {
      type: Date,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

const OpportunitySyncLock = mongoose.model('OpportunitySyncLock', opportunitySyncLockSchema);

module.exports = OpportunitySyncLock;
