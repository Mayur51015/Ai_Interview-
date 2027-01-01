const mongoose = require('mongoose');

const opportunityNotificationSchema = new mongoose.Schema(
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
    notificationType: {
      type: String,
      enum: ['high_match', 'deadline_reminder', 'new_role_alert', 'internal_application_submitted'],
      required: true,
    },
    bucketKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    mysqlNotificationId: {
      type: Number,
      default: null,
    },
    title: {
      type: String,
      trim: true,
      default: '',
      maxlength: 255,
    },
    message: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
    sentAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

opportunityNotificationSchema.index(
  { userId: 1, opportunityId: 1, notificationType: 1, bucketKey: 1 },
  { unique: true }
);

const OpportunityNotification = mongoose.model(
  'OpportunityNotification',
  opportunityNotificationSchema
);

module.exports = OpportunityNotification;
