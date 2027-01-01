const mongoose = require('mongoose');

const ROUND_CATEGORIES = [
  'hr',
  'technical',
  'coding',
  'managerial',
  'system_design',
  'group_discussion',
  'behavioral',
  'final',
  'other',
];

const INTERVIEW_TYPES = ['phone_screen', 'video', 'in_person', 'take_home', 'panel', 'other'];
const INTERVIEW_MODES = ['online', 'in_person', 'hybrid', 'async'];
const OUTCOMES = ['pending', 'passed', 'next_round', 'offer', 'rejected', 'withdrawn', 'unknown'];

const questionEntrySchema = new mongoose.Schema(
  {
    questionText: { type: String, required: true, trim: true, maxlength: 1000 },
    topicTag: { type: String, default: '', trim: true, maxlength: 120 },
    confidenceLevel: { type: String, enum: ['low', 'medium', 'high'], default: 'medium' },
    studentResponseSummary: { type: String, default: '', maxlength: 3000 },
    difficultyFlagged: { type: Boolean, default: false },
  },
  { _id: true }
);

const knowledgeGapItemSchema = new mongoose.Schema(
  {
    concept: { type: String, required: true, trim: true },
    gapSummary: { type: String, required: true, trim: true },
    studentEvidenceQuote: { type: String, default: '', trim: true },
    severity: { type: String, enum: ['high', 'medium', 'low'], default: 'medium' },
    recommendedTopic: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const struggledQuestionSchema = new mongoose.Schema(
  {
    questionText: { type: String, required: true, trim: true },
    issue: { type: String, default: '', trim: true },
    studentEvidenceQuote: { type: String, default: '', trim: true },
    suggestedFollowUps: { type: [String], default: [] },
  },
  { _id: false }
);

const debriefAnalysisSchema = new mongoose.Schema(
  {
    versionNumber: { type: Number, required: true, min: 1 },
    generatedAt: { type: Date, default: Date.now },
    reportedByStudentSummary: { type: String, default: '' },
    aiObservationDisclaimer: {
      type: String,
      default:
        'AI-assisted observations derived strictly from your submitted debrief notes. This is not verified interviewer feedback.',
    },
    frequentlyMisunderstoodConcepts: { type: [String], default: [] },
    technicalKnowledgeGaps: { type: [knowledgeGapItemSchema], default: [] },
    struggledQuestions: { type: [struggledQuestionSchema], default: [] },
    structureAndClarityFeedback: { type: String, default: '' },
    missingSupportingExamples: { type: [String], default: [] },
    strongPerformanceAreas: { type: [String], default: [] },
    suggestedRevisionTopics: { type: [String], default: [] },
    potentialFollowUpQuestions: { type: [String], default: [] },
    nextInterviewPreparationPlan: { type: [String], default: [] },
  },
  { _id: false }
);

const interviewDebriefSchema = new mongoose.Schema(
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
    companyName: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true,
      maxlength: 160,
    },
    jobRole: {
      type: String,
      required: [true, 'Job role is required'],
      trim: true,
      maxlength: 160,
    },
    interviewDate: {
      type: Date,
      default: Date.now,
    },
    roundNumber: {
      type: Number,
      default: 1,
      min: 1,
      max: 20,
    },
    roundName: {
      type: String,
      enum: ROUND_CATEGORIES,
      default: 'technical',
    },
    interviewType: {
      type: String,
      enum: INTERVIEW_TYPES,
      default: 'video',
    },
    interviewMode: {
      type: String,
      enum: INTERVIEW_MODES,
      default: 'online',
    },
    status: {
      type: String,
      enum: ['draft', 'analyzed'],
      default: 'draft',
      index: true,
    },
    questionsAsked: {
      type: [questionEntrySchema],
      default: [],
    },
    difficultTopics: {
      type: [String],
      default: [],
    },
    confidentAreas: {
      type: [String],
      default: [],
    },
    interviewerFeedbackReceived: {
      type: String,
      default: '',
      maxlength: 3000,
    },
    outcome: {
      type: String,
      enum: OUTCOMES,
      default: 'pending',
    },
    personalReflections: {
      type: String,
      default: '',
      maxlength: 5000,
    },
    currentAnalysis: {
      type: debriefAnalysisSchema,
      default: null,
    },
    reportVersions: {
      type: [debriefAnalysisSchema],
      default: [],
    },
    linkedLearningPlanIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'LearningPlan',
      },
    ],
  },
  { timestamps: true }
);

interviewDebriefSchema.index({ userId: 1, createdAt: -1 });
interviewDebriefSchema.index({ userId: 1, applicationId: 1, roundNumber: 1 });

interviewDebriefSchema.statics.ROUND_CATEGORIES = ROUND_CATEGORIES;
interviewDebriefSchema.statics.INTERVIEW_TYPES = INTERVIEW_TYPES;
interviewDebriefSchema.statics.INTERVIEW_MODES = INTERVIEW_MODES;
interviewDebriefSchema.statics.OUTCOMES = OUTCOMES;

module.exports = mongoose.model('InterviewDebrief', interviewDebriefSchema);
