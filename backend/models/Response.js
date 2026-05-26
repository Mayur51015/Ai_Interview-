const mongoose = require('mongoose');

/**
 * Response Schema — stores individual question-answer pairs with AI evaluation.
 * Each document represents one answered question within an interview.
 *
 * Separated from Interview to enable:
 * - Per-question analytics
 * - Efficient queries for performance tracking
 * - Clean data model without deeply nested arrays
 */
const responseSchema = new mongoose.Schema(
  {
    interviewId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Interview',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    questionId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    questionNumber: {
      type: Number,
      required: true,
    },
    questionText: {
      type: String,
      required: true,
    },
    answerText: {
      type: String,
      required: true,
    },
    inputMethod: {
      type: String,
      enum: ['text', 'voice'],
      default: 'text',
    },
    // AI evaluation results
    evaluation: {
      score: {
        type: Number,
        required: true,
        min: 0,
        max: 10,
      },
      relevance: {
        type: Number,
        min: 0,
        max: 10,
      },
      clarity: {
        type: Number,
        min: 0,
        max: 10,
      },
      completeness: {
        type: Number,
        min: 0,
        max: 10,
      },
      feedback: {
        type: String, // Detailed AI feedback text
        default: '',
      },
      suggestions: {
        type: [String], // Improvement suggestions
        default: [],
      },
      keyTopicsCovered: {
        type: [String], // Topics from expectedTopics that were addressed
        default: [],
      },
      keyTopicsMissed: {
        type: [String], // Topics that were not addressed
        default: [],
      },
    },
    answeredAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index for fetching all responses in an interview
responseSchema.index({ interviewId: 1, questionNumber: 1 });
// Index for user-level analytics
responseSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('Response', responseSchema);
