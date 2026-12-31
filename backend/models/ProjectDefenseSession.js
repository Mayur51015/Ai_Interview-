const mongoose = require('mongoose');

const DEFENSE_AREAS = [
  'architecture',
  'technology_selection',
  'database_design',
  'backend_implementation',
  'frontend_implementation',
  'authentication',
  'security',
  'testing',
  'performance',
  'deployment',
  'personal_contribution',
  'implementation_challenges',
];

const defenseQuestionSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    questionNumber: { type: Number, required: true },
    area: {
      type: String,
      enum: DEFENSE_AREAS,
      default: 'architecture',
    },
    areaLabel: { type: String, default: 'Architecture' },
    competency: { type: String, default: 'System & Project Architecture' },
    questionText: { type: String, required: true },
    expectedTopics: { type: [String], default: [] },
    expectedAnswerSignals: { type: [String], default: [] },
    idealAnswer: { type: String, default: '' },
    followUpIntent: { type: String, default: '' },
    difficulty: {
      type: String,
      enum: ['beginner', 'intermediate', 'advanced'],
      default: 'intermediate',
    },
    isFollowUp: { type: Boolean, default: false },
    parentQuestionNumber: { type: Number, default: null },
    followUpReason: { type: String, default: '' },
  },
  { _id: true }
);

const defenseResponseSchema = new mongoose.Schema(
  {
    questionId: { type: String, required: true },
    questionNumber: { type: Number, required: true },
    area: { type: String, default: 'architecture' },
    areaLabel: { type: String, default: 'Architecture' },
    questionText: { type: String, required: true },
    answerText: { type: String, required: true },
    inputMethod: { type: String, enum: ['text', 'voice'], default: 'text' },
    isFollowUp: { type: Boolean, default: false },
    parentQuestionNumber: { type: Number, default: null },
    score: { type: Number, min: 0, max: 10, default: 0 },
    evaluation: {
      score: { type: Number, min: 0, max: 10, default: 0 },
      competency: { type: String, default: '' },
      supportingEvidence: { type: [String], default: [] },
      correctConcepts: { type: [String], default: [] },
      missingConcepts: { type: [String], default: [] },
      incorrectConcepts: { type: [String], default: [] },
      strengths: { type: [String], default: [] },
      improvements: { type: [String], default: [] },
      suggestedFollowUp: { type: String, default: '' },
      suggestedReferenceAnswer: { type: String, default: '' },
      feedback: { type: String, default: '' },
      evaluationStatus: { type: String, default: 'completed' },
      confidence: { type: Number, min: 0, max: 1, default: 0.85 },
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
    answeredAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const projectDefenseSessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    projectTitle: {
      type: String,
      required: [true, 'Project title is required'],
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      required: [true, 'Project description is required'],
      trim: true,
      maxlength: 4000,
    },
    technologies: {
      type: [String],
      default: [],
    },
    githubUrl: {
      type: String,
      default: '',
      trim: true,
    },
    documentation: {
      type: String,
      default: '',
      maxlength: 8000,
    },
    personalContribution: {
      type: String,
      default: '',
      maxlength: 4000,
    },
    implementationDetails: {
      type: String,
      default: '',
      maxlength: 6000,
    },
    sourceProjectRef: {
      type: String,
      default: '',
    },
    repoInspection: {
      status: {
        type: String,
        enum: ['not_provided', 'invalid_url', 'inspected', 'inaccessible', 'not_found', 'rate_limited'],
        default: 'not_provided',
      },
      repoFullName: { type: String, default: '' },
      defaultBranch: { type: String, default: '' },
      description: { type: String, default: '' },
      primaryLanguage: { type: String, default: '' },
      languages: { type: [String], default: [] },
      rootEntries: { type: [String], default: [] },
      readmeExcerpt: { type: String, default: '' },
      inspectedArtifacts: { type: [String], default: [] },
      limitationNotice: { type: String, default: '' },
      inspectedAt: { type: Date, default: null },
    },
    totalQuestions: {
      type: Number,
      default: 6,
      min: 3,
      max: 15,
    },
    currentQuestionIndex: {
      type: Number,
      default: 0,
    },
    maxFollowUpsTotal: {
      type: Number,
      default: 3,
    },
    followUpsGeneratedCount: {
      type: Number,
      default: 0,
    },
    questions: {
      type: [defenseQuestionSchema],
      default: [],
    },
    responses: {
      type: [defenseResponseSchema],
      default: [],
    },
    status: {
      type: String,
      enum: ['IN_PROGRESS', 'ALL_QUESTIONS_ANSWERED', 'COMPLETED'],
      default: 'IN_PROGRESS',
      index: true,
    },
    report: {
      overallScore: { type: Number, min: 0, max: 10 },
      technicalUnderstanding: { type: Number, min: 0, max: 10 },
      architectureUnderstanding: { type: Number, min: 0, max: 10 },
      implementationKnowledge: { type: Number, min: 0, max: 10 },
      problemSolving: { type: Number, min: 0, max: 10 },
      communication: { type: Number, min: 0, max: 10 },
      strengths: { type: [String], default: [] },
      areasRequiringPreparation: { type: [String], default: [] },
      overallFeedback: { type: String, default: '' },
      authorshipDisclaimer: { type: String, default: '' },
      completedAt: { type: Date, default: null },
    },
  },
  { timestamps: true }
);

projectDefenseSessionSchema.index({ userId: 1, createdAt: -1 });

const ProjectDefenseSession = mongoose.model('ProjectDefenseSession', projectDefenseSessionSchema);
ProjectDefenseSession.DEFENSE_AREAS = DEFENSE_AREAS;

module.exports = ProjectDefenseSession;
