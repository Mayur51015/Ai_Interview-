const mongoose = require('mongoose');

/**
 * RevisionItem — tracks weak responses, low-scoring concepts, and suggested review items.
 */
const revisionItemSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    interviewId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Interview',
      required: true,
      index: true,
    },
    questionNumber: {
      type: Number,
      required: true,
    },
    questionText: {
      type: String,
      required: true,
    },
    issueType: {
      type: String,
      enum: ['weak_answer', 'low_score', 'missing_concept', 'weak_topic', 'confidence_issue'],
      default: 'weak_answer',
    },
    tags: {
      type: [String],
      default: [],
    },
    recommendedAction: {
      type: String,
      default: '',
    },
    nextReviewAt: {
      type: Date,
    },
    isResolved: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

revisionItemSchema.index({ userId: 1, interviewId: 1, isResolved: 1 });

module.exports = mongoose.model('RevisionItem', revisionItemSchema);
