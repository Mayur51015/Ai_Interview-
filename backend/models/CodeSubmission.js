const mongoose = require('mongoose');

/**
 * CodeSubmission — stores execution history for the coding playground.
 */
const codeSubmissionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: false,
      index: true,
    },
    userUuid: {
      type: String,
      required: false,
      index: true,
    },
    problemTitle: {
      type: String,
      required: true,
      trim: true,
    },
    language: {
      type: String,
      required: true,
      trim: true,
    },
    source: {
      type: String,
      required: true,
    },
    testCases: [
      {
        input: String,
        expectedOutput: String,
        hidden: { type: Boolean, default: false },
        passed: { type: Boolean, default: false },
        output: String,
      },
    ],
    execution: {
      success: { type: Boolean, default: false },
      output: String,
      error: String,
      elapsedMs: Number,
      memoryUsage: String,
    },
  },
  {
    timestamps: true,
  }
);

codeSubmissionSchema.index({ userId: 1, createdAt: -1 });
codeSubmissionSchema.index({ userUuid: 1, createdAt: -1 });

module.exports = mongoose.model('CodeSubmission', codeSubmissionSchema);
