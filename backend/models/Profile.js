const mongoose = require('mongoose');

/**
 * Profile Schema — public-facing user profile information.
 * Linked 1:1 with User via userId.
 * Contains bio, education, skills, projects, etc.
 *
 * Created automatically when a user registers.
 */
const profileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    bio: {
      type: String,
      maxlength: [500, 'Bio cannot exceed 500 characters'],
      default: '',
    },
    education: {
      degree: { type: String, default: '' },
      institution: { type: String, default: '' },
      graduationYear: { type: Number },
    },
    skills: {
      type: [String],
      default: [],
    },
    projects: [
      {
        title: { type: String, required: true },
        description: { type: String },
        techStack: [String],
        link: { type: String },
      },
    ],
    targetRole: {
      type: String,
      default: '',
    },
    location: {
      type: String,
      default: '',
    },
    socialLinks: {
      linkedin: { type: String, default: '' },
      github: { type: String, default: '' },
      portfolio: { type: String, default: '' },
    },
    avatarUrl: {
      type: String,
      default: '',
    },
    // Stats synced from performance metrics for quick profile display
    stats: {
      totalInterviews: { type: Number, default: 0 },
      averageScore: { type: Number, default: 0 },
      totalPosts: { type: Number, default: 0 },
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Profile', profileSchema);
