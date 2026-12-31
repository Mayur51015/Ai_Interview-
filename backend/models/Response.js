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
      type: mongoose.Schema.Types.Mixed,
      required: true,
      validate: {
        validator: function (v) {
          if (!v) return false;
          if (mongoose.Types.ObjectId.isValid(v)) return true;
          if (typeof v === 'string' && v.trim().length > 0 && v.trim().length <= 128) return true;
          return false;
        },
        message: 'questionId must be a valid ObjectId or non-empty string identifier (max 128 chars)',
      },
    },
    questionNumber: {
      type: Number,
      required: true,
    },
    isFollowUp: {
      type: Boolean,
      default: false,
    },
    parentQuestionNumber: {
      type: Number,
      default: null,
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
      rubricType: {
        type: String,
        default: 'technical',
      },
      score: {
        type: Number,
        required: true,
        min: 0,
        max: 10,
      },
      criteria: [
        {
          name: String,
          label: String,
          score: Number,
          weight: Number,
          weightedScore: Number,
          feedback: String,
          evidence: [mongoose.Schema.Types.Mixed],
        },
      ],
      supportingEvidence: {
        type: [mongoose.Schema.Types.Mixed],
        default: [],
      },
      correctConcepts: {
        type: [String],
        default: [],
      },
      missingConcepts: {
        type: [String],
        default: [],
      },
      incorrectConcepts: {
        type: [String],
        default: [],
      },
      strengths: {
        type: [String],
        default: [],
      },
      improvements: {
        type: [String],
        default: [],
      },
      suggestedReferenceAnswer: {
        type: String,
        default: '',
      },
      confidence: {
        type: Number,
        min: 0,
        max: 1,
        default: 0.85,
      },
      confidenceLevel: {
        type: String,
        enum: ['high', 'medium', 'low'],
        default: 'high',
      },
      evaluationLimitations: {
        type: [String],
        default: [],
      },
      requiresHumanReview: {
        type: Boolean,
        default: false,
      },
      reviewReason: {
        type: String,
        default: '',
      },
      overallFeedback: {
        type: String,
        default: '',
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
      evaluationStatus: {
        type: String,
        enum: ['completed', 'insufficient_evidence', 'non_responsive', 'adversarial_detected'],
        default: 'completed',
      },
      overallScore: {
        type: Number,
        min: 0,
        max: 10,
      },
      criterionScores: {
        type: mongoose.Schema.Types.Mixed,
        default: {},
      },
      missingEvidence: {
        type: [String],
        default: [],
      },
      suggestedFollowUp: {
        type: String,
        default: '',
      },
      evaluationVersion: {
        type: String,
        default: 'v5.0-role-aware',
      },
      competency: {
        type: String,
        default: '',
      },
      careerTrack: {
        type: String,
        default: null,
      },
      experienceLevel: {
        type: String,
        default: null,
      },
      verifiedCandidateTier: {
        type: String,
        default: 'UNSPECIFIED',
      },
      demonstratedTier: {
        type: String,
        default: 'UNSPECIFIED',
      },
      evidenceValidationStatus: {
        type: String,
        enum: ['VERIFIED', 'PARTIALLY_VERIFIED', 'UNVERIFIED', 'REJECTED'],
        default: 'VERIFIED',
      },
      interviewType: {
        type: String,
        default: null,
      },
      transparentAssessment: {
        competency: { type: String, default: '' },
        evaluationCriterion: { type: String, default: '' },
        candidateResponseEvidence: { type: [String], default: [] },
        identifiedStrength: { type: String, default: '' },
        improvementArea: { type: String, default: '' },
        suggestedNextQuestion: { type: String, default: '' },
        assessmentReason: { type: String, default: '' },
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

// Compound unique index for ensuring atomic uniqueness per question in an interview
responseSchema.index({ interviewId: 1, questionNumber: 1 }, { unique: true });
// Index for user-level analytics
responseSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('Response', responseSchema);
