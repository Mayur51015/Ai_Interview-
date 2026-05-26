const mongoose = require('mongoose');

const hrSessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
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
    questions: [
      {
        questionNumber: Number,
        questionText: String,
        expectedTopics: [String],
        category: String,
      },
    ],
    currentQuestionIndex: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ['pending', 'in_progress', 'completed', 'cancelled'],
      default: 'pending',
    },
    transcript: [
      {
        speaker: { type: String, enum: ['interviewer', 'candidate', 'system'], default: 'system' },
        text: String,
        timestamp: Date,
        metadata: {
          inputMethod: { type: String, enum: ['voice', 'text'], default: 'text' },
          evaluation: {
            score: Number,
            relevance: Number,
            clarity: Number,
            completeness: Number,
            feedback: String,
            suggestions: [String],
          },
        },
      },
    ],
    summary: {
      strengths: [String],
      weaknesses: [String],
      recommendations: [String],
      overallScore: Number,
    },
  },
  { timestamps: true }
);

hrSessionSchema.index({ sessionId: 1 });

module.exports = mongoose.model('HRSession', hrSessionSchema);
