const mongoose = require('mongoose');

const RESOURCE_SCHEMA = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true, maxlength: 200 },
    resourceType: {
      type: String,
      enum: ['article', 'documentation', 'exercise', 'video_topic', 'mavi_module'],
      default: 'exercise',
    },
    urlOrQuery: { type: String, default: '', trim: true, maxlength: 300 },
  },
  { _id: false }
);

const TASK_HISTORY_SCHEMA = new mongoose.Schema(
  {
    action: { type: String, required: true, trim: true },
    timestamp: { type: Date, default: Date.now },
    note: { type: String, default: '', trim: true, maxlength: 500 },
  },
  { _id: false }
);

const LEARNING_TASK_SCHEMA = new mongoose.Schema(
  {
    dayNumber: { type: Number, required: true, min: 1, max: 30 },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    skillName: { type: String, required: true, trim: true, maxlength: 140 },
    identifiedKnowledgeGap: { type: String, required: true, trim: true, maxlength: 600 },
    learningObjective: { type: String, required: true, trim: true, maxlength: 600 },
    shortExplanation: { type: String, required: true, trim: true, maxlength: 2000 },
    practicalExercise: { type: String, required: true, trim: true, maxlength: 2000 },
    difficultyLevel: {
      type: String,
      enum: ['beginner', 'intermediate', 'advanced'],
      default: 'intermediate',
    },
    estimatedMinutes: { type: Number, default: 25, min: 5, max: 240 },
    suggestedResources: { type: [RESOURCE_SCHEMA], default: [] },
    completionCriteria: { type: String, required: true, trim: true, maxlength: 600 },
    reassessmentActivity: { type: String, required: true, trim: true, maxlength: 600 },
    taskStatus: {
      type: String,
      enum: ['pending', 'in_progress', 'completed', 'skipped'],
      default: 'pending',
    },
    scheduledDate: { type: Date, default: Date.now },
    rescheduledFrom: { type: Date, default: null },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    skippedAt: { type: Date, default: null },
    skipReason: { type: String, default: '', trim: true, maxlength: 400 },
    personalNotes: { type: String, default: '', maxlength: 3000 },
    previousAnswerReview: { type: String, default: '', maxlength: 2000 },
    additionalPracticeNotes: { type: [String], default: [] },
    history: { type: [TASK_HISTORY_SCHEMA], default: [] },
  },
  { _id: true }
);

const SPACED_REVIEW_STAGE_SCHEMA = new mongoose.Schema(
  {
    stageKey: {
      type: String,
      enum: ['initial_learning', 'first_review', 'second_review', 'practical_reassessment', 'final_check'],
      required: true,
    },
    label: { type: String, required: true, trim: true },
    offsetDays: { type: Number, default: 1, min: 0, max: 90 },
    dueAt: { type: Date, required: true },
    completedAt: { type: Date, default: null },
    status: {
      type: String,
      enum: ['pending', 'due', 'completed', 'skipped'],
      default: 'pending',
    },
    notes: { type: String, default: '', maxlength: 500 },
    reminderSentAt: { type: Date, default: null },
  },
  { _id: true }
);

const REASSESSMENT_QUESTION_SCHEMA = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    questionText: { type: String, required: true, trim: true },
    expectedConcepts: { type: [String], default: [] },
    difficulty: { type: String, enum: ['beginner', 'intermediate', 'advanced'], default: 'intermediate' },
  },
  { _id: false }
);

const REASSESSMENT_SUBMISSION_SCHEMA = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    answerText: { type: String, default: '' },
    score: { type: Number, min: 0, max: 10, default: 0 },
    feedback: { type: String, default: '' },
    matchedConcepts: { type: [String], default: [] },
    missingConcepts: { type: [String], default: [] },
  },
  { _id: false }
);

const REASSESSMENT_RECORD_SCHEMA = new mongoose.Schema(
  {
    reassessmentId: { type: String, required: true },
    competencyTested: { type: String, required: true, trim: true },
    difficultyLevel: { type: String, enum: ['beginner', 'intermediate', 'advanced'], default: 'intermediate' },
    baselineScore: { type: Number, default: null },
    baselineEvidenceSummary: { type: String, default: '' },
    status: { type: String, enum: ['pending', 'completed'], default: 'pending' },
    createdAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
    questions: { type: [REASSESSMENT_QUESTION_SCHEMA], default: [] },
    submissions: { type: [REASSESSMENT_SUBMISSION_SCHEMA], default: [] },
    newScore: { type: Number, min: 0, max: 10, default: null },
    scoreDelta: { type: Number, default: null },
    activitiesCompletedCount: { type: Number, default: 0 },
    improvementSummary: { type: String, default: '' },
    remainingKnowledgeGaps: { type: [String], default: [] },
    disclaimer: {
      type: String,
      default:
        'Reassessment compares practice responses against competency criteria. Improved practice scores indicate preparation progress, not guaranteed external interview outcomes.',
    },
  },
  { _id: true }
);

const learningPlanSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    applicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobApplication',
      default: null,
      index: true,
    },
    debriefId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InterviewDebrief',
      default: null,
    },
    competencyKey: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    skillName: {
      type: String,
      required: [true, 'Skill name is required'],
      trim: true,
      maxlength: 140,
    },
    targetRole: {
      type: String,
      default: '',
      trim: true,
      maxlength: 140,
    },
    difficultyLevel: {
      type: String,
      enum: ['beginner', 'intermediate', 'advanced'],
      default: 'intermediate',
    },
    consentAccepted: {
      type: Boolean,
      required: true,
    },
    consentTimestamp: {
      type: Date,
      default: Date.now,
    },
    sourceEvidence: {
      sourceType: {
        type: String,
        enum: ['mock_interview', 'interview_debrief', 'skill_gap', 'project_defense', 'technical_assessment', 'manual'],
        default: 'manual',
      },
      sourceId: { type: String, default: '' },
      sourceLabel: { type: String, default: '' },
      baselineScore: { type: Number, default: null },
      baselineSummary: { type: String, default: '' },
      identifiedGaps: { type: [String], default: [] },
    },
    status: {
      type: String,
      enum: ['active', 'completed', 'paused', 'archived'],
      default: 'active',
      index: true,
    },
    tasks: {
      type: [LEARNING_TASK_SCHEMA],
      default: [],
    },
    spacedReview: {
      intervalConfigDays: { type: [Number], default: [0, 1, 3, 5, 7] },
      stages: { type: [SPACED_REVIEW_STAGE_SCHEMA], default: [] },
    },
    reassessments: {
      type: [REASSESSMENT_RECORD_SCHEMA],
      default: [],
    },
  },
  { timestamps: true }
);

learningPlanSchema.index(
  { userId: 1, competencyKey: 1 },
  { unique: true, partialFilterExpression: { status: 'active' }, name: 'unique_active_competency_plan' }
);

module.exports = mongoose.model('LearningPlan', learningPlanSchema);
