const mongoose = require('mongoose');

/**
 * Report Schema — generated after an interview is completed.
 * Aggregates evaluation data from all responses into a summary report.
 *
 * This is the document users see on their "Interview Report" page.
 */
const reportSchema = new mongoose.Schema(
  {
    interviewId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Interview',
      required: true,
      unique: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    category: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      required: true,
    },
    difficulty: {
      type: String,
      required: true,
    },
    totalQuestions: {
      type: Number,
      required: true,
    },
    // Aggregate scores
    scores: {
      overall: { type: Number, min: 0, max: 10, required: true },
      relevance: { type: Number, min: 0, max: 10 },
      clarity: { type: Number, min: 0, max: 10 },
      completeness: { type: Number, min: 0, max: 10 },
    },
    // Per-question summary for the report view
    questionSummaries: [
      {
        questionNumber: Number,
        questionText: String,
        answerText: { type: String, default: '' },
        score: Number,
        feedback: String,
        strengths: [String],
        improvements: [String],
        rubricType: String,
        criteria: [
          {
            name: String,
            label: String,
            score: Number,
            weight: Number,
            weightedScore: Number,
            feedback: String,
            evidence: [String],
          },
        ],
        supportingEvidence: [String],
        correctConcepts: [String],
        missingConcepts: [String],
        incorrectConcepts: [String],
        suggestedReferenceAnswer: { type: String, default: '' },
        confidence: Number,
        evaluationLimitations: [String],
        requiresHumanReview: Boolean,
        isFollowUp: { type: Boolean, default: false },
        parentQuestionNumber: { type: Number, default: null },
        followUpType: { type: String, default: null },
        followUpReason: { type: String, default: null },
      },
    ],
    // Overall analysis
    strengths: {
      type: [String],
      default: [],
    },
    weaknesses: {
      type: [String],
      default: [],
    },
    recommendations: {
      type: [String],
      default: [],
    },
    assessmentLimitations: {
      type: [String],
      default: [],
    },
    adaptiveSummary: {
      followUpsTriggered: { type: Number, default: 0 },
      strategiesUsed: [String],
      resolvedGaps: [String],
    },
    completionRate: {
      type: Number,
      default: 100,
    },
    overallFeedback: {
      type: String,
      default: '',
    },
    duration: {
      type: Number, // seconds
    },
    completedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// Index for fetching user's reports in chronological order
reportSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('Report', reportSchema);
