const mongoose = require('mongoose');

const savedOpportunitySchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    opportunityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Opportunity',
      required: true,
      index: true,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1500,
    },
    intention: {
      type: String,
      enum: ['interested', 'preparing', 'applying_soon', 'applied'],
      default: 'interested',
    },
    linkedApplicationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobApplication',
      default: null,
    },
    savedAt: {
      type: Date,
      default: Date.now,
    },
    // Preserves user-visible title/company history if the underlying external listing is later removed.
    snapshot: {
      title: { type: String, trim: true, default: '', maxlength: 180 },
      companyName: { type: String, trim: true, default: '', maxlength: 160 },
      opportunityType: { type: String, trim: true, default: 'job', maxlength: 40 },
      sourceName: { type: String, trim: true, default: '', maxlength: 140 },
      originalUrl: { type: String, trim: true, default: '', maxlength: 1000 },
    },
  },
  {
    timestamps: true,
  }
);

savedOpportunitySchema.index({ userId: 1, opportunityId: 1 }, { unique: true });

const SavedOpportunity = mongoose.model('SavedOpportunity', savedOpportunitySchema);

module.exports = SavedOpportunity;
