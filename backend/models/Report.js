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
    blueprintId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobBlueprint',
      default: null,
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
    overallScore: {
      type: Number,
      min: 0,
      max: 10,
    },
    evaluationStatus: {
      type: String,
      default: 'completed',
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
            evidence: [mongoose.Schema.Types.Mixed],
          },
        ],
        supportingEvidence: [mongoose.Schema.Types.Mixed],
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
        competency: { type: String, default: '' },
        evaluationStatus: { type: String, default: 'completed' },
        criterionScores: { type: mongoose.Schema.Types.Mixed, default: {} },
        missingEvidence: { type: [mongoose.Schema.Types.Mixed], default: [] },
        suggestedFollowUp: { type: String, default: '' },
        verifiedCandidateTier: { type: String, default: 'UNSPECIFIED' },
        demonstratedTier: { type: String, default: 'UNSPECIFIED' },
        evaluationVersion: { type: String, default: 'v5.0-role-aware' },
        transparentAssessment: {
          competency: { type: String, default: '' },
          evaluationCriterion: { type: String, default: '' },
          candidateResponseEvidence: { type: [String], default: [] },
          identifiedStrength: { type: String, default: '' },
          improvementArea: { type: String, default: '' },
          suggestedNextQuestion: { type: String, default: '' },
          assessmentReason: { type: String, default: '' },
        },
        auditResolution: {
          isResolved: { type: Boolean, default: false },
          actionTaken: { type: String, default: null },
          adjustedScore: { type: Number, default: null },
          resolutionNotes: { type: String, default: '' },
        },
      },
    ],
    // Competency breakdown
    competencyScores: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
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
    verifiedCandidateTier: {
      type: String,
      default: 'UNSPECIFIED',
    },
    demonstratedOverallLevel: {
      type: String,
      default: 'UNSPECIFIED',
    },
    experienceLevelAssessment: {
      type: String,
      default: '',
    },
    roleAlignment: {
      type: String,
      default: '',
    },
    communicationAssessment: {
      type: String,
      default: '',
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
    requiresHumanReview: {
      type: Boolean,
      default: false,
    },
    reviewReason: {
      type: String,
      default: '',
    },
    duration: {
      type: Number, // seconds
    },
    // Phase 6.4: Human Scorecard and Dual-Perspective Synthesis
    humanEvaluationId: {
      type: String,
      default: null,
      index: true,
    },
    humanScorecard: {
      evaluationId: { type: String, default: null },
      overallScore: { type: Number, min: 0, max: 10 },
      rubricType: { type: String, default: null },
      criteriaScores: { type: mongoose.Schema.Types.Mixed, default: null },
      technicalScore: { type: Number, min: 0, max: 10 },
      problemSolvingScore: { type: Number, min: 0, max: 10 },
      communicationScore: { type: Number, min: 0, max: 10 },
      confidenceScore: { type: Number, min: 0, max: 10 },
      detailedFeedback: { type: String, default: '' },
      strengths: { type: [String], default: [] },
      growthAreas: { type: [String], default: [] },
      recommendedTopics: { type: [String], default: [] },
      recommendation: {
        type: String,
        enum: ['strong_hire', 'hire', 'leaning_hire', 'no_hire'],
        default: 'hire',
      },
      interviewerId: { type: String, default: null },
      interviewerName: { type: String, default: '' },
      interviewerTitle: { type: String, default: '' },
      companyName: { type: String, default: '' },
      submittedAt: { type: Date, default: null },
      isLocked: { type: Boolean, default: true },
    },
    dualScorecard: {
      hasDualEvaluation: { type: Boolean, default: false },
      overallComparison: {
        aiOverallScore: { type: Number, min: 0, max: 10 },
        humanOverallScore: { type: Number, min: 0, max: 10 },
        variance: { type: Number, default: 0 },
        agreementLevel: {
          type: String,
          enum: ['STRONG_ALIGNMENT', 'MODERATE_ALIGNMENT', 'DIVERGENT', 'UNSPECIFIED'],
          default: 'UNSPECIFIED',
        },
      },
      criteriaComparison: [
        {
          criterionId: { type: String, required: true },
          label: { type: String, required: true },
          weight: { type: Number, default: 0.2 },
          aiScore: { type: Number, default: 0 },
          humanScore: { type: Number, default: 0 },
          delta: { type: Number, default: 0 },
          status: {
            type: String,
            enum: ['aligned', 'higher_human', 'higher_ai'],
            default: 'aligned',
          },
        },
      ],
      hiringConsensus: {
        aiRecommendation: { type: String, default: '' },
        humanRecommendation: { type: String, default: '' },
        consensus: {
          type: String,
          enum: ['UNANIMOUS_HIRE', 'CONDITIONAL_HIRE', 'SPLIT_DECISION', 'UNANIMOUS_NO_HIRE', 'UNSPECIFIED'],
          default: 'UNSPECIFIED',
        },
      },
      synthesizedSummary: { type: String, default: '' },
      synthesizedAt: { type: Date, default: null },
    },
    // Phase 6.5 & 6.5.1: Human Reviewer Audit Resolution & History
    auditResolution: {
      isResolved: { type: Boolean, default: false, index: true },
      resolvedBy: { type: String, default: null },
      resolvedAt: { type: Date, default: null },
      actionTaken: {
        type: String,
        enum: ['CONFIRM_ADVERSARIAL', 'OVERRIDE_SCORE', 'DISMISS_FLAG', 'RE_EVALUATE', null],
        default: null,
      },
      reasonCode: { type: String, default: '' },
      resolutionNotes: { type: String, default: '' },
      previousScore: { type: Number, default: null },
      originalScore: { type: Number, default: null },
      adjustedScore: { type: Number, default: null },
      effectiveScore: { type: Number, default: null },
      scoreDelta: { type: Number, default: null },
      idempotencyKey: { type: String, default: null },
      resolutionVersion: { type: Number, default: 1 },
      auditEventId: { type: String, default: null },
      auditLogId: { type: String, default: null },
    },
    auditResolutionHistory: [
      {
        auditLogId: { type: String, required: true },
        auditEventId: { type: String, required: true },
        idempotencyKey: { type: String, default: null },
        resolutionVersion: { type: Number, required: true },
        actionTaken: { type: String, required: true },
        reasonCode: { type: String, default: '' },
        resolutionNotes: { type: String, default: '' },
        previousScore: { type: Number, default: null },
        originalScore: { type: Number, default: null },
        adjustedScore: { type: Number, default: null },
        effectiveScore: { type: Number, default: null },
        scoreDelta: { type: Number, default: null },
        reviewerId: { type: String, default: null },
        reviewerEmail: { type: String, default: '' },
        reviewerName: { type: String, default: '' },
        reviewerRole: { type: String, default: 'ADMIN' },
        reviewerIp: { type: String, default: null },
        questionNumber: { type: Number, default: null },
        resolvedAt: { type: Date, default: Date.now },
      },
    ],
    isAdversarialConfirmed: {
      type: Boolean,
      default: false,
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
