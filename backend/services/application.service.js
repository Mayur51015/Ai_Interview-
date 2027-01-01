const mongoose = require('mongoose');
const JobApplication = require('../models/JobApplication');
const JobBlueprint = require('../models/JobBlueprint');
const Interview = require('../models/Interview');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const UserSettings = require('../models/UserSettings');
const jobBlueprintService = require('./jobBlueprint.service');
const { findRole, ROLES } = require('../utils/taxonomy');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

const APPLICATION_STATUSES = JobApplication.APPLICATION_STATUSES;

function validateOptionalUrl(url) {
  const cleaned = String(url || '').trim();
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error('Only HTTP and HTTPS job links are supported.');
    }
    return cleaned;
  } catch {
    throw ApiError.badRequest('Job source URL must be a valid http(s) URL.');
  }
}

class ApplicationService {
  async _findOwnedApplication(userId, applicationId) {
    if (!mongoose.Types.ObjectId.isValid(applicationId)) {
      throw ApiError.badRequest('Invalid job application ID');
    }
    const app = await JobApplication.findById(applicationId);
    if (!app) {
      throw ApiError.notFound('Job application not found');
    }
    if (app.userId.toString() !== userId.toString()) {
      throw ApiError.forbidden('You do not have permission to access this job application');
    }
    return app;
  }

  /**
   * Computes authentic dashboard statistics exclusively from user's persisted applications.
   */
  async getDashboardSummary(userId) {
    const [apps, settingsDoc] = await Promise.all([
      JobApplication.find({ userId }).sort({ updatedAt: -1 }).lean(),
      UserSettings.findOne({ userId }).select('preferences.timezone').lean(),
    ]);

    const timezone = settingsDoc?.preferences?.timezone || 'UTC';
    const now = new Date();
    const in14Days = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);

    const statusCounts = {};
    APPLICATION_STATUSES.forEach((s) => {
      statusCounts[s] = 0;
    });

    const upcomingDeadlines = [];
    const upcomingSchedules = [];
    const recentActivity = [];

    for (const app of apps) {
      statusCounts[app.status] = (statusCounts[app.status] || 0) + 1;

      if (
        app.applicationDeadline &&
        !['rejected', 'withdrawn', 'offer_received'].includes(app.status) &&
        new Date(app.applicationDeadline) >= new Date(now.getTime() - 24 * 60 * 60 * 1000) &&
        new Date(app.applicationDeadline) <= in14Days
      ) {
        upcomingDeadlines.push({
          applicationId: app._id,
          companyName: app.companyName,
          jobTitle: app.jobTitle,
          status: app.status,
          dueAt: app.applicationDeadline,
        });
      }

      for (const sch of app.schedules || []) {
        if (
          !sch.completed &&
          sch.scheduledAt &&
          new Date(sch.scheduledAt) >= new Date(now.getTime() - 60 * 60 * 1000) &&
          new Date(sch.scheduledAt) <= in14Days
        ) {
          upcomingSchedules.push({
            scheduleId: sch._id,
            applicationId: app._id,
            companyName: app.companyName,
            jobTitle: app.jobTitle,
            title: sch.title,
            scheduleType: sch.scheduleType,
            scheduledAt: sch.scheduledAt,
            notes: sch.notes,
          });
        }
      }

      const history = Array.isArray(app.statusHistory) ? app.statusHistory : [];
      const latestEvent = history[history.length - 1];
      recentActivity.push({
        applicationId: app._id,
        companyName: app.companyName,
        jobTitle: app.jobTitle,
        status: app.status,
        previousStatus: latestEvent?.previousStatus || null,
        updatedAt: latestEvent?.updatedAt || app.updatedAt,
        note: latestEvent?.note || 'Application updated',
      });
    }

