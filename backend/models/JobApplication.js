const mongoose = require('mongoose');

const APPLICATION_STATUSES = [
  'saved',
  'preparing',
  'applied',
  'assessment_scheduled',
  'assessment_completed',
  'interview_scheduled',
  'interview_completed',
  'offer_received',
  'rejected',
  'withdrawn',
];

const EMPLOYMENT_TYPES = [
  'full_time',
  'part_time',
  'internship',
  'contract',
  'freelance',
  'remote',
  'other',
];

const statusHistorySchema = new mongoose.Schema(
  {
    previousStatus: {
      type: String,
      enum: [...APPLICATION_STATUSES, null],
      default: null,
    },
    newStatus: {
      type: String,
      enum: APPLICATION_STATUSES,
      required: true,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
    note: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
  },
  { _id: true }
);

const scheduleReminderSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    scheduleType: {
      type: String,
      enum: ['deadline', 'assessment', 'interview', 'followup', 'prep_task'],
      default: 'interview',
    },
    scheduledAt: {
      type: Date,
      required: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1000,
    },
    reminderMinutesBefore: {
      type: Number,
      default: 1440,
      min: 0,
      max: 10080,
    },
    reminderEnabled: {
      type: Boolean,
      default: true,
    },
    reminderSentAt: {
      type: Date,
      default: null,
    },
    completed: {
      type: Boolean,
      default: false,
    },
  },
  { _id: true }
);

const checklistItemSchema = new mongoose.Schema(
  {
    label: {
      type: String,
      required: true,
      trim: true,
      maxlength: 240,
    },
    completed: {
      type: Boolean,
      default: false,
    },
    completedAt: {
      type: Date,
      default: null,
    },
  },
  { _id: true }
);

const jobApplicationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    companyName: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true,
      maxlength: 160,
    },
    jobTitle: {
      type: String,
      required: [true, 'Job title is required'],
      trim: true,
      maxlength: 160,
    },
    jobDescription: {
      type: String,
      default: '',
      maxlength: 15000,
    },
    jobLocation: {
      type: String,
      default: '',
      trim: true,
      maxlength: 140,
    },
    employmentType: {
      type: String,
      enum: EMPLOYMENT_TYPES,
      default: 'full_time',
    },
    jobSourceUrl: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    sourceType: {
      type: String,
      enum: ['manual', 'job_recommendation', 'internal_opportunity', 'external_opportunity'],
      default: 'manual',
    },
    opportunityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Opportunity',
      default: null,
      index: true,
    },
    sourceOpportunityKey: {
      type: String,
      default: '',
      trim: true,
      maxlength: 120,
    },
    applicationDate: {
      type: Date,
      default: null,
    },
    applicationDeadline: {
      type: Date,
      default: null,
      index: true,
    },
    deadlineReminderSentAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: APPLICATION_STATUSES,
      default: 'saved',
      index: true,
    },
    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },
    resumeVersionId: {
      type: String,
      default: null,
      trim: true,
      maxlength: 120,
    },
    resumeVersionNumber: {
      type: Number,
      default: null,
    },
    resumeLabel: {
      type: String,
      default: '',
      trim: true,
      maxlength: 180,
    },
    expectedSalary: {
      type: String,
      default: '',
      trim: true,
      maxlength: 80,
    },
    recruiterContact: {
      name: { type: String, default: '', trim: true, maxlength: 120 },
      email: { type: String, default: '', trim: true, maxlength: 140 },
      phone: { type: String, default: '', trim: true, maxlength: 40 },
      notes: { type: String, default: '', trim: true, maxlength: 400 },
    },
    personalNotes: {
      type: String,
      default: '',
      maxlength: 5000,
    },
    nextActionText: {
      type: String,
      default: '',
      trim: true,
      maxlength: 240,
    },
    nextActionDueAt: {
      type: Date,
      default: null,
    },
    schedules: {
      type: [scheduleReminderSchema],
      default: [],
    },
    checklist: {
      type: [checklistItemSchema],
      default: [],
    },
    linkedBlueprintId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'JobBlueprint',
      default: null,
    },
    linkedInterviewIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Interview',
      },
    ],
    debriefIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'InterviewDebrief',
      },
    ],
    learningPlanIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'LearningPlan',
      },
    ],
  },
  { timestamps: true }
);

jobApplicationSchema.index({ userId: 1, status: 1, updatedAt: -1 });
jobApplicationSchema.index({ userId: 1, createdAt: -1 });

jobApplicationSchema.statics.APPLICATION_STATUSES = APPLICATION_STATUSES;
jobApplicationSchema.statics.EMPLOYMENT_TYPES = EMPLOYMENT_TYPES;

module.exports = mongoose.model('JobApplication', jobApplicationSchema);
