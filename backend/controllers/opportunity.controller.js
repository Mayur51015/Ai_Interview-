const crypto = require('crypto');
const Opportunity = require('../models/Opportunity');
const OpportunitySource = require('../models/OpportunitySource');
const OpportunitySyncLog = require('../models/OpportunitySyncLog');
const JobApplication = require('../models/JobApplication');
const opportunityHubService = require('../services/opportunityHub.service');
const opportunitySyncService = require('../services/opportunitySync.service');
const opportunityAlertService = require('../services/opportunityAlert.service');
const { getConnectorSummary } = require('../services/opportunityAdapters');
const { validateSafeExternalUrl, sanitizePlainText } = require('../services/opportunityAdapters/baseAdapter');
const ApiResponse = require('../utils/apiResponse');
const ApiError = require('../utils/apiError');

class OpportunityController {
  // ─── Candidate Endpoints ────────────────────────────────────────────────────

  async listOpportunities(req, res, next) {
    try {
      const result = await opportunityHubService.listOpportunities(req.user._id, req.query);
      return ApiResponse.success(res, 200, 'Opportunities retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  async getOpportunityDetail(req, res, next) {
    try {
      const detail = await opportunityHubService.getOpportunityDetail(req.user._id, req.params.id);
      return ApiResponse.success(res, 200, 'Opportunity detail retrieved', detail);
    } catch (error) {
      next(error);
    }
  }

  async getOpportunitySkillGap(req, res, next) {
    try {
      const detail = await opportunityHubService.getOpportunityDetail(req.user._id, req.params.id);
      return ApiResponse.success(res, 200, 'Opportunity skill gap analysis retrieved', {
        opportunityId: detail.opportunity._id,
        title: detail.opportunity.title,
        companyName: detail.opportunity.companyName,
        skillComparison: detail.match.skillComparison,
        eligibility: detail.match.eligibility,
        existingLearningSkills: detail.existingLearningSkills,
      });
    } catch (error) {
      next(error);
    }
  }

  async getPreferences(req, res, next) {
    try {
      const preferences = await opportunityHubService.getOrCreatePreferences(req.user._id);
      return ApiResponse.success(res, 200, 'Opportunity preferences retrieved', { preferences });
    } catch (error) {
      next(error);
    }
  }

  async updatePreferences(req, res, next) {
    try {
      const preferences = await opportunityHubService.updatePreferences(req.user._id, req.body);
      return ApiResponse.success(res, 200, 'Opportunity preferences updated', { preferences });
    } catch (error) {
      next(error);
    }
  }

  async listSaved(req, res, next) {
    try {
      const result = await opportunityHubService.listOpportunities(req.user._id, {
        ...req.query,
        feed: 'saved',
      });
      return ApiResponse.success(res, 200, 'Saved opportunities retrieved', result);
    } catch (error) {
      next(error);
    }
  }

  async saveOpportunity(req, res, next) {
    try {
      const saved = await opportunityHubService.saveOpportunity(req.user._id, req.params.id, req.body);
      return ApiResponse.created(res, 'Opportunity saved', { saved });
    } catch (error) {
      next(error);
    }
  }

  async updateSavedOpportunity(req, res, next) {
    try {
      const saved = await opportunityHubService.updateSavedOpportunity(req.user._id, req.params.id, req.body);
      return ApiResponse.success(res, 200, 'Saved opportunity updated', { saved });
    } catch (error) {
      next(error);
    }
  }

  async removeSavedOpportunity(req, res, next) {
    try {
      const result = await opportunityHubService.removeSavedOpportunity(req.user._id, req.params.id);
      return ApiResponse.success(res, 200, 'Saved opportunity removed', result);
    } catch (error) {
      next(error);
    }
  }

  async recordFeedback(req, res, next) {
    try {
      const result = await opportunityHubService.recordFeedback(req.user._id, req.params.id, req.body);
      return ApiResponse.success(res, 200, 'Recommendation preference updated', result);
    } catch (error) {
      next(error);
    }
  }

  async applyToOpportunity(req, res, next) {
    try {
      const result = await opportunityHubService.applyToInternalOpportunity(req.user, req.params.id, req.body);
      return ApiResponse.success(res, 200, 'Application action processed', result);
    } catch (error) {
      next(error);
    }
  }

  async createManualExternalImport(req, res, next) {
    try {
      const detail = await opportunityHubService.createManualExternalOpportunity(req.user._id, req.body);
      return ApiResponse.created(res, 'External opportunity imported privately', detail);
    } catch (error) {
      next(error);
    }
  }

  async deleteManualExternalImport(req, res, next) {
    try {
      const result = await opportunityHubService.deleteManualExternalOpportunity(req.user._id, req.params.id);
      return ApiResponse.success(res, 200, 'Manual external opportunity deleted', result);
    } catch (error) {
      next(error);
    }
  }

  async checkAlerts(req, res, next) {
    try {
      const result = await opportunityAlertService.processAlerts(req.user._id);
      return ApiResponse.success(res, 200, 'Opportunity alerts processed', result);
    } catch (error) {
      next(error);
    }
  }

  // ─── Recruiter Endpoints (Internal Opportunities) ───────────────────────────

  async listRecruiterListings(req, res, next) {
    try {
      const listings = await opportunitySyncService.listRecruiterListings(req.user);
      return ApiResponse.success(res, 200, 'Recruiter opportunity listings retrieved', { listings });
    } catch (error) {
      next(error);
    }
  }

  async createRecruiterListing(req, res, next) {
    try {
      const listing = await opportunitySyncService.createInternalOpportunity(req.user, req.body);
      return ApiResponse.created(res, 'Internal opportunity published', { listing });
    } catch (error) {
      next(error);
    }
  }

  async updateRecruiterListing(req, res, next) {
    try {
      const listing = await opportunitySyncService.updateInternalOpportunity(req.user, req.params.id, req.body);
      return ApiResponse.success(res, 200, 'Internal opportunity updated', { listing });
    } catch (error) {
      next(error);
    }
  }

  async updateRecruiterListingStatus(req, res, next) {
    try {
      const listing = await opportunitySyncService.updateInternalOpportunity(req.user, req.params.id, {
        status: req.body.status,
      });
      return ApiResponse.success(res, 200, 'Opportunity listing status updated', { listing });
    } catch (error) {
      next(error);
    }
  }

  async getRecruiterListingApplicants(req, res, next) {
    try {
      const opp = await Opportunity.findById(req.params.id).lean();
      if (!opp || opp.sourceCategory !== 'internal') {
        throw ApiError.notFound('Internal opportunity not found');
      }
      const isAdmin = req.user.permissions?.includes('admin:govern');
      if (!isAdmin && opp.recruiterSupabaseId !== req.user.id) {
        throw ApiError.forbidden('You do not own this opportunity listing');
      }
      const applicants = await JobApplication.find({ opportunityId: opp._id })
        .select('userId status applicationDate resumeLabel statusHistory createdAt')
        .populate('userId', 'name')
        .sort({ createdAt: -1 })
        .lean();

      // Return only applicant name, application status, and date (never leak personal notes or unrelated profile data)
      const safeApplicants = applicants.map((a) => ({
        _id: a._id,
        candidateName: a.userId?.name || 'MaVi Candidate',
        status: a.status,
        applicationDate: a.applicationDate || a.createdAt,
        resumeVersionLabel: a.resumeLabel || '',
      }));

      return ApiResponse.success(res, 200, 'Opportunity applicants retrieved', {
        opportunity: { _id: opp._id, title: opp.title, companyName: opp.companyName },
        applicants: safeApplicants,
      });
    } catch (error) {
      next(error);
    }
  }

  // ─── Admin Governance & Source Sync Endpoints ───────────────────────────────

  async listSources(req, res, next) {
    try {
      await opportunitySyncService.seedDefaultProviderRegistry().catch(() => {});
      const sources = await OpportunitySource.find().sort({ createdAt: -1 }).lean();
      return ApiResponse.success(res, 200, 'Opportunity sources retrieved', {
        sources: sources.map(getConnectorSummary),
      });
    } catch (error) {
      next(error);
    }
  }

  async createSource(req, res, next) {
    try {
      if (req.body.endpointUrl) {
        const check = validateSafeExternalUrl(req.body.endpointUrl);
        if (!check.valid) {
          throw ApiError.badRequest(check.reason);
        }
      }

      const rawPerms = req.body.dataUsagePermissions || {};
      const rawCfg = req.body.providerConfig || {};
      const cleanPerms = {
        allowedToFetch: Boolean(rawPerms.allowedToFetch),
        allowedToStore: Boolean(rawPerms.allowedToStore),
        allowedToDisplay: Boolean(rawPerms.allowedToDisplay),
        licenseReference: sanitizePlainText(rawPerms.licenseReference || '', 300),
        authorizationGrantedBy: sanitizePlainText(rawPerms.authorizationGrantedBy || req.user.email, 160),
        authorizationDate: rawPerms.allowedToFetch ? new Date() : null,
        termsNotes: sanitizePlainText(rawPerms.termsNotes || '', 1000),
      };
      const cleanCfg = {
        boardToken: sanitizePlainText(rawCfg.boardToken || rawCfg.boardSlug || '', 140),
        siteName: sanitizePlainText(rawCfg.siteName || '', 140),
        jobBoardName: sanitizePlainText(rawCfg.jobBoardName || '', 140),
        includeCompensation: rawCfg.includeCompensation !== false,
        companyDisplayName: sanitizePlainText(rawCfg.companyDisplayName || '', 160),
        allowedDomains: Array.isArray(rawCfg.allowedDomains)
          ? rawCfg.allowedDomains.map((d) => sanitizePlainText(d, 100)).filter(Boolean)
          : [],
        countryCode: sanitizePlainText(rawCfg.countryCode || 'in', 12).toLowerCase(),
        regionalHost: sanitizePlainText(rawCfg.regionalHost || 'in.jooble.org', 120),
        searchKeywords: sanitizePlainText(rawCfg.searchKeywords || '', 200),
        searchLocation: sanitizePlainText(rawCfg.searchLocation || '', 140),
        categoryTag: sanitizePlainText(rawCfg.categoryTag || '', 80),
        resultsPerPage: Math.min(50, Math.max(1, Number(rawCfg.resultsPerPage) || 20)),
        maxPagesPerSync: Math.min(5, Math.max(1, Number(rawCfg.maxPagesPerSync) || 2)),
        appIdEnvKeyName: sanitizePlainText(rawCfg.appIdEnvKeyName || '', 100),
        webhookSecretEnvKeyName: sanitizePlainText(rawCfg.webhookSecretEnvKeyName || '', 100),
        snippetOnlyMode: rawCfg.snippetOnlyMode !== false,
      };

      const isPartnerRestricted = ['linkedin_partner', 'unstop_partner'].includes(req.body.adapterType);
      const inferredMode =
        req.body.integrationMode ||
        (['greenhouse', 'lever', 'ashby'].includes(req.body.adapterType)
          ? 'official_public_board_api'
          : ['jooble', 'adzuna'].includes(req.body.adapterType)
          ? 'official_search_api'
          : isPartnerRestricted
          ? 'partner_api_gated'
          : req.body.adapterType === 'rss_feed'
          ? 'rss_feed'
          : 'partner_api_gated');

      const inferredPlatform =
        req.body.providerPlatform ||
        (req.body.adapterType === 'greenhouse'
          ? 'Greenhouse'
          : req.body.adapterType === 'lever'
          ? 'Lever'
          : req.body.adapterType === 'ashby'
          ? 'Ashby'
          : req.body.adapterType === 'jooble'
          ? 'Jooble'
          : req.body.adapterType === 'adzuna'
          ? 'Adzuna'
          : req.body.adapterType === 'linkedin_partner'
          ? 'LinkedIn'
          : req.body.adapterType === 'unstop_partner'
          ? 'Unstop'
          : req.body.name);

      const authStatus =
        req.body.approvalStatus ||
        req.body.authorizationStatus ||
        (isPartnerRestricted
          ? 'partner_approval_required'
          : cleanPerms.allowedToFetch && cleanPerms.allowedToDisplay
          ? 'approved'
          : 'pending_authorization');

      const source = await OpportunitySource.create({
        name: sanitizePlainText(req.body.name, 140),
        providerKey: String(req.body.providerKey).toLowerCase().trim(),
        providerPlatform: sanitizePlainText(inferredPlatform, 80),
        adapterType: req.body.adapterType,
        integrationMode: inferredMode,
        endpointUrl: req.body.endpointUrl ? String(req.body.endpointUrl).trim() : '',
        providerConfig: cleanCfg,
        dataUsagePermissions: cleanPerms,
        authorizationStatus: authStatus,
        // Never mark a new source as 'connected' until a real synchronization succeeds
        connectionStatus: isPartnerRestricted ? 'partner_approval_required' : 'pending_authorization',
        authEnvKeyName: req.body.authEnvKeyName ? String(req.body.authEnvKeyName).trim() : '',
        authHeaderName: req.body.authHeaderName || 'Authorization',
        authScheme: req.body.authScheme !== undefined ? String(req.body.authScheme).trim() : 'Bearer',
        enabled: req.body.enabled !== undefined ? Boolean(req.body.enabled) : true,
        autoSyncEnabled: Boolean(req.body.autoSyncEnabled),
        pollIntervalMinutes: Number(req.body.pollIntervalMinutes) || 360,
        rateLimitPerHour: Number(req.body.rateLimitPerHour) || 30,
        dailyQuotaLimit: Number(req.body.dailyQuotaLimit) || 100,
        nextScheduledSyncAt: req.body.autoSyncEnabled ? new Date() : null,
        notes: sanitizePlainText(req.body.notes, 1000),
        createdBySupabaseId: req.user.id,
      });

      return ApiResponse.created(res, 'Opportunity source connector created', {
        source: getConnectorSummary(source.toObject()),
      });
    } catch (error) {
      if (error.code === 11000) {
        return next(ApiError.conflict('An opportunity source with that providerKey already exists'));
      }
      next(error);
    }
  }

  async updateSource(req, res, next) {
    try {
      const source = await OpportunitySource.findById(req.params.sourceId);
      if (!source) throw ApiError.notFound('Opportunity source not found');

      if (req.body.endpointUrl !== undefined) {
        if (req.body.endpointUrl) {
          const check = validateSafeExternalUrl(req.body.endpointUrl);
          if (!check.valid) throw ApiError.badRequest(check.reason);
          source.endpointUrl = check.url;
        } else {
          source.endpointUrl = '';
        }
      }
      if (req.body.name !== undefined) source.name = sanitizePlainText(req.body.name, 140);
      if (req.body.authEnvKeyName !== undefined) source.authEnvKeyName = String(req.body.authEnvKeyName || '').trim();
      if (req.body.enabled !== undefined) source.enabled = Boolean(req.body.enabled);
      if (req.body.autoSyncEnabled !== undefined) {
        source.autoSyncEnabled = Boolean(req.body.autoSyncEnabled);
        source.nextScheduledSyncAt = source.autoSyncEnabled && source.enabled ? new Date() : null;
      }
      if (req.body.pollIntervalMinutes !== undefined) source.pollIntervalMinutes = Number(req.body.pollIntervalMinutes);
      if (req.body.rateLimitPerHour !== undefined) source.rateLimitPerHour = Number(req.body.rateLimitPerHour);
      if (req.body.dailyQuotaLimit !== undefined) source.dailyQuotaLimit = Number(req.body.dailyQuotaLimit);
      if (req.body.notes !== undefined) source.notes = sanitizePlainText(req.body.notes, 1000);
      if (req.body.approvalStatus !== undefined) source.authorizationStatus = req.body.approvalStatus;
      if (req.body.authorizationStatus !== undefined) source.authorizationStatus = req.body.authorizationStatus;
      if (req.body.providerConfig && typeof req.body.providerConfig === 'object') {
        const pc = req.body.providerConfig;
        const nextBoard = pc.boardToken !== undefined ? pc.boardToken : pc.boardSlug;
        source.providerConfig = {
          ...(source.providerConfig?.toObject?.() || source.providerConfig || {}),
          boardToken: nextBoard !== undefined ? sanitizePlainText(nextBoard, 140) : source.providerConfig?.boardToken || '',
          siteName: pc.siteName !== undefined ? sanitizePlainText(pc.siteName, 140) : source.providerConfig?.siteName || '',
          jobBoardName: pc.jobBoardName !== undefined ? sanitizePlainText(pc.jobBoardName, 140) : source.providerConfig?.jobBoardName || '',
          companyDisplayName:
            pc.companyDisplayName !== undefined
              ? sanitizePlainText(pc.companyDisplayName, 160)
              : source.providerConfig?.companyDisplayName || '',
          includeCompensation:
            pc.includeCompensation !== undefined ? Boolean(pc.includeCompensation) : source.providerConfig?.includeCompensation !== false,
          countryCode: pc.countryCode !== undefined ? sanitizePlainText(pc.countryCode, 12).toLowerCase() : source.providerConfig?.countryCode || 'in',
          regionalHost: pc.regionalHost !== undefined ? sanitizePlainText(pc.regionalHost, 120) : source.providerConfig?.regionalHost || 'in.jooble.org',
          searchKeywords: pc.searchKeywords !== undefined ? sanitizePlainText(pc.searchKeywords, 200) : source.providerConfig?.searchKeywords || '',
          searchLocation: pc.searchLocation !== undefined ? sanitizePlainText(pc.searchLocation, 140) : source.providerConfig?.searchLocation || '',
          categoryTag: pc.categoryTag !== undefined ? sanitizePlainText(pc.categoryTag, 80) : source.providerConfig?.categoryTag || '',
          appIdEnvKeyName: pc.appIdEnvKeyName !== undefined ? sanitizePlainText(pc.appIdEnvKeyName, 100) : source.providerConfig?.appIdEnvKeyName || '',
          webhookSecretEnvKeyName:
            pc.webhookSecretEnvKeyName !== undefined
              ? sanitizePlainText(pc.webhookSecretEnvKeyName, 100)
              : source.providerConfig?.webhookSecretEnvKeyName || '',
          snippetOnlyMode:
            pc.snippetOnlyMode !== undefined ? Boolean(pc.snippetOnlyMode) : source.providerConfig?.snippetOnlyMode !== false,
        };
      }
      if (req.body.dataUsagePermissions && typeof req.body.dataUsagePermissions === 'object') {
        const dp = req.body.dataUsagePermissions;
        source.dataUsagePermissions = {
          ...(source.dataUsagePermissions?.toObject?.() || source.dataUsagePermissions || {}),
          allowedToFetch: dp.allowedToFetch !== undefined ? Boolean(dp.allowedToFetch) : Boolean(source.dataUsagePermissions?.allowedToFetch),
          allowedToStore: dp.allowedToStore !== undefined ? Boolean(dp.allowedToStore) : Boolean(source.dataUsagePermissions?.allowedToStore),
          allowedToDisplay: dp.allowedToDisplay !== undefined ? Boolean(dp.allowedToDisplay) : Boolean(source.dataUsagePermissions?.allowedToDisplay),
          licenseReference:
            dp.licenseReference !== undefined
              ? sanitizePlainText(dp.licenseReference, 300)
              : source.dataUsagePermissions?.licenseReference || '',
          termsNotes:
            dp.termsNotes !== undefined ? sanitizePlainText(dp.termsNotes, 1000) : source.dataUsagePermissions?.termsNotes || '',
          authorizationGrantedBy: req.user.email,
          authorizationDate: new Date(),
        };
      }
      source.updatedBySupabaseId = req.user.id;

      await source.save();
      return ApiResponse.success(res, 200, 'Opportunity source updated', {
        source: getConnectorSummary(source.toObject()),
      });
    } catch (error) {
      next(error);
    }
  }

  async triggerSync(req, res, next) {
    try {
      const log = await opportunitySyncService.syncSource(req.params.sourceId, {
        triggerType: 'manual',
        triggeredBySupabaseId: req.user.id,
      });
      return ApiResponse.success(res, 200, `Synchronization finished with status: ${log.status}`, { syncLog: log });
    } catch (error) {
      next(error);
    }
  }

  async triggerTestConnection(req, res, next) {
    try {
      const result = await opportunitySyncService.testSourceConnection(req.params.sourceId);
      return ApiResponse.success(res, 200, result.reason, {
        passed: result.passed,
        status: result.status,
        reason: result.reason,
        source: getConnectorSummary(result.source.toObject()),
      });
    } catch (error) {
      next(error);
    }
  }

  async handleProviderWebhook(req, res, next) {
    try {
      const source = await OpportunitySource.findOne({ providerKey: String(req.params.providerKey || '').toLowerCase() });
      if (!source || !source.enabled) {
        throw ApiError.notFound('Webhook provider endpoint not registered or disabled');
      }
      const envKey = source.providerConfig?.webhookSecretEnvKeyName;
      const expectedSecret = envKey && process.env[envKey] ? String(process.env[envKey]).trim() : '';
      const provided = String(req.headers['x-mavi-webhook-secret'] || '').trim();
      if (
        !expectedSecret ||
        !provided ||
        expectedSecret.length !== provided.length ||
        !crypto.timingSafeEqual(Buffer.from(expectedSecret), Buffer.from(provided))
      ) {
        throw ApiError.unauthorized('Invalid webhook verification signature');
      }
      const records = Array.isArray(req.body?.items) ? req.body.items : Array.isArray(req.body) ? req.body : [];
      if (records.length === 0) {
        throw ApiError.badRequest('Webhook payload contains no opportunity items');
      }
      const syncLog = await opportunitySyncService.ingestWebhookPayload(source, records);
      return ApiResponse.success(res, 200, 'Webhook opportunities ingested', { syncLog });
    } catch (error) {
      next(error);
    }
  }

  async importApprovedFeed(req, res, next) {
    try {
      const syncLog = await opportunitySyncService.importApprovedFeed(req.user, req.body);
      return ApiResponse.created(res, 'Approved opportunity feed imported', { syncLog });
    } catch (error) {
      next(error);
    }
  }

  async listSyncLogs(req, res, next) {
    try {
      const logs = await OpportunitySyncLog.find().sort({ startedAt: -1 }).limit(50).lean();
      return ApiResponse.success(res, 200, 'Opportunity synchronization logs retrieved', { logs });
    } catch (error) {
      next(error);
    }
  }

  async listDuplicates(req, res, next) {
    try {
      const duplicates = await Opportunity.find({ duplicateStatus: 'suspected' })
        .populate('duplicateClusterId', 'title companyName sourceName status originalUrl')
        .sort({ updatedAt: -1 })
        .limit(100)
        .lean();
      return ApiResponse.success(res, 200, 'Suspected duplicate opportunities retrieved', { duplicates });
    } catch (error) {
      next(error);
    }
  }

  async resolveDuplicate(req, res, next) {
    try {
      const opp = await Opportunity.findById(req.params.id);
      if (!opp) throw ApiError.notFound('Opportunity not found');
      const { resolution } = req.body;

      if (resolution === 'merge_into_primary') {
        if (opp.duplicateClusterId) {
          const primary = await Opportunity.findById(opp.duplicateClusterId);
          if (primary) {
            for (const attr of opp.sourceAttributions || []) {
              await opportunitySyncService.appendAttribution(primary, attr);
            }
            primary.duplicateStatus = 'none';
            await primary.save();
          }
        }
        opp.duplicateStatus = 'merged';
        opp.isPrimaryDuplicate = false;
        opp.status = 'removed';
        opp.moderationNotes = `Merged as duplicate by admin ${req.user.email}`;
        await opp.save();
      } else {
        opp.duplicateStatus = 'distinct_confirmed';
        opp.isPrimaryDuplicate = true;
        opp.duplicateClusterId = null;
        opp.moderationNotes = `Confirmed distinct listing by admin ${req.user.email}`;
        await opp.save();
      }

      return ApiResponse.success(res, 200, 'Duplicate resolution saved', { opportunity: opp });
    } catch (error) {
      next(error);
    }
  }

  async listAdminListings(req, res, next) {
    try {
      const { status = '', sourceCategory = '', page = 1, limit = 25 } = req.query;
      const filter = { isPrivateUserSubmission: { $ne: true } };
      if (status) filter.status = status;
      if (sourceCategory) filter.sourceCategory = sourceCategory;
      const pNum = Math.max(1, Number(page) || 1);
      const lNum = Math.min(50, Math.max(1, Number(limit) || 25));

      const [items, total] = await Promise.all([
        Opportunity.find(filter)
          .sort({ createdAt: -1 })
          .skip((pNum - 1) * lNum)
          .limit(lNum)
          .lean(),
        Opportunity.countDocuments(filter),
      ]);

      return ApiResponse.success(res, 200, 'Admin opportunity overview retrieved', {
        items,
        total,
        page: pNum,
        limit: lNum,
        totalPages: Math.max(1, Math.ceil(total / lNum)),
      });
    } catch (error) {
      next(error);
    }
  }

  async updateListingGovernance(req, res, next) {
    try {
      const opp = await Opportunity.findById(req.params.id);
      if (!opp) throw ApiError.notFound('Opportunity not found');
      if (req.body.status !== undefined) opp.status = req.body.status;
      if (req.body.verificationStatus !== undefined) {
        opp.verificationStatus = req.body.verificationStatus;
        if (req.body.verificationStatus === 'verified') {
          opp.verifiedBySupabaseId = req.user.id;
          opp.verifiedAt = new Date();
          opp.lastVerifiedAt = new Date();
        }
      }
      if (req.body.moderationNotes !== undefined) {
        opp.moderationNotes = sanitizePlainText(req.body.moderationNotes, 1000);
      }
      await opp.save();
      return ApiResponse.success(res, 200, 'Listing governance updated', { opportunity: opp });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new OpportunityController();
