const Opportunity = require('../models/Opportunity');
const StudentOpportunityPreference = require('../models/StudentOpportunityPreference');
const SavedOpportunity = require('../models/SavedOpportunity');
const OpportunityNotification = require('../models/OpportunityNotification');
const User = require('../models/User');
const UserSettings = require('../models/UserSettings');
const notificationService = require('./notification.service');
const opportunityMatchingService = require('./opportunityMatching.service');
const logger = require('../utils/logger');

class OpportunityAlertService {
  async resolveCandidateMessagingMeta(mongoUserId) {
    const [user, settings] = await Promise.all([
      User.findById(mongoUserId).select('supabaseId').lean(),
      UserSettings.findOne({ userId: mongoUserId }).select('preferences.timezone').lean(),
    ]);
    let supabaseId = user?.supabaseId || null;
    if (!supabaseId) {
      try {
        const mysqlService = require('./mysql.service');
        const row = await mysqlService.queryOne('SELECT id FROM users WHERE mongo_user_id = ? LIMIT 1', [
          String(mongoUserId),
        ]);
        if (row?.id) supabaseId = row.id;
      } catch {
        // Non-fatal fallback
      }
    }
    return {
      supabaseId,
      timezone: settings?.preferences?.timezone || 'UTC',
    };
  }

