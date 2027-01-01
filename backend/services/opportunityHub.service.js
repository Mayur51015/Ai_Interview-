const Opportunity = require('../models/Opportunity');
const SavedOpportunity = require('../models/SavedOpportunity');
const StudentOpportunityPreference = require('../models/StudentOpportunityPreference');
const JobApplication = require('../models/JobApplication');
const OpportunityNotification = require('../models/OpportunityNotification');
const Profile = require('../models/Profile');
const LearningPlan = require('../models/LearningPlan');
const ApiError = require('../utils/apiError');
const opportunitySyncService = require('./opportunitySync.service');
const opportunityMatchingService = require('./opportunityMatching.service');
const notificationService = require('./notification.service');
const {
  sanitizePlainText,
  validateManualExternalUrl,
  normalizeExternalRecord,
  normalizeSkillsList,
  normalizeStringArray,
} = require('./opportunityAdapters/baseAdapter');

function escapeRegex(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

class OpportunityHubService {
  async getOrCreatePreferences(mongoUserId) {
    const uid = String(mongoUserId);
    let pref = await StudentOpportunityPreference.findOne({ userId: uid }).lean();
    if (!pref) {
      const profile = await Profile.findOne({ userId: mongoUserId }).lean();
      pref = await StudentOpportunityPreference.create({
        userId: uid,
        preferredRoles: profile?.targetRole ? [profile.targetRole] : [],
        preferredTracks: profile?.careerTrack ? [profile.careerTrack] : [],
        desiredSkills: Array.isArray(profile?.skills) ? profile.skills.slice(0, 20) : [],
      });
      pref = pref.toObject();
    }
    return pref;
  }

  async updatePreferences(mongoUserId, payload = {}) {
    const uid = String(mongoUserId);
    const update = {};
    if (payload.preferredRoles !== undefined) update.preferredRoles = normalizeStringArray(payload.preferredRoles, 10, 120);
    if (payload.preferredTracks !== undefined) update.preferredTracks = normalizeStringArray(payload.preferredTracks, 5, 60);
    if (payload.preferredOpportunityTypes !== undefined) {
      const types = Array.isArray(payload.preferredOpportunityTypes)
        ? payload.preferredOpportunityTypes.filter((t) => ['job', 'internship'].includes(t))
        : [];
      update.preferredOpportunityTypes = types.length > 0 ? types : ['job', 'internship'];
    }
    if (payload.preferredLocations !== undefined) {
      update.preferredLocations = normalizeStringArray(payload.preferredLocations, 10, 100);
    }
    if (payload.workModes !== undefined) {
      update.workModes = Array.isArray(payload.workModes)
        ? payload.workModes.filter((w) => ['remote', 'hybrid', 'onsite', 'flexible'].includes(w))
        : [];
    }
    if (payload.preferredIndustries !== undefined) {
      update.preferredIndustries = normalizeStringArray(payload.preferredIndustries, 10, 100);
    }
    if (payload.desiredSkills !== undefined) {
      update.desiredSkills = normalizeSkillsList(payload.desiredSkills);
    }
    if (payload.preferredExperienceLevel !== undefined) {
      update.preferredExperienceLevel = ['fresher', 'entry', 'junior', 'mid', 'senior', 'any'].includes(
        payload.preferredExperienceLevel
      )
        ? payload.preferredExperienceLevel
        : 'any';
    }
    if (payload.internshipDurationMonths !== undefined) {
      update.internshipDurationMonths =
        payload.internshipDurationMonths === null || payload.internshipDurationMonths === ''
          ? null
          : Number(payload.internshipDurationMonths);
    }
    if (payload.graduationYear !== undefined) {
      update.graduationYear =
        payload.graduationYear === null || payload.graduationYear === '' ? null : Number(payload.graduationYear);
    }
    if (payload.highestEducation !== undefined) {
      update.highestEducation = sanitizePlainText(payload.highestEducation, 140);
    }
    if (payload.notificationPreferences && typeof payload.notificationPreferences === 'object') {
      const np = payload.notificationPreferences;
      const existing = await this.getOrCreatePreferences(uid);
      update.notificationPreferences = {
        enabled: np.enabled !== undefined ? Boolean(np.enabled) : existing.notificationPreferences.enabled,
        highMatchThreshold:
          np.highMatchThreshold !== undefined
            ? Math.min(100, Math.max(40, Number(np.highMatchThreshold) || 75))
            : existing.notificationPreferences.highMatchThreshold,
        notifyNewMatches:
          np.notifyNewMatches !== undefined
            ? Boolean(np.notifyNewMatches)
            : existing.notificationPreferences.notifyNewMatches,
        notifyDeadlineHours:
          np.notifyDeadlineHours !== undefined
            ? Math.min(336, Math.max(12, Number(np.notifyDeadlineHours) || 72))
            : existing.notificationPreferences.notifyDeadlineHours,
        frequency: ['immediate', 'daily'].includes(np.frequency)
          ? np.frequency
          : existing.notificationPreferences.frequency,
      };
    }

    const updated = await StudentOpportunityPreference.findOneAndUpdate(
      { userId: uid },
      { $set: update },
      { new: true, upsert: true }
    ).lean();
    return updated;
  }

  async listOpportunities(mongoUserId, query = {}) {
    await opportunitySyncService.expireOverdueListings().catch(() => {});

    const {
      feed = 'best_matches',
      search = '',
      opportunityType = '',
      workMode = '',
      sourceCategory = '',
      experienceLevel = '',
      location = '',
      skill = '',
      eligibilityStatus = '',
      minScore = 0,
      sort = 'match_desc',
      includeDismissed = false,
      page = 1,
      limit = 12,
    } = query;

    const uid = String(mongoUserId);
    const [pref, savedDocs, userApps] = await Promise.all([
      this.getOrCreatePreferences(uid),
      SavedOpportunity.find({ userId: uid }).lean(),
      JobApplication.find({ userId: mongoUserId, opportunityId: { $ne: null } })
        .select('opportunityId status')
        .lean(),
    ]);

    const savedMap = new Map(savedDocs.map((s) => [String(s.opportunityId), s]));
    const appliedMap = new Map(userApps.map((a) => [String(a.opportunityId), a]));

    const dismissedSet = new Set([
      ...(pref.dismissedOpportunityIds || []).map(String),
      ...(pref.notInterestedEntries || []).map((e) => String(e.opportunityId)),
    ]);

    // Saved tab returns explicitly saved opportunities (including expired history!)
    if (feed === 'saved') {
      const savedIds = savedDocs.map((s) => s.opportunityId);
      const savedOpps = await Opportunity.find({ _id: { $in: savedIds } }).lean();
      const { matchesMap } = await opportunityMatchingService.scoreOpportunitiesForUser(mongoUserId, savedOpps);

      const oppById = new Map(savedOpps.map((o) => [String(o._id), o]));
      let combined = savedDocs.map((saved) => {
        const opp = oppById.get(String(saved.opportunityId));
        const match = opp ? matchesMap.get(String(opp._id)) : null;
        return {
          ...(opp || {
            _id: saved.opportunityId,
            title: saved.snapshot?.title || 'Archived Listing',
            companyName: saved.snapshot?.companyName || 'Unknown',
            opportunityType: saved.snapshot?.opportunityType || 'job',
            sourceName: saved.snapshot?.sourceName || '',
            originalUrl: saved.snapshot?.originalUrl || '',
            status: 'unavailable',
          }),
          savedRecord: saved,
          isSaved: true,
          applicationRecord: appliedMap.get(String(saved.opportunityId)) || null,
          match: match || { overallScore: 0, eligibility: { status: 'eligible', checks: [] }, reasons: [] },
        };
      });

      if (search) {
        const q = search.toLowerCase();
        combined = combined.filter(
          (item) =>
            String(item.title).toLowerCase().includes(q) || String(item.companyName).toLowerCase().includes(q)
        );
      }

      if (sort === 'deadline_asc') {
        combined.sort((a, b) => {
          const da = a.applicationDeadline ? new Date(a.applicationDeadline).getTime() : Number.MAX_SAFE_INTEGER;
          const db = b.applicationDeadline ? new Date(b.applicationDeadline).getTime() : Number.MAX_SAFE_INTEGER;
          return da - db;
        });
      } else {
        combined.sort((a, b) => new Date(b.savedRecord.savedAt) - new Date(a.savedRecord.savedAt));
      }

      const pNum = Math.max(1, Number(page) || 1);
      const lNum = Math.min(50, Math.max(1, Number(limit) || 12));
      const summary = await this.getDashboardSummaryStats(mongoUserId, savedDocs.length);
      return {
        items: combined.slice((pNum - 1) * lNum, pNum * lNum),
        total: combined.length,
        page: pNum,
        limit: lNum,
        totalPages: Math.max(1, Math.ceil(combined.length / lNum)),
        summary,
      };
    }

    // Active verified listings query
    const mongoFilter = {
      status: 'active',
      verificationStatus: 'verified',
      isPrimaryDuplicate: { $ne: false },
    };

    if (search && String(search).trim()) {
      const rx = new RegExp(escapeRegex(String(search).trim()), 'i');
      mongoFilter.$or = [{ title: rx }, { companyName: rx }, { description: rx }, { requiredSkills: rx }, { location: rx }];
    }
    if (opportunityType && ['job', 'internship'].includes(opportunityType)) {
      mongoFilter.opportunityType = opportunityType;
    } else if (feed === 'jobs') {
      mongoFilter.opportunityType = 'job';
    } else if (feed === 'internships' || feed === 'matching_internships') {
      mongoFilter.opportunityType = 'internship';
    }

    if (workMode && ['remote', 'hybrid', 'onsite', 'flexible'].includes(workMode)) {
      mongoFilter.workMode = workMode;
    }
    if (sourceCategory && ['internal', 'external'].includes(sourceCategory)) {
      mongoFilter.sourceCategory = sourceCategory;
    }
    if (experienceLevel) {
      mongoFilter.experienceLevel = experienceLevel;
    } else if (feed === 'entry_level') {
      mongoFilter.experienceLevel = { $in: ['fresher', 'entry', 'junior'] };
    }
    if (location && String(location).trim()) {
      mongoFilter.location = new RegExp(escapeRegex(String(location).trim()), 'i');
    }
    if (skill && String(skill).trim()) {
      mongoFilter.$and = mongoFilter.$and || [];
      mongoFilter.$and.push({
        $or: [
          { requiredSkills: new RegExp(escapeRegex(String(skill).trim()), 'i') },
          { preferredSkills: new RegExp(escapeRegex(String(skill).trim()), 'i') },
        ],
      });
    }

    mongoFilter.$and = mongoFilter.$and || [];
    if (feed === 'manual_imports') {
      mongoFilter.$and.push({
        isPrivateUserSubmission: true,
        submittedByUserId: uid,
      });
    } else {
      mongoFilter.$and.push({
        $or: [
          { isPrivateUserSubmission: { $ne: true } },
          { isPrivateUserSubmission: true, submittedByUserId: uid },
        ],
      });
    }

    const now = Date.now();
    if (feed === 'recently_added') {
      const recentCutoff = new Date(now - 14 * 24 * 60 * 60 * 1000);
      mongoFilter.postedAt = { $gte: recentCutoff };
    } else if (feed === 'closing_soon') {
      const weekAhead = new Date(now + 10 * 24 * 60 * 60 * 1000);
      mongoFilter.applicationDeadline = { $gte: new Date(now), $lte: weekAhead };
    }

    // Fetch candidate set capped safely for deterministic multi-factor scoring & sorting
    const rawListings = await Opportunity.find(mongoFilter)
      .sort({ postedAt: -1 })
      .limit(250)
      .lean();

    const filteredListings = includeDismissed
      ? rawListings
      : rawListings.filter((o) => !dismissedSet.has(String(o._id)));

    const { matchesMap } = await opportunityMatchingService.scoreOpportunitiesForUser(
      mongoUserId,
      filteredListings
    );

    let enriched = filteredListings.map((opp) => {
      const idStr = String(opp._id);
      const match = matchesMap.get(idStr);
      const saved = savedMap.get(idStr) || null;
      const app = appliedMap.get(idStr) || null;
      return {
        ...opp,
        isSaved: Boolean(saved),
        savedRecord: saved,
        applicationRecord: app,
        match,
      };
    });

    if (feed === 'based_on_projects') {
      enriched = enriched.filter((item) => item.match?.factorScores?.projectRelevance?.score >= 35);
    } else if (feed === 'based_on_skills') {
      enriched = enriched.filter((item) => (item.match?.skillComparison?.matchedSkills?.length || 0) > 0);
    }

    const numericMinScore = Number(minScore) || 0;
    if (numericMinScore > 0) {
      enriched = enriched.filter((item) => (item.match?.overallScore || 0) >= numericMinScore);
    }
    if (eligibilityStatus) {
      enriched = enriched.filter((item) => item.match?.eligibility?.status === eligibilityStatus);
    }

    // Sort
    if (sort === 'newest' || feed === 'recently_added') {
      enriched.sort((a, b) => new Date(b.postedAt) - new Date(a.postedAt));
    } else if (sort === 'deadline_asc' || feed === 'closing_soon') {
      enriched.sort((a, b) => {
        const da = a.applicationDeadline ? new Date(a.applicationDeadline).getTime() : Number.MAX_SAFE_INTEGER;
        const db = b.applicationDeadline ? new Date(b.applicationDeadline).getTime() : Number.MAX_SAFE_INTEGER;
        return da - db;
      });
    } else {
      // match_desc: score DESC, internal/newest tiebreak
      enriched.sort((a, b) => {
        const diff = (b.match?.overallScore || 0) - (a.match?.overallScore || 0);
        if (diff !== 0) return diff;
        return new Date(b.postedAt) - new Date(a.postedAt);
      });
    }

    const pNum = Math.max(1, Number(page) || 1);
    const lNum = Math.min(50, Math.max(1, Number(limit) || 12));
    const paged = enriched.slice((pNum - 1) * lNum, pNum * lNum);
    const summary = await this.getDashboardSummaryStats(mongoUserId, savedDocs.length, enriched);

    return {
      items: paged,
      total: enriched.length,
      page: pNum,
      limit: lNum,
      totalPages: Math.max(1, Math.ceil(enriched.length / lNum)),
      summary,
      preferences: pref,
    };
  }

  async getDashboardSummaryStats(mongoUserId, savedCountOverride = null, scoredList = null) {
    const uid = String(mongoUserId);
    const now = new Date();
    const recentCutoff = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
    const closingCutoff = new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000);
    const baseFilter = {
      status: 'active',
      verificationStatus: 'verified',
      isPrimaryDuplicate: { $ne: false },
      $or: [
        { isPrivateUserSubmission: { $ne: true } },
        { isPrivateUserSubmission: true, submittedByUserId: uid },
      ],
    };

    const [totalActive, recentlyAddedCount, closingSoonCount, internalCount, externalCount, savedCount] =
      await Promise.all([
        Opportunity.countDocuments(baseFilter),
        Opportunity.countDocuments({ ...baseFilter, postedAt: { $gte: recentCutoff } }),
        Opportunity.countDocuments({ ...baseFilter, applicationDeadline: { $gte: now, $lte: closingCutoff } }),
        Opportunity.countDocuments({ ...baseFilter, sourceCategory: 'internal' }),
        Opportunity.countDocuments({ ...baseFilter, sourceCategory: 'external' }),
        savedCountOverride !== null
          ? Promise.resolve(savedCountOverride)
          : SavedOpportunity.countDocuments({ userId: uid }),
      ]);

    const highMatchCount = Array.isArray(scoredList)
      ? scoredList.filter((i) => (i.match?.overallScore || 0) >= 65).length
      : totalActive;

    return {
      totalActive,
      totalMatching: highMatchCount,
      savedCount,
      recentlyAddedCount,
      closingSoonCount,
      internalCount,
      externalCount,
    };
  }

  async getOpportunityDetail(mongoUserId, opportunityId) {
    await opportunitySyncService.expireOverdueListings().catch(() => {});
    const opp = await Opportunity.findById(opportunityId).lean();
    if (!opp) {
      throw ApiError.notFound('Opportunity not found');
    }
    if (opp.isPrivateUserSubmission && opp.submittedByUserId !== String(mongoUserId)) {
      throw ApiError.forbidden('You do not have permission to access this private external listing');
    }

    const uid = String(mongoUserId);
    const [saved, app, { evidence, matchesMap }, existingLearningPlans] = await Promise.all([
      SavedOpportunity.findOne({ userId: uid, opportunityId: opp._id }).lean(),
      JobApplication.findOne({ userId: mongoUserId, opportunityId: opp._id }).lean(),
      opportunityMatchingService.scoreOpportunitiesForUser(mongoUserId, [opp]),
      LearningPlan.find({ userId: mongoUserId }).select('skillName status progress').lean(),
    ]);

    const match = matchesMap.get(String(opp._id));
    return {
      opportunity: opp,
      match,
      isSaved: Boolean(saved),
      savedRecord: saved,
      applicationRecord: app,
      existingLearningSkills: existingLearningPlans.map((p) => p.skillName),
      profileCompletenessHints: {
        hasSkills: evidence.skillEvidence.size > 0,
        hasProjects: evidence.projects.length > 0,
        hasEducation: evidence.educationEntries.length > 0,
        hasExperienceYears: evidence.yearsOfExperience !== null,
        hasResume: evidence.hasResume,
      },
    };
  }

  async createManualExternalOpportunity(mongoUserId, payload = {}) {
    await opportunitySyncService.ensureOpportunityIndexes();
    const uid = String(mongoUserId);
    const sourcePlatform = sanitizePlainText(payload.sourcePlatform || 'Company Career Site', 80) || 'Company Career Site';
    const urlCheck = validateManualExternalUrl(payload.originalUrl, sourcePlatform);
    if (!urlCheck.valid) {
      throw ApiError.badRequest(urlCheck.reason || 'Invalid or disallowed external opportunity URL');
    }

    const normResult = normalizeExternalRecord(
      {
        title: payload.title,
        companyName: payload.companyName,
        description: payload.description,
        location: payload.location || 'Unspecified',
        workMode: payload.workMode || 'unspecified',
        opportunityType: payload.opportunityType || 'job',
        requiredSkills: payload.requiredSkills || [],
        applicationDeadline: payload.applicationDeadline || null,
        url: urlCheck.url,
        originalUrl: urlCheck.url,
        applicationUrl: urlCheck.url,
        experienceLevel: payload.experienceLevel || 'unspecified',
        sourcePlatform,
      },
      {
        sourceCategory: 'external',
        sourceType: 'student_manual_external',
        sourcePlatform,
        importMethod: 'student_manual_import',
        dataOrigin: 'student_submitted',
        isPrivateUserSubmission: true,
        submittedByUserId: uid,
        licenseReference: 'Student-submitted external reference (unverified)',
        sourceName: `${sourcePlatform} (User Submitted)`,
      }
    );

    if (!normResult.valid) {
      throw ApiError.badRequest(normResult.errors.join('; '));
    }

    // Check duplicate for THIS user's private manual imports
    const existingPrivate = await Opportunity.findOne({
      isPrivateUserSubmission: true,
      submittedByUserId: uid,
      canonicalUrl: normResult.normalized.canonicalUrl,
    });
    if (existingPrivate) {
      throw ApiError.conflict('You have already imported this external opportunity URL.');
    }

    const created = await Opportunity.create({
      ...normResult.normalized,
      sourceAttributions: [
        {
          sourceId: null,
          sourceName: `${sourcePlatform} (User Submitted)`,
          sourceType: 'student_manual_external',
          sourceExternalId: normResult.normalized.canonicalUrl || '',
          url: urlCheck.url,
          lastSeenAt: new Date(),
        },
      ],
    });

    if (payload.saveBookmark !== false) {
      await this.saveOpportunity(mongoUserId, created._id, {
        intention: 'interested',
        notes: sanitizePlainText(payload.notes || '', 1500),
      }).catch(() => {});
    }

    const detail = await this.getOpportunityDetail(mongoUserId, created._id);
    return detail;
  }

  async deleteManualExternalOpportunity(mongoUserId, opportunityId) {
    const uid = String(mongoUserId);
    const opp = await Opportunity.findById(opportunityId);
    if (!opp) throw ApiError.notFound('Opportunity not found');
    if (!opp.isPrivateUserSubmission || opp.submittedByUserId !== uid) {
      throw ApiError.forbidden('You can only delete your own manually submitted external opportunities');
    }
    await Promise.all([
      Opportunity.deleteOne({ _id: opp._id }),
      SavedOpportunity.deleteMany({ opportunityId: opp._id }),
      // Clean match cache for this deleted record
      require('../models/OpportunityMatch').deleteMany({ opportunityId: opp._id }),
    ]);
    return { deleted: true };
  }

  async saveOpportunity(mongoUserId, opportunityId, { notes = '', intention = 'interested' } = {}) {
    const opp = await Opportunity.findById(opportunityId).lean();
    if (!opp) {
      throw ApiError.notFound('Opportunity not found');
    }
    if (opp.isPrivateUserSubmission && opp.submittedByUserId !== String(mongoUserId)) {
      throw ApiError.forbidden('You do not have permission to save this private opportunity');
    }
    const uid = String(mongoUserId);
    const record = await SavedOpportunity.findOneAndUpdate(
      { userId: uid, opportunityId: opp._id },
      {
        $set: {
          notes: sanitizePlainText(notes, 1500),
          intention: ['interested', 'preparing', 'applying_soon', 'applied'].includes(intention)
            ? intention
            : 'interested',
          snapshot: {
            title: opp.title,
            companyName: opp.companyName,
            opportunityType: opp.opportunityType,
            sourceName: opp.sourceName,
            originalUrl: opp.originalUrl,
          },
        },
        $setOnInsert: { savedAt: new Date() },
      },
      { new: true, upsert: true }
    ).lean();
    return record;
  }

  async updateSavedOpportunity(mongoUserId, opportunityId, payload = {}) {
    const uid = String(mongoUserId);
    const update = {};
    if (payload.notes !== undefined) update.notes = sanitizePlainText(payload.notes, 1500);
    if (payload.intention !== undefined) {
      if (!['interested', 'preparing', 'applying_soon', 'applied'].includes(payload.intention)) {
        throw ApiError.badRequest('Invalid saved opportunity intention');
      }
      update.intention = payload.intention;
    }
    const updated = await SavedOpportunity.findOneAndUpdate(
      { userId: uid, opportunityId },
      { $set: update },
      { new: true }
    ).lean();
    if (!updated) throw ApiError.notFound('Saved opportunity record not found');
    return updated;
  }

  async removeSavedOpportunity(mongoUserId, opportunityId) {
    const res = await SavedOpportunity.deleteOne({ userId: String(mongoUserId), opportunityId });
    if (!res.deletedCount) throw ApiError.notFound('Saved opportunity record not found');
    return { deleted: true };
  }

  async recordFeedback(mongoUserId, opportunityId, { action, reason = '' }) {
    const opp = await Opportunity.findById(opportunityId).lean();
    if (!opp) throw ApiError.notFound('Opportunity not found');
    const uid = String(mongoUserId);
    await this.getOrCreatePreferences(uid);

    if (action === 'dismiss') {
      await StudentOpportunityPreference.updateOne(
        { userId: uid },
        { $addToSet: { dismissedOpportunityIds: opp._id } }
      );
    } else if (action === 'not_interested') {
      await StudentOpportunityPreference.updateOne(
        { userId: uid },
        {
          $pull: { notInterestedEntries: { opportunityId: opp._id } },
        }
      );
      await StudentOpportunityPreference.updateOne(
        { userId: uid },
        {
          $push: {
            notInterestedEntries: {
              opportunityId: opp._id,
              reason: sanitizePlainText(reason, 200),
              recordedAt: new Date(),
            },
          },
        }
      );
    } else if (action === 'restore') {
      await StudentOpportunityPreference.updateOne(
        { userId: uid },
        {
          $pull: {
            dismissedOpportunityIds: opp._id,
            notInterestedEntries: { opportunityId: opp._id },
          },
        }
      );
    } else {
      throw ApiError.badRequest('Feedback action must be dismiss, not_interested, or restore');
    }

    return { updated: true, action };
  }

  async applyToInternalOpportunity(userContext, opportunityId, { notes = '', resumeVersionLabel = '', trackExternalOnly = false } = {}) {
    const opp = await Opportunity.findById(opportunityId);
    if (!opp) throw ApiError.notFound('Opportunity not found');
    if (opp.isPrivateUserSubmission && opp.submittedByUserId !== String(userContext._id)) {
      throw ApiError.forbidden('You do not have permission to access this private opportunity');
    }
    if (opp.status !== 'active') {
      throw ApiError.badRequest(`Cannot apply: opportunity status is ${opp.status}`);
    }

    // For external listings, MaVi NEVER claims to submit to the external employer.
    // The candidate can optionally log it in their Career Application Control Center when explicitly requested.
    if (opp.sourceCategory === 'external') {
      if (!trackExternalOnly) {
        return {
          applyMethod: 'external_link',
          submittedOnMavi: false,
          externalUrl: opp.applicationUrl || opp.originalUrl,
          sourceName: opp.sourceName,
          attributionNotice: `External opportunity hosted on ${opp.sourceName}. Open the original listing to apply directly.`,
        };
      }
    }

    const existing = await JobApplication.findOne({
      userId: userContext._id,
      opportunityId: opp._id,
    });
    if (existing) {
      return {
        alreadyApplied: true,
        submittedOnMavi: opp.sourceCategory === 'internal',
        application: existing,
      };
    }

    const sourceType = opp.sourceCategory === 'internal' ? 'internal_opportunity' : 'external_opportunity';
    const initialStatus = opp.sourceCategory === 'internal' ? 'applied' : 'preparing';
    const appDoc = await JobApplication.create({
      userId: userContext._id,
      companyName: opp.companyName,
      jobTitle: opp.title,
      jobDescription: opp.description,
      jobLocation: opp.location,
      employmentType: opp.opportunityType === 'internship' ? 'internship' : 'full_time',
      jobSourceUrl: opp.applicationUrl || opp.originalUrl || '',
      applicationDate: opp.sourceCategory === 'internal' ? new Date() : null,
      applicationDeadline: opp.applicationDeadline || null,
      status: initialStatus,
      resumeLabel: sanitizePlainText(resumeVersionLabel, 140),
      personalNotes: sanitizePlainText(notes, 2000),
      sourceType,
      opportunityId: opp._id,
      sourceOpportunityKey: String(opp._id),
      statusHistory: [
        {
          previousStatus: null,
          newStatus: initialStatus,
          updatedAt: new Date(),
          note:
            opp.sourceCategory === 'internal'
              ? `Submitted via MaVi Unified Opportunity Hub (${opp.sourceName})`
              : `Tracked from external listing (${opp.sourceName}) — submit directly on original source URL`,
        },
      ],
    });

    // Update SavedOpportunity link if saved
    await SavedOpportunity.updateOne(
      { userId: String(userContext._id), opportunityId: opp._id },
      { $set: { linkedApplicationId: appDoc._id, intention: opp.sourceCategory === 'internal' ? 'applied' : 'applying_soon' } }
    ).catch(() => {});

    // Notify recruiter on genuine internal MaVi applications (deduplicated)
    if (opp.sourceCategory === 'internal' && opp.recruiterSupabaseId) {
      try {
        const existingNotif = await OpportunityNotification.findOne({
          userId: opp.recruiterSupabaseId,
          opportunityId: opp._id,
          notificationType: 'internal_application_submitted',
          bucketKey: String(userContext._id),
        }).lean();

        if (!existingNotif) {
          const notif = await notificationService.createNotification({
            userId: opp.recruiterSupabaseId,
            type: 'internal_application_received',
            title: `New Candidate Application: ${opp.title}`,
            message: `${userContext.email} applied to your internal listing "${opp.title}" at ${opp.companyName}.`,
            link: '/recruiter/opportunities',
            metadata: { opportunityId: String(opp._id), applicationId: String(appDoc._id) },
          });
          await OpportunityNotification.create({
            userId: opp.recruiterSupabaseId,
            opportunityId: opp._id,
            notificationType: 'internal_application_submitted',
            bucketKey: String(userContext._id),
            title: notif.title,
            message: notif.message,
          });
        }
      } catch {
        // Non-blocking notification
      }
    }

    return {
      alreadyApplied: false,
      submittedOnMavi: opp.sourceCategory === 'internal',
      application: appDoc,
    };
  }
}

module.exports = new OpportunityHubService();
module.exports.OpportunityHubService = OpportunityHubService;
