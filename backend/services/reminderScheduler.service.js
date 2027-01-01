const mongoose = require('mongoose');
const JobApplication = require('../models/JobApplication');
const User = require('../models/User');
const UserSettings = require('../models/UserSettings');
const notificationService = require('./notification.service');
const logger = require('../utils/logger');

function formatDateInTimezone(dateVal, timezone = 'UTC') {
  if (!dateVal) return '';
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: timezone || 'UTC',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(dateVal));
  } catch {
    return new Date(dateVal).toISOString();
  }
}

class ReminderSchedulerService {
  constructor() {
    this._timer = null;
    this._running = false;
  }

  /**
   * Resolves a user's Supabase UUID, timezone preference, and reminder opt-in flag.
   */
  async _getUserNotificationPrefs(mongoUserId) {
    const [userDoc, settingsDoc] = await Promise.all([
      User.findById(mongoUserId).select('supabaseId').lean(),
      UserSettings.findOne({ userId: mongoUserId }).select('preferences.timezone notifications.inAppInterviewReminders').lean(),
    ]);

    return {
      supabaseId: userDoc?.supabaseId ? String(userDoc.supabaseId) : null,
      timezone: settingsDoc?.preferences?.timezone || 'UTC',
      enabled: settingsDoc?.notifications?.inAppInterviewReminders !== false,
    };
  }

