const mongoose = require('mongoose');

/**
 * LiveInterviewSession — stores live interview room metadata and transcript history.
 */
const { DIFFICULTY_LEVELS, INTERVIEW_STATUS } = require('../utils/constants');

const questionSchema = new mongoose.Schema(
  {
    questionNumber: { type: Number, required: true },
    questionText: { type: String, required: true },
    expectedTopics: [String],
    idealAnswer: { type: String, default: '' },
    difficulty: {
      type: String,
      enum: Object.values(DIFFICULTY_LEVELS),
      default: DIFFICULTY_LEVELS.BEGINNER,
    },
  },
  { _id: false }
);

const liveInterviewSessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    roomId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
    },
    role: {
      type: String,
      required: true,
      trim: true,
    },
    difficulty: {
      type: String,
      enum: Object.values(DIFFICULTY_LEVELS),
      default: DIFFICULTY_LEVELS.BEGINNER,
    },
    totalQuestions: {
      type: Number,
      default: 5,
      min: 1,
      max: 20,
    },
    questions: [questionSchema],
    currentQuestionIndex: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: Object.values(INTERVIEW_STATUS),
      default: INTERVIEW_STATUS.PENDING,
    },
    transcript: [
      {
        speaker: { type: String, enum: ['interviewer', 'candidate', 'system'], default: 'system' },
        text: String,
        timestamp: Date,
        metadata: {
          questionNumber: Number,
          inputMethod: { type: String, enum: ['voice', 'text'] },
          evaluation: {
            score: { type: Number, min: 0, max: 10 },
            relevance: { type: Number, min: 0, max: 10 },
            clarity: { type: Number, min: 0, max: 10 },
            completeness: { type: Number, min: 0, max: 10 },
            feedback: String,
            suggestions: [String],
            keyTopicsCovered: [String],
            keyTopicsMissed: [String],
          },
        },
      },
    ],
    evaluation: {
      score: { type: Number, min: 0, max: 10 },
      confidence: { type: Number, min: 0, max: 10 },
      feedback: String,
    },
    mediaMetadata: {
      audioLanguage: { type: String, default: 'en-US' },
      recordingUrl: { type: String, default: '' },
      duration: { type: Number, default: 0 },
    },
    privateNotes: {
      type: String,
      default: '',
    },
    startedAt: Date,
    completedAt: Date,
  },
  {
    timestamps: true,
  }
);


module.exports = mongoose.model('LiveInterviewSession', liveInterviewSessionSchema);