    upcomingDeadlines.sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt));
    upcomingSchedules.sort((a, b) => new Date(a.scheduledAt) - new Date(b.scheduledAt));
    recentActivity.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));

    return {
      timezone,
      stats: {
        totalApplications: apps.length,
        savedOpportunities: statusCounts.saved + statusCounts.preparing,
        applicationsSubmitted:
          statusCounts.applied +
          statusCounts.assessment_scheduled +
          statusCounts.assessment_completed +
          statusCounts.interview_scheduled +
          statusCounts.interview_completed +
          statusCounts.offer_received,
        assessmentsScheduled: statusCounts.assessment_scheduled,
        interviewsScheduled: statusCounts.interview_scheduled,
        offersReceived: statusCounts.offer_received,
      },
      statusCounts,
      upcomingDeadlines: upcomingDeadlines.slice(0, 10),
      upcomingSchedules: upcomingSchedules.slice(0, 10),
      recentActivity: recentActivity.slice(0, 10),
    };
  }

  /**
   * Lists user applications with search, status filtering, and pagination.
   */
  async listApplications(userId, { status = 'ALL', search = '', page = 1, limit = 50 } = {}) {
    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));

    const filter = { userId };
    if (status && status !== 'ALL' && APPLICATION_STATUSES.includes(status)) {
      filter.status = status;
    }

    if (search && String(search).trim()) {
      const rx = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ companyName: rx }, { jobTitle: rx }, { jobLocation: rx }];
    }

    const [applications, total] = await Promise.all([
      JobApplication.find(filter)
        .sort({ updatedAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .lean(),
      JobApplication.countDocuments(filter),
    ]);

    return {
      applications,
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }

  /**
   * Retrieves complete application details with linked blueprint, mocks, debriefs, learning plans & journey timeline.
   */
  async getApplicationDetail(userId, applicationId) {
    const appDoc = await this._findOwnedApplication(userId, applicationId);
    const app = appDoc.toObject();

    let linkedBlueprint = null;
    if (app.linkedBlueprintId) {
      linkedBlueprint = await JobBlueprint.findOne({ _id: app.linkedBlueprintId, userId }).lean();
    }

    let linkedInterviews = [];
    const ivIds = Array.isArray(app.linkedInterviewIds) ? app.linkedInterviewIds : [];
    const blueprintIvIds = Array.isArray(linkedBlueprint?.linkedInterviewIds)
      ? linkedBlueprint.linkedInterviewIds
      : [];
    const mergedIvIds = [...new Set([...ivIds, ...blueprintIvIds].map((x) => String(x)))];
    if (mergedIvIds.length > 0) {
      linkedInterviews = await Interview.find({ _id: { $in: mergedIvIds }, userId })
        .select('role category difficulty status overallScore startedAt completedAt assessmentMode totalQuestions')
        .sort({ createdAt: -1 })
        .lean();
    }

    let linkedDebriefs = [];
    try {
      const InterviewDebrief = require('../models/InterviewDebrief');
      linkedDebriefs = await InterviewDebrief.find({ applicationId: app._id, userId })
        .select('companyName jobRole interviewDate roundNumber roundName interviewType interviewMode outcome status currentAnalysis.versionNumber updatedAt')
        .sort({ roundNumber: 1, interviewDate: 1 })
        .lean();
    } catch {
      linkedDebriefs = [];
    }

    let linkedLearningPlans = [];
    try {
      const LearningPlan = require('../models/LearningPlan');
      linkedLearningPlans = await LearningPlan.find({
        userId,
        $or: [{ applicationId: app._id }, { _id: { $in: app.learningPlanIds || [] } }],
      })
        .select('skillName targetRole difficultyLevel status tasks spacedReview updatedAt')
        .sort({ updatedAt: -1 })
        .lean();
    } catch {
      linkedLearningPlans = [];
    }

    // Build chronological Application Journey Timeline from real stored events
    const timeline = [];
    timeline.push({
      type: 'created',
      title: `Opportunity saved: ${app.jobTitle} at ${app.companyName}`,
      timestamp: app.createdAt,
      detail: app.sourceType === 'job_recommendation' ? 'Imported from Recommended Roles' : 'Created manually',
    });

    for (const h of app.statusHistory || []) {
      timeline.push({
        type: 'status',
        title: `Status updated to ${h.newStatus.replace(/_/g, ' ')}`,
        timestamp: h.updatedAt,
        detail: h.note || (h.previousStatus ? `Changed from ${h.previousStatus.replace(/_/g, ' ')}` : 'Initial status'),
      });
    }

    if (linkedBlueprint) {
      timeline.push({
        type: 'blueprint',
        title: `Preparation Blueprint generated: ${linkedBlueprint.title}`,
        timestamp: linkedBlueprint.createdAt,
        detail: `${linkedBlueprint.requiredTechnicalSkills?.length || 0} core skills mapped`,
        link: '/blueprints',
      });
    }

    for (const sch of app.schedules || []) {
      timeline.push({
        type: 'schedule',
        title: `Scheduled ${sch.scheduleType.replace('_', ' ')}: ${sch.title}`,
        timestamp: sch.scheduledAt,
        detail: sch.completed ? 'Completed' : 'Scheduled',
      });
    }

    for (const db of linkedDebriefs) {
      timeline.push({
        type: 'debrief',
        title: `Round ${db.roundNumber} (${db.roundName.replace(/_/g, ' ')}) Debrief Recorded`,
        timestamp: db.interviewDate || db.updatedAt,
        detail: `Status: ${db.status}${db.outcome ? ` · Outcome: ${db.outcome}` : ''}`,
        link: `/debriefs?id=${db._id}`,
      });
    }

    for (const lp of linkedLearningPlans) {
      timeline.push({
        type: 'learning',
        title: `Microlearning Plan Created: ${lp.skillName}`,
        timestamp: lp.updatedAt,
        detail: `${(lp.tasks || []).filter((t) => t.taskStatus === 'completed').length}/${(lp.tasks || []).length} activities completed`,
        link: `/learning?planId=${lp._id}`,
      });
    }

    timeline.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    return {
      application: app,
      linkedBlueprint,
      linkedInterviews,
      linkedDebriefs,
      linkedLearningPlans,
      timeline,
    };
  }

  /**
   * Resolves chosen resume version snapshot belonging strictly to the user.
   */
  async _resolveResumeSnapshot(supabaseUserId, resumeVersionId) {
    if (!resumeVersionId) {
      return { resumeVersionId: null, resumeVersionNumber: null, resumeLabel: '' };
    }
    const resumeDoc = await ResumeAnalysis.findOne({
      userId: String(supabaseUserId),
      $or: [{ versionId: String(resumeVersionId) }, ...(mongoose.Types.ObjectId.isValid(resumeVersionId) ? [{ _id: resumeVersionId }] : [])],
    })
      .select('versionId versionNumber fileName atsScore')
      .lean();

    if (!resumeDoc) {
      throw ApiError.badRequest('Selected resume version was not found in your account.');
    }

    return {
      resumeVersionId: resumeDoc.versionId,
      resumeVersionNumber: resumeDoc.versionNumber || 1,
      resumeLabel: `v${resumeDoc.versionNumber || 1}${resumeDoc.fileName ? ` · ${resumeDoc.fileName}` : ''}`,
    };
  }

  async createApplication(userId, supabaseUserId, payload = {}) {
    const companyName = String(payload.companyName || '').trim();
    const jobTitle = String(payload.jobTitle || '').trim();
    if (companyName.length < 1 || jobTitle.length < 2) {
      throw ApiError.badRequest('Company name and job title are required.');
    }

    const status = APPLICATION_STATUSES.includes(payload.status) ? payload.status : 'saved';
    const jobSourceUrl = validateOptionalUrl(payload.jobSourceUrl);
    const resumeMeta = await this._resolveResumeSnapshot(supabaseUserId, payload.resumeVersionId);

    const app = await JobApplication.create({
      userId,
      companyName,
      jobTitle,
      jobDescription: String(payload.jobDescription || '').trim().slice(0, 15000),
      jobLocation: String(payload.jobLocation || '').trim(),
      employmentType: payload.employmentType || 'full_time',
      jobSourceUrl,
      sourceType: payload.sourceType === 'job_recommendation' ? 'job_recommendation' : 'manual',
      sourceOpportunityKey: String(payload.sourceOpportunityKey || '').trim(),
      applicationDate: payload.applicationDate ? new Date(payload.applicationDate) : (status === 'applied' ? new Date() : null),
      applicationDeadline: payload.applicationDeadline ? new Date(payload.applicationDeadline) : null,
      status,
      statusHistory: [
        {
          previousStatus: null,
          newStatus: status,
          updatedAt: new Date(),
          note: String(payload.statusNote || '').trim() || 'Application record created',
        },
      ],
      ...resumeMeta,
      expectedSalary: String(payload.expectedSalary || '').trim(),
      recruiterContact: {
        name: String(payload.recruiterContact?.name || '').trim(),
        email: String(payload.recruiterContact?.email || '').trim(),
        phone: String(payload.recruiterContact?.phone || '').trim(),
        notes: String(payload.recruiterContact?.notes || '').trim(),
      },
      personalNotes: String(payload.personalNotes || '').trim(),
      nextActionText: String(payload.nextActionText || '').trim(),
      nextActionDueAt: payload.nextActionDueAt ? new Date(payload.nextActionDueAt) : null,
    });

    logger.info(`[Applications] Created application ${app._id} (${companyName} — ${jobTitle}) for user ${userId}`);
    return app;
  }

  /**
   * Imports a recommended role/opportunity into tracked JobApplications cleanly.
   */
  async importFromRecommendation(userId, supabaseUserId, payload = {}) {
    const roleKey = String(payload.roleId || payload.jobTitle || '').trim();
    let matchedRole = roleKey ? findRole(roleKey) : null;
    if (!matchedRole && roleKey) {
      const normalizedSpace = roleKey.toLowerCase().replace(/_/g, ' ').trim();
      matchedRole =
        findRole(normalizedSpace) ||
        ROLES.find(
          (r) =>
            String(r.title || '').toLowerCase() === normalizedSpace ||
            String(r.role_id || '').toLowerCase() === roleKey.toLowerCase()
        ) ||
        null;
    }

    const jobTitle = String(payload.jobTitle || matchedRole?.title || '').trim();
    const companyName = String(payload.companyName || '').trim();

    if (!jobTitle) {
      throw ApiError.badRequest('A target role title from recommendations is required.');
    }
    if (!companyName) {
      throw ApiError.badRequest('Please specify the company or target organization name before saving this application.');
    }

    const descriptionSeed =
      String(payload.jobDescription || '').trim() ||
      (matchedRole
        ? `${matchedRole.title} (${matchedRole.track || 'Role Focus'}).\n\nSummary: ${matchedRole.description || ''}\nCore Skills: ${(matchedRole.skills || []).join(', ')}.`
        : '');

    return this.createApplication(userId, supabaseUserId, {
      companyName,
      jobTitle,
      jobDescription: descriptionSeed,
      jobLocation: payload.jobLocation || '',
      employmentType: payload.employmentType || 'full_time',
      sourceType: 'job_recommendation',
      sourceOpportunityKey: matchedRole?.role_id || roleKey,
      status: 'saved',
      statusNote: `Saved from recommended role opportunity: ${jobTitle}`,
      applicationDeadline: payload.applicationDeadline || null,
    });
  }

  async updateApplication(userId, supabaseUserId, applicationId, payload = {}) {
    const app = await this._findOwnedApplication(userId, applicationId);

    if (payload.companyName !== undefined) app.companyName = String(payload.companyName).trim();
    if (payload.jobTitle !== undefined) app.jobTitle = String(payload.jobTitle).trim();
    if (payload.jobDescription !== undefined) app.jobDescription = String(payload.jobDescription).trim().slice(0, 15000);
    if (payload.jobLocation !== undefined) app.jobLocation = String(payload.jobLocation).trim();
    if (payload.employmentType !== undefined) app.employmentType = payload.employmentType;
    if (payload.jobSourceUrl !== undefined) app.jobSourceUrl = validateOptionalUrl(payload.jobSourceUrl);
    if (payload.applicationDate !== undefined) {
      app.applicationDate = payload.applicationDate ? new Date(payload.applicationDate) : null;
    }
    if (payload.applicationDeadline !== undefined) {
      const nextDeadline = payload.applicationDeadline ? new Date(payload.applicationDeadline) : null;
      if (String(nextDeadline || '') !== String(app.applicationDeadline || '')) {
        app.deadlineReminderSentAt = null;
      }
      app.applicationDeadline = nextDeadline;
    }
    if (payload.expectedSalary !== undefined) app.expectedSalary = String(payload.expectedSalary).trim();
    if (payload.personalNotes !== undefined) app.personalNotes = String(payload.personalNotes).trim();
    if (payload.nextActionText !== undefined) app.nextActionText = String(payload.nextActionText).trim();
    if (payload.nextActionDueAt !== undefined) {
      app.nextActionDueAt = payload.nextActionDueAt ? new Date(payload.nextActionDueAt) : null;
    }
    if (payload.recruiterContact !== undefined) {
      app.recruiterContact = {
        name: String(payload.recruiterContact?.name || '').trim(),
        email: String(payload.recruiterContact?.email || '').trim(),
        phone: String(payload.recruiterContact?.phone || '').trim(),
        notes: String(payload.recruiterContact?.notes || '').trim(),
      };
    }

    if (payload.resumeVersionId !== undefined) {
      const resumeMeta = await this._resolveResumeSnapshot(supabaseUserId, payload.resumeVersionId);
      app.resumeVersionId = resumeMeta.resumeVersionId;
      app.resumeVersionNumber = resumeMeta.resumeVersionNumber;
      app.resumeLabel = resumeMeta.resumeLabel;
    }

    // Explicit manual status update (never automatic)
    if (payload.status !== undefined && payload.status !== app.status) {
      if (!APPLICATION_STATUSES.includes(payload.status)) {
        throw ApiError.badRequest('Invalid application status');
      }
      const prev = app.status;
      app.status = payload.status;
      if (payload.status === 'applied' && !app.applicationDate) {
        app.applicationDate = new Date();
      }
      app.statusHistory.push({
        previousStatus: prev,
        newStatus: payload.status,
        updatedAt: new Date(),
        note: String(payload.statusNote || '').trim() || `Moved from ${prev} to ${payload.status}`,
      });
    }

    await app.save();
    return app;
  }

  async updateStatus(userId, applicationId, { status, note = '' } = {}) {
    if (!APPLICATION_STATUSES.includes(status)) {
      throw ApiError.badRequest(`Status must be one of: ${APPLICATION_STATUSES.join(', ')}`);
    }
    const app = await this._findOwnedApplication(userId, applicationId);
    if (app.status === status && !note) {
      return app;
    }
    const prev = app.status;
    app.status = status;
    if (status === 'applied' && !app.applicationDate) {
      app.applicationDate = new Date();
    }
    app.statusHistory.push({
      previousStatus: prev,
      newStatus: status,
      updatedAt: new Date(),
      note: String(note || '').trim() || `Manually updated from ${prev.replace(/_/g, ' ')} to ${status.replace(/_/g, ' ')}`,
    });
    await app.save();
    return app;
  }

  async deleteApplication(userId, applicationId) {
    const app = await this._findOwnedApplication(userId, applicationId);
    await JobBlueprint.updateMany({ applicationId: app._id, userId }, { $set: { applicationId: null } }).catch(() => {});
    try {
      const InterviewDebrief = require('../models/InterviewDebrief');
      await InterviewDebrief.updateMany({ applicationId: app._id, userId }, { $set: { applicationId: null } }).catch(() => {});
    } catch {
      // ignore if model not created yet
    }
    await app.deleteOne();
    return { deleted: true, id: applicationId };
  }

  // ── Schedule & Reminder Items ─────────────────────────────

  async addScheduleItem(userId, applicationId, payload = {}) {
    const app = await this._findOwnedApplication(userId, applicationId);
    if (!payload.title || !payload.scheduledAt) {
      throw ApiError.badRequest('Schedule title and date/time are required.');
    }
    app.schedules.push({
      title: String(payload.title).trim(),
      scheduleType: payload.scheduleType || 'interview',
      scheduledAt: new Date(payload.scheduledAt),
      notes: String(payload.notes || '').trim(),
      reminderMinutesBefore: Number(payload.reminderMinutesBefore ?? 1440),
      reminderEnabled: payload.reminderEnabled !== false,
      completed: false,
    });
    await app.save();
    return app;
  }

  async toggleScheduleItem(userId, applicationId, scheduleId) {
    const app = await this._findOwnedApplication(userId, applicationId);
    const item = app.schedules.id(scheduleId);
    if (!item) throw ApiError.notFound('Schedule item not found');
    item.completed = !item.completed;
    await app.save();
    return app;
  }

  async deleteScheduleItem(userId, applicationId, scheduleId) {
    const app = await this._findOwnedApplication(userId, applicationId);
    const item = app.schedules.id(scheduleId);
    if (!item) throw ApiError.notFound('Schedule item not found');
    item.deleteOne();
    await app.save();
    return app;
  }

  // ── Preparation Checklist Items ───────────────────────────

  async addChecklistItem(userId, applicationId, { label } = {}) {
    const app = await this._findOwnedApplication(userId, applicationId);
    if (!label || String(label).trim().length < 2) {
      throw ApiError.badRequest('Checklist item label is required.');
    }
    app.checklist.push({
      label: String(label).trim(),
      completed: false,
      completedAt: null,
    });
    await app.save();
    return app;
  }

  async toggleChecklistItem(userId, applicationId, itemId) {
    const app = await this._findOwnedApplication(userId, applicationId);
    const item = app.checklist.id(itemId);
    if (!item) throw ApiError.notFound('Checklist item not found');
    item.completed = !item.completed;
    item.completedAt = item.completed ? new Date() : null;
    await app.save();
    return app;
  }

  async deleteChecklistItem(userId, applicationId, itemId) {
    const app = await this._findOwnedApplication(userId, applicationId);
    const item = app.checklist.id(itemId);
    if (!item) throw ApiError.notFound('Checklist item not found');
    item.deleteOne();
    await app.save();
    return app;
  }

  /**
   * "Prepare for This Opportunity" — Confirms job description on the application and
   * generates & links a tailored JobBlueprint using existing extraction + resume/skill-gap snapshots.
   */
  async prepareBlueprintForApplication(userId, supabaseUserId, applicationId, payload = {}) {
    const app = await this._findOwnedApplication(userId, applicationId);
    const confirmedText = String(payload.jobDescriptionText ?? app.jobDescription ?? '').trim();
    const targetRole = String(payload.targetRole || app.jobTitle || '').trim();
    const companyName = String(payload.companyName || app.companyName || '').trim();

    if (confirmedText.length < 30) {
      throw ApiError.badRequest(
        'Please provide and confirm at least 30 characters of the job description before generating preparation material.'
      );
    }

    if (payload.confirmDescription !== true) {
      throw ApiError.badRequest('Please review and confirm the job description before generating the blueprint.');
    }

    // Save confirmed JD text back to the application cleanly
    if (confirmedText !== app.jobDescription) {
      app.jobDescription = confirmedText;
    }

    const blueprint = await jobBlueprintService.createFromExtraction(userId, supabaseUserId, {
      sourceType: 'pasted_jd',
      targetRole,
      companyName,
      jobDescriptionText: confirmedText,
      applicationId: app._id,
    });

    app.linkedBlueprintId = blueprint._id;
    await app.save();

    return { application: app, blueprint };
  }
}

module.exports = new ApplicationService();
