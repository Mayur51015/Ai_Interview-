const mongoose = require('mongoose');

/**
 * CareerRoadmap — stores AI-generated learning plans for a user.
 */
const careerRoadmapSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    desiredRole: {
      type: String,
      required: true,
    },
    currentSkills: {
      type: [String],
      default: [],
    },
    focusAreas: {
      type: [String],
      default: [],
    },
    timelineWeeks: {
      type: Number,
      default: 12,
      min: 1,
      max: 52,
    },
    milestones: [
      {
        week: Number,
        focus: String,
        actions: [String],
        outcome: String,
      },
    ],
    skillsToLearn: {
      type: [String],
      default: [],
    },
    practiceGoals: {
      type: [String],
      default: [],
    },
    interviewPreparationTips: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

careerRoadmapSchema.index({ userId: 1, desiredRole: 1 });

module.exports = mongoose.model('CareerRoadmap', careerRoadmapSchema);