  /**
   * Runs one sweep across due application deadlines, scheduled events/follow-ups,
   * and spaced learning review stages. Idempotently sets reminderSentAt to avoid duplicates.
   * Can optionally be scoped to a single userId.
   */
  async processDueReminders(scopeUserId = null) {
    if (this._running && !scopeUserId) return { checked: 0, sent: 0 };
    if (mongoose.connection.readyState !== 1) return { checked: 0, sent: 0 };

    if (!scopeUserId) this._running = true;
    const now = new Date();
    const lookahead24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    let sentCount = 0;
    const prefsCache = new Map();

    const getPrefs = async (uid) => {
      const key = String(uid);
      if (prefsCache.has(key)) return prefsCache.get(key);
      const p = await this._getUserNotificationPrefs(uid);
      prefsCache.set(key, p);
      return p;
    };

    try {
      // 1. Application Deadlines & Schedule Reminders
      const appQuery = {
        status: { $nin: ['rejected', 'withdrawn', 'offer_received'] },
        ...(scopeUserId ? { userId: scopeUserId } : {}),
        $or: [
          {
            applicationDeadline: { $gte: now, $lte: lookahead24h },
            deadlineReminderSentAt: null,
          },
          {
            schedules: {
              $elemMatch: {
                reminderEnabled: true,
                completed: false,
                reminderSentAt: null,
                scheduledAt: { $gte: new Date(now.getTime() - 60 * 60 * 1000) },
              },
            },
          },
        ],
      };

      const dueApps = await JobApplication.find(appQuery).limit(100);
      for (const app of dueApps) {
        const prefs = await getPrefs(app.userId);
        if (!prefs.supabaseId || !prefs.enabled) continue;

        let changed = false;

        // Deadline within next 24h
        if (
          app.applicationDeadline &&
          !app.deadlineReminderSentAt &&
          app.applicationDeadline >= now &&
          app.applicationDeadline <= lookahead24h
        ) {
          const formatted = formatDateInTimezone(app.applicationDeadline, prefs.timezone);
          await notificationService
            .createNotification({
              userId: prefs.supabaseId,
              type: 'application_deadline_reminder',
              title: `Application Deadline Upcoming: ${app.companyName}`,
              message: `Your deadline for ${app.jobTitle} at ${app.companyName} is scheduled for ${formatted} (${prefs.timezone}).`,
              link: `/applications/${app._id}`,
              metadata: { applicationId: app._id.toString() },
            })
            .catch(() => {});
          app.deadlineReminderSentAt = now;
          changed = true;
          sentCount += 1;
        }

        // Individual interview / assessment / followup / prep task schedule reminders
        for (const sch of app.schedules || []) {
          if (!sch.reminderEnabled || sch.completed || sch.reminderSentAt || !sch.scheduledAt) continue;
          const leadMs = Math.max(0, Number(sch.reminderMinutesBefore ?? 1440)) * 60 * 1000;
          const triggerAt = new Date(new Date(sch.scheduledAt).getTime() - leadMs);
          if (now >= triggerAt) {
            const formatted = formatDateInTimezone(sch.scheduledAt, prefs.timezone);
            await notificationService
              .createNotification({
                userId: prefs.supabaseId,
                type: 'application_schedule_reminder',
                title: `Upcoming ${sch.scheduleType.replace('_', ' ')}: ${app.companyName}`,
                message: `${sch.title} for ${app.jobTitle} at ${app.companyName} is scheduled for ${formatted} (${prefs.timezone}).`,
                link: `/applications/${app._id}`,
                metadata: { applicationId: app._id.toString(), scheduleId: sch._id.toString() },
              })
              .catch(() => {});
            sch.reminderSentAt = now;
            changed = true;
            sentCount += 1;
          }
        }

        if (changed) {
          await app.save().catch(() => {});
        }
      }

      // 2. Spaced Review Reminders on LearningPlans (lazy-loaded so Module 1 runs independently before Phase 4)
      let LearningPlan = null;
      try {
        LearningPlan = require('../models/LearningPlan');
      } catch {
        LearningPlan = null;
      }

      if (LearningPlan) {
        const duePlans = await LearningPlan.find({
          status: 'active',
          ...(scopeUserId ? { userId: scopeUserId } : {}),
          'spacedReview.stages': {
            $elemMatch: {
              status: { $in: ['pending', 'due'] },
              reminderSentAt: null,
              dueAt: { $lte: lookahead24h },
            },
          },
        }).limit(100);

        for (const plan of duePlans) {
          const prefs = await getPrefs(plan.userId);
          if (!prefs.supabaseId || !prefs.enabled) continue;

          let changed = false;
          for (const st of plan.spacedReview?.stages || []) {
            if (
              ['pending', 'due'].includes(st.status) &&
              !st.reminderSentAt &&
              st.dueAt &&
              new Date(st.dueAt) <= now
            ) {
              const formatted = formatDateInTimezone(st.dueAt, prefs.timezone);
              await notificationService
                .createNotification({
                  userId: prefs.supabaseId,
                  type: 'learning_spaced_review_due',
                  title: `Spaced Review Due: ${plan.skillName}`,
                  message: `${st.label} for ${plan.skillName} is ready for review (scheduled ${formatted} ${prefs.timezone}).`,
                  link: `/learning?planId=${plan._id}`,
                  metadata: { planId: plan._id.toString(), stageKey: st.stageKey },
                })
                .catch(() => {});
              st.reminderSentAt = now;
              if (st.status === 'pending') st.status = 'due';
              changed = true;
              sentCount += 1;
            }
          }
          if (changed) {
            await plan.save().catch(() => {});
          }
        }
      }

      try {
        const opportunityAlertService = require('./opportunityAlert.service');
        const oppAlerts = await opportunityAlertService.processAlerts(scopeUserId);
        sentCount += oppAlerts.sentCount || 0;
      } catch (oppErr) {
        logger.warn(`Opportunity alert sweep skipped: ${oppErr.message}`);
      }

      return { checked: dueApps.length, sent: sentCount };
    } catch (err) {
      logger.warn(`[ReminderScheduler] Sweep warning: ${err.message}`);
      return { checked: 0, sent: sentCount };
    } finally {
      if (!scopeUserId) this._running = false;
    }
  }

  start(intervalMs = 60000) {
    if (this._timer) return;
    this._timer = setInterval(() => {
      this.processDueReminders().catch(() => {});
    }, intervalMs);
    if (typeof this._timer.unref === 'function') {
      this._timer.unref();
    }
    logger.info(`[ReminderScheduler] Active (interval: ${Math.round(intervalMs / 1000)}s)`);
  }

  stop() {
    if (this._timer) {
      clearInterval(this._timer);
      this._timer = null;
    }
  }
}

module.exports = new ReminderSchedulerService();