  formatDateTz(date, timezone = 'UTC') {
    try {
      return new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: timezone,
      }).format(new Date(date));
    } catch {
      return new Date(date).toISOString().slice(0, 16);
    }
  }

  async dispatchDeduplicatedAlert({
    mongoUserId,
    supabaseId,
    opportunityId,
    notificationType,
    bucketKey,
    title,
    message,
    link,
    originalUrl = '',
    sourceName = '',
  }) {
    if (!supabaseId) return false;
    try {
      await OpportunityNotification.create({
        userId: String(mongoUserId),
        opportunityId,
        notificationType,
        bucketKey,
        title,
        message,
      });
    } catch (err) {
      if (err.code === 11000) {
        return false; // Strictly deduplicated per (user, opportunity, type, bucket)
      }
      throw err;
    }

    try {
      const created = await notificationService.createNotification({
        userId: supabaseId,
        type: notificationType === 'deadline_reminder' ? 'opportunity_deadline' : 'opportunity_match',
        title,
        message,
        link: link || `/opportunities/${opportunityId}`,
        metadata: {
          opportunityId: String(opportunityId),
          notificationType,
          bucketKey,
          originalUrl,
          sourceName,
        },
      });
      await OpportunityNotification.updateOne(
        { userId: String(mongoUserId), opportunityId, notificationType, bucketKey },
        { $set: { mysqlNotificationId: null, sentAt: created.createdAt || new Date() } }
      ).catch(() => {});
      return true;
    } catch (err) {
      logger.warn(`Opportunity notification dispatch skipped for ${supabaseId}: ${err.message}`);
      return false;
    }
  }

  async notifyEligibleStudentsForNewOpportunities(newOpportunityIds = []) {
    if (!Array.isArray(newOpportunityIds) || newOpportunityIds.length === 0) {
      return { checkedUsers: 0, sentCount: 0 };
    }
    const newOpps = await Opportunity.find({
      _id: { $in: newOpportunityIds },
      status: 'active',
      verificationStatus: 'verified',
      isPrivateUserSubmission: { $ne: true },
    }).lean();
    if (newOpps.length === 0) return { checkedUsers: 0, sentCount: 0 };

    const oppTypes = Array.from(new Set(newOpps.map((o) => o.opportunityType)));
    const prefsList = await StudentOpportunityPreference.find({
      'notificationPreferences.enabled': true,
      'notificationPreferences.notifyNewMatches': true,
      $or: [
        { preferredOpportunityTypes: { $size: 0 } },
        { preferredOpportunityTypes: { $in: oppTypes } },
      ],
    })
      .limit(200)
      .lean();

    let sentCount = 0;
    for (const pref of prefsList) {
      const mongoUserId = pref.userId;
      const { supabaseId } = await this.resolveCandidateMessagingMeta(mongoUserId);
      if (!supabaseId) continue;

      const threshold = Number(pref.notificationPreferences?.highMatchThreshold) || 75;
      const dismissedIds = new Set([
        ...(pref.dismissedOpportunityIds || []).map(String),
        ...(pref.notInterestedEntries || []).map((e) => String(e.opportunityId)),
      ]);

      const { matchesMap } = await opportunityMatchingService.scoreOpportunitiesForUser(mongoUserId, newOpps);
      for (const opp of newOpps) {
        const idStr = String(opp._id);
        if (dismissedIds.has(idStr)) continue;
        const match = matchesMap.get(idStr);
        if (!match) continue;
        if (match.overallScore >= threshold && match.eligibility?.status !== 'not_eligible') {
          const reasonSummary = (match.reasons || []).slice(0, 2).join('; ');
          const sourceLabel = opp.sourcePlatform || opp.sourceName || 'Verified Source';
          const sent = await this.dispatchDeduplicatedAlert({
            mongoUserId,
            supabaseId,
            opportunityId: opp._id,
            notificationType: opp.sourceCategory === 'internal' ? 'new_role_alert' : 'high_match',
            bucketKey: 'initial_match',
            title: `${match.overallScore}% Match: ${opp.title} — ${opp.companyName}`,
            message: `${opp.companyName} (${sourceLabel}): ${reasonSummary}. Apply via ${opp.originalUrl || 'MaVi Hub'}.`,
            link: `/opportunities/${opp._id}`,
            originalUrl: opp.originalUrl || opp.applicationUrl || '',
            sourceName: sourceLabel,
          });
          if (sent) sentCount += 1;
        }
      }
    }

    return { checkedUsers: prefsList.length, sentCount };
  }

  async processAlerts(scopeMongoUserId = null) {
    const prefQuery = {
      'notificationPreferences.enabled': true,
    };
    if (scopeMongoUserId) {
      prefQuery.userId = String(scopeMongoUserId);
    }

    const prefsList = await StudentOpportunityPreference.find(prefQuery).limit(100).lean();
    if (prefsList.length === 0) return { checkedUsers: 0, sentCount: 0 };

    const activeOpportunities = await Opportunity.find({
      status: 'active',
      verificationStatus: 'verified',
      isPrimaryDuplicate: { $ne: false },
    })
      .sort({ postedAt: -1 })
      .limit(50)
      .lean();

    if (activeOpportunities.length === 0) return { checkedUsers: prefsList.length, sentCount: 0 };

    let sentCount = 0;
    const nowMs = Date.now();

    for (const pref of prefsList) {
      const mongoUserId = pref.userId;
      const { supabaseId, timezone } = await this.resolveCandidateMessagingMeta(mongoUserId);
      if (!supabaseId) continue;

      const np = pref.notificationPreferences || {};
      const threshold = Number(np.highMatchThreshold) || 75;
      const deadlineHours = Number(np.notifyDeadlineHours) || 72;

      const [{ matchesMap }, savedList] = await Promise.all([
        opportunityMatchingService.scoreOpportunitiesForUser(mongoUserId, activeOpportunities),
        SavedOpportunity.find({ userId: mongoUserId }).select('opportunityId').lean(),
      ]);

      const savedIds = new Set(savedList.map((s) => String(s.opportunityId)));
      const dismissedIds = new Set([
        ...(pref.dismissedOpportunityIds || []).map(String),
        ...(pref.notInterestedEntries || []).map((e) => String(e.opportunityId)),
      ]);

      // 1. High-match new role alerts (respects notifyNewMatches opt-in & private ownership)
      if (np.notifyNewMatches !== false) {
        let userNewAlerts = 0;
        for (const opp of activeOpportunities) {
          if (userNewAlerts >= 3) break;
          if (opp.isPrivateUserSubmission && opp.submittedByUserId !== mongoUserId) continue;
          const idStr = String(opp._id);
          if (dismissedIds.has(idStr)) continue;
          const match = matchesMap.get(idStr);
          if (!match) continue;
          if (match.overallScore >= threshold && match.eligibility?.status !== 'not_eligible') {
            const reasonSummary = (match.reasons || []).slice(0, 2).join('; ');
            const sent = await this.dispatchDeduplicatedAlert({
              mongoUserId,
              supabaseId,
              opportunityId: opp._id,
              notificationType: opp.sourceCategory === 'internal' ? 'new_role_alert' : 'high_match',
              bucketKey: 'initial_match',
              title: `${match.overallScore}% Match: ${opp.title} — ${opp.companyName}`,
              message: `${opp.companyName} (${opp.sourcePlatform || opp.sourceName}): ${reasonSummary}.`,
              link: `/opportunities/${opp._id}`,
              originalUrl: opp.originalUrl || opp.applicationUrl || '',
              sourceName: opp.sourcePlatform || opp.sourceName || '',
            });
            if (sent) {
              sentCount += 1;
              userNewAlerts += 1;
            }
          }
        }
      }

      // 2. Saved opportunity deadline reminders
      for (const opp of activeOpportunities) {
        if (opp.isPrivateUserSubmission && opp.submittedByUserId !== mongoUserId) continue;
        const idStr = String(opp._id);
        if (!savedIds.has(idStr) || !opp.applicationDeadline) continue;
        const diffHours = (new Date(opp.applicationDeadline).getTime() - nowMs) / (1000 * 60 * 60);
        if (diffHours > 0 && diffHours <= deadlineHours) {
          const bucketKey = diffHours <= 24 ? '24h' : `${deadlineHours}h`;
          const sent = await this.dispatchDeduplicatedAlert({
            mongoUserId,
            supabaseId,
            opportunityId: opp._id,
            notificationType: 'deadline_reminder',
            bucketKey,
            title: `Deadline Approaching: ${opp.title}`,
            message: `Saved opportunity at ${opp.companyName} (${opp.sourcePlatform || opp.sourceName}) closes on ${this.formatDateTz(opp.applicationDeadline, timezone)} (${timezone}).`,
            link: `/opportunities/${opp._id}`,
            originalUrl: opp.originalUrl || opp.applicationUrl || '',
            sourceName: opp.sourcePlatform || opp.sourceName || '',
          });
          if (sent) sentCount += 1;
        }
      }
    }

    return { checkedUsers: prefsList.length, sentCount };
  }
}

module.exports = new OpportunityAlertService();
module.exports.OpportunityAlertService = OpportunityAlertService;
