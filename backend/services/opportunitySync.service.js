const crypto = require('crypto');
const Opportunity = require('../models/Opportunity');
const OpportunitySource = require('../models/OpportunitySource');
const OpportunitySyncLog = require('../models/OpportunitySyncLog');
const OpportunitySyncLock = require('../models/OpportunitySyncLock');
const JobApplication = require('../models/JobApplication');
const mysqlService = require('./mysql.service');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');
const { getAdapter } = require('./opportunityAdapters');
const {
  sanitizePlainText,
  normalizeCompanyName,
  normalizeTitle,
  normalizeLocation,
  buildDedupeFingerprint,
  computeTokenJaccard,
  normalizeSkillsList,
  normalizeStringArray,
  normalizeOpportunityType,
  normalizeWorkMode,
  normalizeExperienceLevel,
  inferCanonicalRole,
  normalizeCompensation,
  normalizeExternalRecord,
} = require('./opportunityAdapters/baseAdapter');

class OpportunitySyncService {
  constructor() {
    this._indexesEnsured = false;
    this.instanceId = crypto.randomUUID();
  }

  async acquireDistributedLock(lockKey, ownerId = this.instanceId, ttlMs = 120000) {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + ttlMs);
    try {
      const lockDoc = await OpportunitySyncLock.findOneAndUpdate(
        {
          lockKey,
          $or: [{ expiresAt: { $lte: now } }, { ownerId }],
        },
        {
          $set: { ownerId, lockedAt: now, expiresAt },
        },
        { upsert: true, new: true }
      );
      return Boolean(lockDoc && lockDoc.ownerId === ownerId);
    } catch (err) {
      if (err.code === 11000) return false;
      throw err;
    }
  }

  async releaseDistributedLock(lockKey, ownerId = this.instanceId) {
    await OpportunitySyncLock.deleteOne({ lockKey, ownerId }).catch(() => {});
  }

  async ensureOpportunityIndexes() {
    if (this._indexesEnsured) return;
    try {
      const indexes = await Opportunity.collection.indexes();
      const oldCanonIdx = indexes.find(
        (idx) => idx.name === 'canonicalUrl_1' && !idx.partialFilterExpression?.isPrivateUserSubmission
      );
      if (oldCanonIdx) {
        await Opportunity.collection.dropIndex('canonicalUrl_1').catch(() => {});
      }
      await Opportunity.syncIndexes().catch(() => {});
      this._indexesEnsured = true;
    } catch {
      // Non-fatal during disconnected unit checks
    }
  }

  async seedDefaultProviderRegistry() {
    const defaults = [
      {
        name: 'LinkedIn (Manual Link Supported / Partner API Restricted)',
        providerKey: 'linkedin-official',
        providerPlatform: 'LinkedIn',
        adapterType: 'linkedin_partner',
        integrationMode: 'manual_link_only',
        authorizationStatus: 'partner_approval_required',
        apiConfigurationStatus: 'manual_only',
        connectionStatus: 'partner_approval_required',
        enabled: true,
        autoSyncEnabled: false,
        dataUsagePermissions: {
          allowedToFetch: false,
          allowedToStore: false,
          allowedToDisplay: false,
          termsNotes:
            'LinkedIn official Job Posting API is restricted to vetted Talent Solutions/ATS syndication partners. Unauthorized scraping and login automation are prohibited. Manual external URL submission is supported.',
        },
        notes: 'No public read API. Students may import specific LinkedIn job URLs manually via Add External Opportunity.',
      },
      {
        name: 'Unstop (Manual Link Supported / Enterprise Partnership Required)',
        providerKey: 'unstop-official',
        providerPlatform: 'Unstop',
        adapterType: 'unstop_partner',
        integrationMode: 'manual_link_only',
        authorizationStatus: 'partner_approval_required',
        apiConfigurationStatus: 'manual_only',
        connectionStatus: 'partner_approval_required',
        enabled: true,
        autoSyncEnabled: false,
        dataUsagePermissions: {
          allowedToFetch: false,
          allowedToStore: false,
          allowedToDisplay: false,
          termsNotes:
            'Unstop does not provide a public developer REST API. Official feeds require a formal corporate partnership agreement. Manual external URL submission is supported.',
        },
        notes: 'Automated scraping disabled pending documented enterprise feed authorization.',
      },
        {
          name: 'Jooble Regional Search API (India / Global)',
          providerKey: 'jooble-regional',
          providerPlatform: 'Jooble',
          adapterType: 'jooble',
          integrationMode: 'official_search_api',
          authorizationStatus: 'pending_authorization',
          apiConfigurationStatus: 'missing_credentials',
          connectionStatus: 'not_configured',
          authEnvKeyName: 'JOOBLE_API_KEY',
          dailyQuotaLimit: 100,
          pollIntervalMinutes: 360,
          enabled: true,
          autoSyncEnabled: false,
          providerConfig: {
            regionalHost: 'in.jooble.org',
            countryCode: 'in',
            searchKeywords: 'software developer intern',
            searchLocation: 'India',
            resultsPerPage: 20,
            maxPagesPerSync: 2,
          },
          dataUsagePermissions: {
            allowedToFetch: false,
            allowedToStore: false,
            allowedToDisplay: false,
            termsNotes: 'Configure JOOBLE_API_KEY on server env and confirm regional Jooble API quota (100 req/day) & usage terms before enabling.',
          },
          notes: 'Official Jooble POST REST API. Regional keys (e.g. in.jooble.org) are quota-limited to 100 requests/day UTC.',
        },
        {
          name: 'Adzuna Jobs Search API',
          providerKey: 'adzuna-search',
          providerPlatform: 'Adzuna',
          adapterType: 'adzuna',
          integrationMode: 'official_search_api',
          authorizationStatus: 'pending_authorization',
          apiConfigurationStatus: 'missing_credentials',
          connectionStatus: 'not_configured',
          authEnvKeyName: 'ADZUNA_API_KEY',
          dailyQuotaLimit: 250,
          pollIntervalMinutes: 360,
          enabled: true,
          autoSyncEnabled: false,
          providerConfig: {
            countryCode: 'in',
            appIdEnvKeyName: 'ADZUNA_APP_ID',
            searchKeywords: 'software engineer',
            searchLocation: 'India',
            resultsPerPage: 20,
            maxPagesPerSync: 2,
            snippetOnlyMode: true,
          },
          dataUsagePermissions: {
            allowedToFetch: false,
            allowedToStore: false,
            allowedToDisplay: false,
            termsNotes: 'Adzuna free tier restricts authenticated paywall/login-wall display without commercial agreement. Confirm licence before activating.',
          },
          notes: 'Official Adzuna GET Search API with snippet mode and mandatory Adzuna attribution link.',
        },
      ];

    for (const entry of defaults) {
      await OpportunitySource.updateOne(
        { providerKey: entry.providerKey },
        { $setOnInsert: entry },
        { upsert: true }
      ).catch(() => {});
    }
  }

  async expireOverdueListings() {
    const now = new Date();
    const res = await Opportunity.updateMany(
      {
        status: 'active',
        applicationDeadline: { $ne: null, $lt: now },
      },
      {
        $set: { status: 'expired' },
      }
    );
    return res.modifiedCount || 0;
  }

  async ensureRecruiterCanPost(actor) {
    const roles = (actor.roles || [actor.role || '']).map((r) => String(r).toUpperCase());
    if (roles.includes('ADMIN') || actor.permissions?.includes('admin:govern')) {
      return { isAdmin: true, companyName: 'MaVi Verified Partner', displayName: actor.email };
    }
    if (!roles.includes('RECRUITER')) {
      throw ApiError.forbidden('Only verified recruiters or administrators can publish internal opportunities');
    }
    const rp = await mysqlService.queryOne(
      `SELECT rp.verification_status, rp.company_name, rp.job_title, up.first_name, up.last_name
       FROM recruiter_profiles rp
       LEFT JOIN user_profiles up ON up.user_id = rp.user_id
       WHERE rp.user_id = ?`,
      [actor.id]
    );
    if (!rp || String(rp.verification_status).toLowerCase() !== 'verified') {
      throw ApiError.forbidden('Recruiter account must be verified before publishing opportunities');
    }
    const displayName = [rp.first_name, rp.last_name].filter(Boolean).join(' ') || actor.email;
    return {
      isAdmin: false,
      companyName: rp.company_name || 'Verified Partner Company',
      displayName,
    };
  }

  async createInternalOpportunity(actor, payload) {
    const recruiterMeta = await this.ensureRecruiterCanPost(actor);
    const title = sanitizePlainText(payload.title, 180);
    const companyName = sanitizePlainText(payload.companyName || recruiterMeta.companyName, 160);
    const description = sanitizePlainText(payload.description, 15000);
    const opportunityType = normalizeOpportunityType(payload.opportunityType, title);
    const location = sanitizePlainText(payload.location || 'Unspecified', 160) || 'Unspecified';
    const workMode = normalizeWorkMode(payload.workMode, location);
    const minExp = payload.minExperienceYears !== undefined && payload.minExperienceYears !== '' ? Number(payload.minExperienceYears) : null;
    const maxExp = payload.maxExperienceYears !== undefined && payload.maxExperienceYears !== '' ? Number(payload.maxExperienceYears) : null;
    const experienceLevel = normalizeExperienceLevel(payload.experienceLevel, minExp, opportunityType);
    const applicationDeadline = payload.applicationDeadline ? new Date(payload.applicationDeadline) : null;
    const canonicalRole = inferCanonicalRole(title, payload.canonicalRoleSlug);

    const doc = await Opportunity.create({
      title,
      normalizedTitle: normalizeTitle(title),
      companyName,
      normalizedCompanyName: normalizeCompanyName(companyName),
      opportunityType,
      description,
      descriptionSummary: description.length > 260 ? `${description.slice(0, 257)}...` : description,
      requiredSkills: normalizeSkillsList(payload.requiredSkills),
      preferredSkills: normalizeSkillsList(payload.preferredSkills),
      requiredQualifications: normalizeStringArray(payload.requiredQualifications, 15, 200),
      eligibleDegrees: normalizeStringArray(payload.eligibleDegrees, 15, 100),
      eligibleGraduationYears: Array.isArray(payload.eligibleGraduationYears)
        ? payload.eligibleGraduationYears.map(Number).filter((n) => Number.isInteger(n) && n >= 1990 && n <= 2040)
        : [],
      canonicalRoleSlug: canonicalRole.slug,
      canonicalTrack: canonicalRole.track,
      industry: sanitizePlainText(payload.industry, 120),
      location,
      normalizedLocation: normalizeLocation(location),
      workMode,
      experienceLevel,
      minExperienceYears: Number.isFinite(minExp) ? minExp : null,
      maxExperienceYears: Number.isFinite(maxExp) ? maxExp : null,
      internshipDurationMonths: payload.internshipDurationMonths ? Number(payload.internshipDurationMonths) : null,
      compensation: normalizeCompensation(payload.compensation),
      postedAt: new Date(),
      applicationDeadline:
        applicationDeadline && !Number.isNaN(applicationDeadline.getTime()) ? applicationDeadline : null,
      lastVerifiedAt: new Date(),
      sourceCategory: 'internal',
      sourceType: recruiterMeta.isAdmin ? 'internal_admin' : 'internal_recruiter',
      sourceName: recruiterMeta.isAdmin ? 'MaVi Official Posting' : `${companyName} (MaVi Recruiter)`,
      recruiterSupabaseId: actor.id,
      recruiterName: recruiterMeta.displayName,
      applyMethod: 'internal_mavi',
      dedupeFingerprint: buildDedupeFingerprint({ companyName, title, location, opportunityType }),
      status: payload.status === 'draft' ? 'draft' : 'active',
      verificationStatus: 'verified',
      verifiedBySupabaseId: recruiterMeta.isAdmin ? actor.id : null,
      verifiedAt: new Date(),
      eligibilityRules: {
        requiredDegrees: normalizeStringArray(payload.eligibleDegrees, 15, 100),
        allowedGraduationYears: Array.isArray(payload.eligibleGraduationYears)
          ? payload.eligibleGraduationYears.map(Number).filter((n) => Number.isInteger(n) && n >= 1990 && n <= 2040)
          : [],
        minExperienceYears: Number.isFinite(minExp) ? minExp : null,
        maxExperienceYears: Number.isFinite(maxExp) ? maxExp : null,
        requiredMandatorySkills: normalizeSkillsList(payload.mandatorySkills),
        notes: sanitizePlainText(payload.eligibilityNotes, 500),
      },
    });

    return doc;
  }

  async updateInternalOpportunity(actor, opportunityId, payload) {
    const opp = await Opportunity.findById(opportunityId);
    if (!opp || opp.sourceCategory !== 'internal') {
      throw ApiError.notFound('Internal opportunity listing not found');
    }
    const roles = (actor.roles || [actor.role || '']).map((r) => String(r).toUpperCase());
    const isAdmin = roles.includes('ADMIN') || actor.permissions?.includes('admin:govern');
    if (!isAdmin && opp.recruiterSupabaseId !== actor.id) {
      throw ApiError.forbidden('You do not have permission to edit this opportunity listing');
    }

    if (payload.title !== undefined) {
      opp.title = sanitizePlainText(payload.title, 180);
      opp.normalizedTitle = normalizeTitle(opp.title);
      const cr = inferCanonicalRole(opp.title, payload.canonicalRoleSlug || opp.canonicalRoleSlug);
      opp.canonicalRoleSlug = cr.slug;
      opp.canonicalTrack = cr.track;
    }
    if (payload.companyName !== undefined) {
      opp.companyName = sanitizePlainText(payload.companyName, 160);
      opp.normalizedCompanyName = normalizeCompanyName(opp.companyName);
    }
    if (payload.description !== undefined) {
      opp.description = sanitizePlainText(payload.description, 15000);
      opp.descriptionSummary = opp.description.length > 260 ? `${opp.description.slice(0, 257)}...` : opp.description;
    }
    if (payload.opportunityType !== undefined) opp.opportunityType = normalizeOpportunityType(payload.opportunityType, opp.title);
    if (payload.location !== undefined) {
      opp.location = sanitizePlainText(payload.location, 160) || 'Unspecified';
      opp.normalizedLocation = normalizeLocation(opp.location);
    }
    if (payload.workMode !== undefined) opp.workMode = normalizeWorkMode(payload.workMode, opp.location);
    if (payload.requiredSkills !== undefined) opp.requiredSkills = normalizeSkillsList(payload.requiredSkills);
    if (payload.preferredSkills !== undefined) opp.preferredSkills = normalizeSkillsList(payload.preferredSkills);
    if (payload.requiredQualifications !== undefined) {
      opp.requiredQualifications = normalizeStringArray(payload.requiredQualifications, 15, 200);
    }
    if (payload.eligibleDegrees !== undefined) {
      opp.eligibleDegrees = normalizeStringArray(payload.eligibleDegrees, 15, 100);
      opp.eligibilityRules.requiredDegrees = opp.eligibleDegrees;
    }
    if (payload.eligibleGraduationYears !== undefined) {
      opp.eligibleGraduationYears = (payload.eligibleGraduationYears || [])
        .map(Number)
        .filter((n) => Number.isInteger(n) && n >= 1990 && n <= 2040);
      opp.eligibilityRules.allowedGraduationYears = opp.eligibleGraduationYears;
    }
    if (payload.minExperienceYears !== undefined) {
      const n = payload.minExperienceYears === '' || payload.minExperienceYears === null ? null : Number(payload.minExperienceYears);
      opp.minExperienceYears = Number.isFinite(n) ? n : null;
      opp.eligibilityRules.minExperienceYears = opp.minExperienceYears;
    }
    if (payload.maxExperienceYears !== undefined) {
      const n = payload.maxExperienceYears === '' || payload.maxExperienceYears === null ? null : Number(payload.maxExperienceYears);
      opp.maxExperienceYears = Number.isFinite(n) ? n : null;
      opp.eligibilityRules.maxExperienceYears = opp.maxExperienceYears;
    }
    if (payload.experienceLevel !== undefined) {
      opp.experienceLevel = normalizeExperienceLevel(payload.experienceLevel, opp.minExperienceYears, opp.opportunityType);
    }
    if (payload.compensation !== undefined) opp.compensation = normalizeCompensation(payload.compensation);
    if (payload.applicationDeadline !== undefined) {
      opp.applicationDeadline = payload.applicationDeadline ? new Date(payload.applicationDeadline) : null;
    }
    if (payload.status !== undefined && ['active', 'closed', 'draft', 'expired'].includes(payload.status)) {
      opp.status = payload.status;
    }

    opp.dedupeFingerprint = buildDedupeFingerprint({
      companyName: opp.companyName,
      title: opp.title,
      location: opp.location,
      opportunityType: opp.opportunityType,
    });
    opp.lastVerifiedAt = new Date();
    await opp.save();
    return opp;
  }

  async listRecruiterListings(actor) {
    const query = actor.permissions?.includes('admin:govern')
      ? { sourceCategory: 'internal' }
      : { sourceCategory: 'internal', recruiterSupabaseId: actor.id };

    const listings = await Opportunity.find(query).sort({ createdAt: -1 }).lean();
    const ids = listings.map((l) => l._id);
    const appCounts = await JobApplication.aggregate([
      { $match: { opportunityId: { $in: ids } } },
      { $group: { _id: '$opportunityId', count: { $sum: 1 } } },
    ]);
    const countMap = new Map(appCounts.map((c) => [String(c._id), c.count]));
    return listings.map((item) => ({
      ...item,
      applicantCount: countMap.get(String(item._id)) || 0,
    }));
  }

  async findPossibleDuplicate(normalized, sourceId) {
    if (normalized.canonicalUrl) {
      const byUrl = await Opportunity.findOne({
        canonicalUrl: normalized.canonicalUrl,
        isPrivateUserSubmission: false,
      });
      if (byUrl) return { existing: byUrl, matchType: 'canonical_url', reasons: ['Exact canonical listing URL match'] };
    }

    const byFingerprint = await Opportunity.findOne({
      dedupeFingerprint: normalized.dedupeFingerprint,
      isPrivateUserSubmission: false,
      status: { $in: ['active', 'pending_verification'] },
      sourceId: { $ne: sourceId },
    });
    if (byFingerprint) {
      const descSim = computeTokenJaccard(normalized.description, byFingerprint.description);
      return {
        existing: byFingerprint,
        matchType: descSim >= 0.6 ? 'exact_fingerprint' : 'suspected_similarity',
        reasons: [
          `Identical normalized company/title/location fingerprint`,
          `Description overlap: ${Math.round(descSim * 100)}%`,
        ],
      };
    }

    const sameCompanyCandidates = await Opportunity.find({
      normalizedCompanyName: normalized.normalizedCompanyName,
      opportunityType: normalized.opportunityType,
      isPrivateUserSubmission: false,
      status: { $in: ['active', 'pending_verification'] },
      sourceId: { $ne: sourceId },
    })
      .limit(15)
      .lean();

    for (const candidate of sameCompanyCandidates) {
      const titleSim = computeTokenJaccard(normalized.title, candidate.title);
      const descSim = computeTokenJaccard(normalized.description, candidate.description);
      if (titleSim >= 0.72 && descSim >= 0.55) {
        const doc = await Opportunity.findById(candidate._id);
        return {
          existing: doc,
          matchType: 'suspected_similarity',
          reasons: [
            `Same company (${candidate.companyName})`,
            `Title similarity ${Math.round(titleSim * 100)}% & description similarity ${Math.round(descSim * 100)}%`,
          ],
        };
      }
    }

    return null;
  }

  async appendAttribution(oppDoc, attribution) {
    const exists = (oppDoc.sourceAttributions || []).some(
      (a) =>
        String(a.sourceId || '') === String(attribution.sourceId || '') &&
        a.sourceExternalId === attribution.sourceExternalId
    );
    if (!exists) {
      oppDoc.sourceAttributions.push(attribution);
    } else {
      for (const a of oppDoc.sourceAttributions) {
        if (
          String(a.sourceId || '') === String(attribution.sourceId || '') &&
          a.sourceExternalId === attribution.sourceExternalId
        ) {
          a.lastSeenAt = new Date();
        }
      }
    }
    oppDoc.lastVerifiedAt = new Date();
  }

  async persistNormalizedRecords({ normalizedResults, sourceDoc, syncLog, markMissingUnavailable = false }) {
    await this.ensureOpportunityIndexes();
    const seenExternalIds = [];
    const newlyCreatedIds = [];

    for (const res of normalizedResults) {
      if (!res.valid) {
        syncLog.invalidCount += 1;
        syncLog.errors.push({
          index: res.index,
          externalId: String(res.externalId || '').slice(0, 180),
          code: 'VALIDATION_ERROR',
          message: res.errors.join('; '),
        });
        continue;
      }

      const norm = res.normalized;
      if (norm.sourceExternalId) {
        seenExternalIds.push(norm.sourceExternalId);
      }

      try {
        // 1. Same-source incremental update check (never touch private student submissions or internal postings)
        let sameSourceDoc = null;
        if (sourceDoc?._id && norm.sourceExternalId) {
          sameSourceDoc = await Opportunity.findOne({
            sourceId: sourceDoc._id,
            sourceExternalId: norm.sourceExternalId,
            isPrivateUserSubmission: false,
          });
        }

        if (sameSourceDoc) {
          sameSourceDoc.title = norm.title;
          sameSourceDoc.normalizedTitle = norm.normalizedTitle;
          sameSourceDoc.description = norm.description;
          sameSourceDoc.descriptionSummary = norm.descriptionSummary;
          sameSourceDoc.requiredSkills = norm.requiredSkills;
          sameSourceDoc.preferredSkills = norm.preferredSkills;
          sameSourceDoc.location = norm.location;
          sameSourceDoc.normalizedLocation = norm.normalizedLocation;
          sameSourceDoc.workMode = norm.workMode;
          sameSourceDoc.compensation = norm.compensation;
          sameSourceDoc.applicationDeadline = norm.applicationDeadline;
          sameSourceDoc.lastVerifiedAt = new Date();
          sameSourceDoc.missedSyncCount = 0;
          sameSourceDoc.sourceSyncStatus = 'synced';
          if (sameSourceDoc.status === 'unavailable' && norm.status === 'active') {
            sameSourceDoc.status = 'active';
          } else if (norm.status === 'expired') {
            sameSourceDoc.status = 'expired';
          }
          await sameSourceDoc.save();
          syncLog.updatedCount += 1;
          continue;
        }

        // 2. Cross-source duplicate detection
        const dup = await this.findPossibleDuplicate(norm, sourceDoc?._id || null);
        const attribution = {
          sourceId: sourceDoc?._id || null,
          sourceName: norm.sourceName,
          sourceType: norm.sourceType,
          sourceExternalId: norm.sourceExternalId || '',
          url: norm.originalUrl,
          lastSeenAt: new Date(),
        };

        if (dup && dup.matchType !== 'suspected_similarity') {
          await this.appendAttribution(dup.existing, attribution);
          await dup.existing.save();
          syncLog.duplicateSkippedCount += 1;
          continue;
        }

        const isSuspected = dup && dup.matchType === 'suspected_similarity';
        const created = await Opportunity.create({
          ...norm,
          isNewlyDiscovered: true,
          discoveredAt: new Date(),
          missedSyncCount: 0,
          sourceAttributions: [attribution],
          duplicateClusterId: isSuspected ? dup.existing._id : null,
          isPrimaryDuplicate: !isSuspected,
          duplicateStatus: isSuspected ? 'suspected' : 'none',
          duplicateMatchReasons: isSuspected ? dup.reasons : [],
        });

        newlyCreatedIds.push(created._id);

        if (isSuspected && dup.existing.duplicateStatus === 'none') {
          dup.existing.duplicateStatus = 'suspected';
          dup.existing.duplicateMatchReasons = dup.reasons;
          await dup.existing.save();
        }

        if (isSuspected) {
          syncLog.duplicateFlaggedCount += 1;
        }
        syncLog.createdCount += 1;
      } catch (err) {
        if (err.code === 11000) {
          syncLog.duplicateSkippedCount += 1;
        } else {
          syncLog.invalidCount += 1;
          syncLog.errors.push({
            index: res.index,
            externalId: String(norm.sourceExternalId || ''),
            code: 'PERSISTENCE_ERROR',
            message: err.message,
          });
        }
      }
    }

    if (markMissingUnavailable && sourceDoc?._id && seenExternalIds.length > 0) {
      const missingRes = await Opportunity.updateMany(
        {
          sourceId: sourceDoc._id,
          sourceCategory: 'external',
          isPrivateUserSubmission: false,
          status: 'active',
          sourceExternalId: { $nin: seenExternalIds },
        },
        {
          $set: { status: 'unavailable', sourceSyncStatus: 'unavailable' },
        }
      );
      syncLog.unavailableCount += missingRes.modifiedCount || 0;
    }

    const expiredNow = await this.expireOverdueListings();
    syncLog.expiredCount += expiredNow;
    return newlyCreatedIds;
  }

  enforceSourceRateLimit(sourceDoc) {
    const now = Date.now();
    const hourMs = 60 * 60 * 1000;
    if (!sourceDoc.hourWindowStartedAt || now - new Date(sourceDoc.hourWindowStartedAt).getTime() >= hourMs) {
      sourceDoc.hourWindowStartedAt = new Date(now);
      sourceDoc.requestsThisHour = 0;
    }
    if (sourceDoc.requestsThisHour >= (sourceDoc.rateLimitPerHour || 30)) {
      return false;
    }
    sourceDoc.requestsThisHour += 1;
    return true;
  }

  incrementSourceDailyUsage(sourceDoc, count = 1) {
    if (!count || count <= 0) return;
    const todayUtc = new Date().toISOString().slice(0, 10);
    if (sourceDoc.dayWindowDate !== todayUtc) {
      sourceDoc.dayWindowDate = todayUtc;
      sourceDoc.requestsToday = 0;
    }
    sourceDoc.requestsToday += count;
  }

  computeNextScheduledSync(sourceDoc, hadError = false) {
    if (!sourceDoc.autoSyncEnabled || !sourceDoc.enabled) return null;
    if (hadError) {
      const failures = Math.max(1, sourceDoc.stats?.consecutiveFailures || 1);
      const backoffMinutes = Math.min(240, Math.pow(2, failures - 1) * 5);
      return new Date(Date.now() + backoffMinutes * 60 * 1000);
    }
    const intervalMin = Math.max(15, Number(sourceDoc.pollIntervalMinutes) || 360);
    return new Date(Date.now() + intervalMin * 60 * 1000);
  }

  async testSourceConnection(sourceId, { transport = null, allowLoopbackForTest = false } = {}) {
    const sourceDoc = await OpportunitySource.findById(sourceId);
    if (!sourceDoc) throw ApiError.notFound('Opportunity source configuration not found');

    const runtimeSource = sourceDoc.toObject();
    runtimeSource._allowLoopbackForTest = allowLoopbackForTest;

    const adapter = getAdapter(sourceDoc.adapterType);
    const status =
      typeof adapter.getSourceStatus === 'function'
        ? adapter.getSourceStatus(runtimeSource)
        : adapter.getAdapterStatus(runtimeSource);

    sourceDoc.lastTestAt = new Date();
    if (!status.configured) {
      sourceDoc.lastTestStatus = status.connectionStatus || 'not_configured';
      sourceDoc.connectionStatus = status.connectionStatus || 'not_configured';
      sourceDoc.apiConfigurationStatus = status.apiConfigurationStatus || sourceDoc.apiConfigurationStatus;
      sourceDoc.authorizationStatus = status.authorizationStatus || sourceDoc.authorizationStatus;
      sourceDoc.lastError = status.reason;
      await sourceDoc.save();
      return { passed: false, status: sourceDoc.connectionStatus, reason: status.reason, source: sourceDoc };
    }

    try {
      const fetchRes = await adapter.fetchOpportunities(runtimeSource, { transport, testOnly: true });
      this.incrementSourceDailyUsage(sourceDoc, fetchRes.requestCountUsed || (fetchRes.status === 'completed' ? 1 : 0));

      if (fetchRes.status === 'rate_limited' || fetchRes.status === 'unconfigured') {
        sourceDoc.lastTestStatus = fetchRes.status;
        sourceDoc.connectionStatus = fetchRes.status === 'unconfigured' ? 'not_configured' : 'error';
        sourceDoc.lastError = fetchRes.reason;
        await sourceDoc.save();
        return { passed: false, status: sourceDoc.connectionStatus, reason: fetchRes.reason, source: sourceDoc };
      }

      sourceDoc.lastTestStatus = 'passed';
      sourceDoc.connectionStatus = 'connected';
      sourceDoc.lastSuccessAt = new Date();
      sourceDoc.lastError = '';
      sourceDoc.stats.consecutiveFailures = 0;
      await sourceDoc.save();
      return {
        passed: true,
        status: 'connected',
        sampleCount: fetchRes.rawRecords?.length || 0,
        reason: `Connection verified cleanly (${fetchRes.rawRecords?.length || 0} sample item(s) readable).`,
        source: sourceDoc,
      };
    } catch (err) {
      sourceDoc.lastTestStatus = 'failed';
      sourceDoc.connectionStatus = 'error';
      sourceDoc.lastError = err.message;
      await sourceDoc.save();
      return { passed: false, status: 'error', reason: err.message, source: sourceDoc };
    }
  }

  async syncSource(
    sourceId,
    { triggerType = 'manual', triggeredBySupabaseId = null, transport = null, allowLoopbackForTest = false, query = {} } = {}
  ) {
    const startedAt = Date.now();
    const sourceDoc = await OpportunitySource.findById(sourceId);
    if (!sourceDoc) {
      throw ApiError.notFound('Opportunity source configuration not found');
    }

    const lockKey = `opportunity_source_sync:${String(sourceDoc._id)}`;
    const lockOwner = `${this.instanceId}_${crypto.randomUUID().slice(0, 8)}`;
    const acquired = await this.acquireDistributedLock(lockKey, lockOwner, 120000);
    if (!acquired) {
      return OpportunitySyncLog.create({
        sourceId: sourceDoc._id,
        sourceName: sourceDoc.name,
        adapterType: sourceDoc.adapterType,
        triggerType,
        triggeredBySupabaseId,
        status: 'skipped_locked',
        notes: 'Another worker instance currently holds the synchronization lock for this provider.',
        startedAt: new Date(startedAt),
        completedAt: new Date(),
        durationMs: Date.now() - startedAt,
      });
    }

    const runtimeSource = sourceDoc.toObject();
    runtimeSource._allowLoopbackForTest = allowLoopbackForTest;

    const syncLog = await OpportunitySyncLog.create({
      sourceId: sourceDoc._id,
      sourceName: sourceDoc.name,
      adapterType: sourceDoc.adapterType,
      triggerType,
      triggeredBySupabaseId,
      status: 'running',
      startedAt: new Date(startedAt),
    });

    try {
      const adapter = getAdapter(sourceDoc.adapterType);
      const adapterStatus =
        typeof adapter.getSourceStatus === 'function'
          ? adapter.getSourceStatus(runtimeSource)
          : adapter.getAdapterStatus(runtimeSource);

      if (!adapterStatus.configured) {
        syncLog.status = 'unconfigured';
        syncLog.notes = adapterStatus.reason;
        syncLog.completedAt = new Date();
        syncLog.durationMs = Date.now() - startedAt;
        await syncLog.save();

        sourceDoc.connectionStatus = adapterStatus.connectionStatus || 'not_configured';
        sourceDoc.apiConfigurationStatus = adapterStatus.apiConfigurationStatus || sourceDoc.apiConfigurationStatus;
        sourceDoc.authorizationStatus = adapterStatus.authorizationStatus || sourceDoc.authorizationStatus;
        sourceDoc.lastSyncAt = new Date();
        sourceDoc.lastSyncStatus = sourceDoc.connectionStatus;
        sourceDoc.lastError = adapterStatus.reason;
        await sourceDoc.save();
        return syncLog;
      }

      if (!this.enforceSourceRateLimit(sourceDoc)) {
        syncLog.status = 'rate_limited';
        syncLog.notes = `Local rate limit (${sourceDoc.rateLimitPerHour}/hr) reached for source ${sourceDoc.name}.`;
        syncLog.completedAt = new Date();
        syncLog.durationMs = Date.now() - startedAt;
        await syncLog.save();

        // Outage/rate-limit NEVER expires or removes existing active listings
        sourceDoc.connectionStatus = 'error';
        sourceDoc.lastSyncAt = new Date();
        sourceDoc.lastSyncStatus = 'rate_limited';
        sourceDoc.nextScheduledSyncAt = this.computeNextScheduledSync(sourceDoc, true);
        sourceDoc.lastError = syncLog.notes;
        await sourceDoc.save();
        return syncLog;
      }

      // Mark active sync state atomically while lock is held
      sourceDoc.connectionStatus = 'syncing';
      await sourceDoc.save();

      const fetchRes = await adapter.fetchOpportunities(runtimeSource, { transport, query });
      syncLog.retryAttempt = fetchRes.retryAttempt || 0;
      this.incrementSourceDailyUsage(sourceDoc, fetchRes.requestCountUsed || (fetchRes.status === 'completed' ? 1 : 0));

      if (fetchRes.status === 'rate_limited' || fetchRes.status === 'unconfigured') {
        syncLog.status = fetchRes.status;
        syncLog.notes = fetchRes.reason;
        syncLog.completedAt = new Date();
        syncLog.durationMs = Date.now() - startedAt;
        await syncLog.save();

        sourceDoc.stats.consecutiveFailures = (sourceDoc.stats.consecutiveFailures || 0) + 1;
        sourceDoc.connectionStatus =
          fetchRes.status === 'unconfigured' ? adapterStatus.connectionStatus || 'not_configured' : 'error';
        sourceDoc.lastSyncAt = new Date();
        sourceDoc.lastSyncStatus = fetchRes.status;
        sourceDoc.nextScheduledSyncAt = this.computeNextScheduledSync(sourceDoc, true);
        sourceDoc.lastError = fetchRes.reason;
        await sourceDoc.save();
        return syncLog;
      }

      if (fetchRes.notModified) {
        syncLog.status = 'completed';
        syncLog.notes = 'HTTP 304 Not Modified — incremental sync skipped redundant writes.';
        syncLog.completedAt = new Date();
        syncLog.durationMs = Date.now() - startedAt;
        await syncLog.save();

        sourceDoc.connectionStatus = 'connected';
        sourceDoc.stats.consecutiveFailures = 0;
        sourceDoc.lastSyncAt = new Date();
        sourceDoc.lastSuccessAt = new Date();
        sourceDoc.nextScheduledSyncAt = this.computeNextScheduledSync(sourceDoc, false);
        sourceDoc.lastSyncStatus = 'completed_not_modified';
        sourceDoc.lastError = '';
        await sourceDoc.save();
        return syncLog;
      }

      const isSearchApi = ['jooble', 'adzuna'].includes(sourceDoc.adapterType);
      const inferredImportMethod =
        triggerType === 'scheduled'
          ? 'scheduled_polling'
          : isSearchApi
          ? 'on_demand_search'
          : ['greenhouse', 'lever', 'ashby'].includes(sourceDoc.adapterType)
          ? 'official_board_api'
          : sourceDoc.adapterType === 'rss_feed'
          ? 'rss_feed'
          : sourceDoc.adapterType === 'approved_import'
          ? 'approved_import'
          : 'partner_api';

      syncLog.fetchedCount = fetchRes.rawRecords.length;
      const normalizedResults = adapter.normalizeRecords(fetchRes.rawRecords, {
        sourceCategory: 'external',
        sourceType: sourceDoc.adapterType,
        sourcePlatform: sourceDoc.providerPlatform || sourceDoc.name,
        companyDisplayName: sourceDoc.providerConfig?.companyDisplayName || sourceDoc.name,
        snippetOnlyMode: sourceDoc.providerConfig?.snippetOnlyMode !== false,
        importMethod: inferredImportMethod,
        dataOrigin: 'provider_verified',
        isPrivateUserSubmission: false,
        licenseReference: sourceDoc.dataUsagePermissions?.licenseReference || '',
        sourceId: sourceDoc._id,
        sourceName: sourceDoc.name,
        allowLoopbackUrlsForTest: allowLoopbackForTest,
      });

      // Only full company boards/feeds (never paginated keyword search APIs) treat unreturned IDs as genuinely removed upstream
      const markMissingUnavailable = !isSearchApi;
      const newlyCreatedIds = await this.persistNormalizedRecords({
        normalizedResults,
        sourceDoc,
        syncLog,
        markMissingUnavailable,
      });

      if (fetchRes.etag) sourceDoc.etag = fetchRes.etag;
      if (fetchRes.lastModifiedHeader) sourceDoc.lastModifiedHeader = fetchRes.lastModifiedHeader;

      const activeCount = await Opportunity.countDocuments({ sourceId: sourceDoc._id, status: 'active' });
      sourceDoc.stats.totalFetched += syncLog.fetchedCount;
      sourceDoc.stats.totalCreated += syncLog.createdCount;
      sourceDoc.stats.totalUpdated += syncLog.updatedCount;
      sourceDoc.stats.totalExpired += syncLog.expiredCount + syncLog.unavailableCount;
      sourceDoc.stats.totalActive = activeCount;
      sourceDoc.stats.totalDuplicatesSkipped += syncLog.duplicateSkippedCount;
      sourceDoc.stats.consecutiveFailures = 0;
      sourceDoc.connectionStatus = syncLog.errors.length > 0 ? 'error' : 'connected';
      sourceDoc.apiConfigurationStatus = 'configured';
      sourceDoc.lastSyncAt = new Date();
      sourceDoc.lastSuccessAt = new Date();
      sourceDoc.nextScheduledSyncAt = this.computeNextScheduledSync(sourceDoc, false);
      sourceDoc.lastSyncStatus = syncLog.errors.length > 0 ? 'partial' : 'completed';
      sourceDoc.lastError = syncLog.errors.length > 0 ? `${syncLog.errors.length} malformed record(s) skipped.` : '';
      await sourceDoc.save();

      syncLog.status = syncLog.errors.length > 0 ? 'partial' : 'completed';
      syncLog.completedAt = new Date();
      syncLog.durationMs = Date.now() - startedAt;
      await syncLog.save();

      // Trigger targeted matching & deduplicated notification automation for newly discovered opportunities
      if (newlyCreatedIds.length > 0) {
        const opportunityAlertService = require('./opportunityAlert.service');
        await opportunityAlertService.notifyEligibleStudentsForNewOpportunities(newlyCreatedIds).catch((alertErr) => {
          logger.warn(`New discovery alert hook skipped: ${alertErr.message}`);
        });
      }

      return syncLog;
    } catch (err) {
      logger.error(`Opportunity sync error for source ${sourceDoc.name}: ${err.message}`);
      syncLog.status = 'failed';
      syncLog.errors.push({ code: 'SYNC_ERROR', message: err.message });
      syncLog.completedAt = new Date();
      syncLog.durationMs = Date.now() - startedAt;
      await syncLog.save();

      // Provider outage NEVER invalidates or deletes existing active opportunities
      sourceDoc.stats.consecutiveFailures = (sourceDoc.stats.consecutiveFailures || 0) + 1;
      sourceDoc.connectionStatus = 'error';
      sourceDoc.lastSyncAt = new Date();
      sourceDoc.nextScheduledSyncAt = this.computeNextScheduledSync(sourceDoc, true);
      sourceDoc.lastSyncStatus = 'failed';
      sourceDoc.lastError = err.message;
      await sourceDoc.save();
      return syncLog;
    } finally {
      await this.releaseDistributedLock(lockKey, lockOwner);
    }
  }

  async ingestWebhookPayload(sourceDoc, records = [], { allowLoopbackUrlsForTest = false } = {}) {
    const adapter = getAdapter(sourceDoc.adapterType);
    const syncLog = await OpportunitySyncLog.create({
      sourceId: sourceDoc._id,
      sourceName: sourceDoc.name,
      adapterType: sourceDoc.adapterType,
      triggerType: 'manual',
      fetchedCount: records.length,
      status: 'running',
      startedAt: new Date(),
      notes: 'Webhook real-time event ingestion',
    });

    const normalizedResults = adapter.normalizeRecords(records, {
      sourceCategory: 'external',
      sourceType: sourceDoc.adapterType,
      sourcePlatform: sourceDoc.providerPlatform || sourceDoc.name,
      importMethod: 'webhook_realtime',
      dataOrigin: 'provider_verified',
      isPrivateUserSubmission: false,
      licenseReference: sourceDoc.dataUsagePermissions?.licenseReference || '',
      sourceId: sourceDoc._id,
      sourceName: sourceDoc.name,
      allowLoopbackUrlsForTest,
    });

    const newlyCreatedIds = await this.persistNormalizedRecords({
      normalizedResults,
      sourceDoc,
      syncLog,
      markMissingUnavailable: false,
    });

    syncLog.status = syncLog.errors.length > 0 ? 'partial' : 'completed';
    syncLog.completedAt = new Date();
    syncLog.durationMs = syncLog.completedAt - syncLog.startedAt;
    await syncLog.save();

    if (newlyCreatedIds.length > 0) {
      const opportunityAlertService = require('./opportunityAlert.service');
      await opportunityAlertService.notifyEligibleStudentsForNewOpportunities(newlyCreatedIds).catch(() => {});
    }
    return syncLog;
  }

  async importApprovedFeed(actor, { sourceId = null, sourceName = 'Approved Admin Import', records = [], allowLoopbackUrlsForTest = false }) {
    if (!Array.isArray(records) || records.length === 0) {
      throw ApiError.badRequest('An array of opportunity records is required for approved import');
    }
    if (records.length > 250) {
      throw ApiError.badRequest('Maximum 250 records may be imported in a single batch');
    }

    let sourceDoc = sourceId ? await OpportunitySource.findById(sourceId) : null;
    if (!sourceDoc) {
      sourceDoc = await OpportunitySource.findOne({ providerKey: 'admin-approved-import' });
    }
    if (!sourceDoc) {
      sourceDoc = await OpportunitySource.create({
        name: sourceName || 'Approved Admin Import',
        providerKey: 'admin-approved-import',
        adapterType: 'approved_import',
        enabled: true,
        connectionStatus: 'healthy',
        createdBySupabaseId: actor.id,
      });
    }

    const startedAt = Date.now();
    const syncLog = await OpportunitySyncLog.create({
      sourceId: sourceDoc._id,
      sourceName: sourceName || sourceDoc.name,
      adapterType: 'approved_import',
      triggerType: 'admin_import',
      triggeredBySupabaseId: actor.id,
      fetchedCount: records.length,
      status: 'running',
      startedAt: new Date(startedAt),
    });

    const normalizedResults = records.map((item, idx) => ({
      index: idx,
      externalId: item?.externalId || item?.id || '',
      ...normalizeExternalRecord(item, {
        sourceCategory: 'external',
        sourceType: 'approved_import',
        sourceId: sourceDoc._id,
        sourceName: sourceName || sourceDoc.name,
        allowLoopbackUrlsForTest,
      }),
    }));

    await this.persistNormalizedRecords({
      normalizedResults,
      sourceDoc,
      syncLog,
      markMissingUnavailable: false,
    });

    const activeCount = await Opportunity.countDocuments({ sourceId: sourceDoc._id, status: 'active' });
    sourceDoc.stats.totalFetched += records.length;
    sourceDoc.stats.totalActive = activeCount;
    sourceDoc.stats.totalDuplicatesSkipped += syncLog.duplicateSkippedCount;
    sourceDoc.connectionStatus = 'healthy';
    sourceDoc.lastSyncAt = new Date();
    sourceDoc.lastSuccessAt = new Date();
    sourceDoc.lastSyncStatus = syncLog.errors.length > 0 ? 'partial' : 'completed';
    await sourceDoc.save();

    syncLog.status = syncLog.errors.length > 0 ? 'partial' : 'completed';
    syncLog.completedAt = new Date();
    syncLog.durationMs = Date.now() - startedAt;
    await syncLog.save();

    return syncLog;
  }

  async runDueScheduledSyncs({ transportMap = null, allowLoopbackForTest = false } = {}) {
    await this.expireOverdueListings();
    const now = new Date();
    const dueSources = await OpportunitySource.find({
      enabled: true,
      autoSyncEnabled: true,
      $or: [{ nextScheduledSyncAt: null }, { nextScheduledSyncAt: { $lte: now } }],
    });

    const logs = [];
    for (const src of dueSources) {
      // Failure in one source is isolated and never halts other providers
      try {
        const transport = transportMap ? transportMap[src.providerKey] || transportMap[src.adapterType] || null : null;
        const log = await this.syncSource(src._id, {
          triggerType: 'scheduled',
          transport,
          allowLoopbackForTest,
        });
        logs.push(log);
      } catch (err) {
        logger.warn(`Scheduled source sync isolation catch for ${src.name}: ${err.message}`);
      }
    }
    return logs;
  }
}

module.exports = new OpportunitySyncService();
module.exports.OpportunitySyncService = OpportunitySyncService;
