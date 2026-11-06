const mongoose = require('mongoose');

/**
 * HRSession — MongoDB Document Schema for Dynamic AI HR Interview Simulator
 * Stores dynamic STAR questions, adaptive follow-ups, full turn-by-turn STAR evaluations, and comprehensive scorecards.
 */
const hrSessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
      index: true,
    },
    sessionId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    role: {
      type: String,
      required: true,
      trim: true,
    },
    difficulty: {
      type: String,
      default: 'beginner',
      trim: true,
    },
    category: {
      type: String,
      default: 'comprehensive',
      trim: true,
    },
    questions: [
      {
        questionNumber: Number,
        questionText: String,
        category: String,
        expectedTopics: [String],
        starFocus: String,
        idealAnswer: String,
        followUpCount: { type: Number, default: 0 },
      },
    ],
    currentQuestionIndex: {
      type: Number,
      default: 0,
    },
    isAwaitingFollowUp: {
      type: Boolean,
      default: false,
    },
    activeFollowUpQuestion: {
      type: String,
      default: null,
    },
    status: {
      type: String,
      enum: ['pending', 'in_progress', 'completed', 'cancelled'],
      default: 'pending',
    },
    transcript: [
      {
        speaker: {
          type: String,
          enum: ['interviewer', 'candidate', 'system'],
          default: 'system',
        },
        text: String,
        timestamp: { type: Date, default: Date.now },
        metadata: {
          inputMethod: { type: String, enum: ['voice', 'text'], default: 'text' },
          questionNumber: Number,
          isFollowUp: { type: Boolean, default: false },
          evaluation: {
            type: mongoose.Schema.Types.Mixed,
            default: null,
          },
        },
      },
    ],
    summary: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.models.HRSession || mongoose.model('HRSession', hrSessionSchema);
