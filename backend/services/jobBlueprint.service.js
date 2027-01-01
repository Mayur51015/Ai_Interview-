const crypto = require('crypto');
const JobBlueprint = require('../models/JobBlueprint');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const SkillGapAnalysis = require('../models/SkillGapAnalysis');
const geminiClient = require('../src/ai/geminiClient');
const skillService = require('./skill.service');
const { ROLES: TAXONOMY_ROLES, findRole } = require('../utils/taxonomy');
const { buildJobBlueprintExtractionPrompt } = require('../src/ai/prompts/blueprint/blueprintPrompt');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

const cleanList = (arr, max = 25) =>
  Array.isArray(arr)
    ? [...new Set(arr.map((s) => String(s || '').trim()).filter(Boolean))].slice(0, max)
    : [];

class JobBlueprintService {
  /**
   * Cross-references candidate's latest ResumeAnalysis & SkillGapAnalysis (non-fatal)
   * against blueprint skills to report real readiness snapshots.
   */
  async _computeAlignmentSnapshots(userId, supabaseUserId, requiredSkills = [], tools = []) {
    const combinedReq = [...new Set([...requiredSkills, ...tools].map((s) => s.trim()).filter(Boolean))];
    const idCandidates = [String(supabaseUserId || ''), String(userId)].filter(Boolean);

    let resumeAlignmentSnapshot = {
      hasResume: false,
      resumeVersion: null,
      matchedSkills: [],
      missingSkills: combinedReq,
      matchPercentage: null,
      summary: 'No analyzed resume found yet. Upload a resume in Resume AI Analyzer to see skill overlap.',
    };

    try {
      const latestResume = await ResumeAnalysis.findOne({
        userId: { $in: idCandidates },
        extractionFailed: { $ne: true },
      })
        .sort({ createdAt: -1 })
        .select('versionNumber skills atsScore')
        .lean();

      if (latestResume) {
        const rawSkillsObj = latestResume.skills || {};
        const flattenedSkills = Array.isArray(rawSkillsObj)
          ? rawSkillsObj
          : Object.values(rawSkillsObj).flatMap((v) => (Array.isArray(v) ? v : []));
        const resumeSkillsLower = new Set(
          flattenedSkills.map((s) => String(s).toLowerCase().trim()).filter(Boolean)
        );
        const matched = [];
        const missing = [];
        for (const reqSkill of combinedReq) {
          const lower = reqSkill.toLowerCase();
          const hit =
            resumeSkillsLower.has(lower) ||
            [...resumeSkillsLower].some((rs) => rs.includes(lower) || lower.includes(rs));
          if (hit) matched.push(reqSkill);
          else missing.push(reqSkill);
        }
        const pct = combinedReq.length > 0 ? Math.round((matched.length / combinedReq.length) * 100) : null;
        resumeAlignmentSnapshot = {
          hasResume: true,
          resumeVersion: latestResume.versionNumber || 1,
          matchedSkills: matched,
          missingSkills: missing,
          matchPercentage: pct,
          summary:
            pct !== null
              ? `Matched ${matched.length} of ${combinedReq.length} required blueprint skills/tools (${pct}%) against Resume v${latestResume.versionNumber || 1}.`
              : `Resume v${latestResume.versionNumber || 1} linked for interview context.`,
        };
      }
    } catch (err) {
      logger.warn(`[JobBlueprint] Non-fatal resume snapshot lookup failed: ${err.message}`);
    }

    let skillGapSnapshot = {
      available: false,
      readinessScore: null,
      matchedCoreSkills: [],
      criticalMissingSkills: [],
    };

    try {
      const idFilters = [{ userId }];
      if (supabaseUserId) idFilters.push({ candidateUuid: String(supabaseUserId) });
      const latestGap = await SkillGapAnalysis.findOne({
        isLatest: true,
        $or: idFilters,
      })
        .sort({ analyzedAt: -1 })
        .select('readinessScore matchedCoreSkills criticalMissingSkills')
        .lean();

      if (latestGap) {
        skillGapSnapshot = {
          available: true,
          readinessScore: latestGap.readinessScore ?? null,
          matchedCoreSkills: latestGap.matchedCoreSkills || [],
          criticalMissingSkills: latestGap.criticalMissingSkills || [],
        };
      }
    } catch (err) {
      logger.warn(`[JobBlueprint] Non-fatal skill-gap snapshot lookup failed: ${err.message}`);
    }

    return { resumeAlignmentSnapshot, skillGapSnapshot };
  }

  /**
   * Normalizes recommendedQuestions and enforces non-empty competency on every question.
   */
  _normalizeQuestions(questions = [], technicalCompetencies = [], behavioralCompetencies = [], fallbackRole = 'Role Competency') {
    const validCategories = new Set(['technical', 'behavioral', 'communication', 'system_design', 'domain']);
    const validDiff = new Set(['beginner', 'intermediate', 'advanced']);
    const defaultComp = technicalCompetencies[0] || behavioralCompetencies[0] || fallbackRole;

    return (Array.isArray(questions) ? questions : [])
      .map((q) => {
        const questionText = String(q?.questionText || '').trim();
        if (!questionText || questionText.length < 10) return null;
        const competency = String(q?.competency || '').trim() || defaultComp;
        const category = validCategories.has(String(q?.category || '').toLowerCase())
          ? String(q.category).toLowerCase()
          : 'technical';
        const difficulty = validDiff.has(String(q?.difficulty || '').toLowerCase())
          ? String(q.difficulty).toLowerCase()
          : 'intermediate';

        return {
          questionId: String(q?.questionId || crypto.randomUUID()),
          questionText,
          competency,
          category,
          difficulty,
          rationale: String(q?.rationale || '').trim(),
          expectedTopics: cleanList(q?.expectedTopics, 8),
        };
      })
      .filter(Boolean)
      .slice(0, 15);
  }

  /**
   * Extracts a Job Preparation Blueprint from pasted JD or selected canonical Role Recommendation.
   */
  async createFromExtraction(userId, supabaseUserId, payload = {}) {
    const {
      sourceType = 'pasted_jd',
      targetRole = '',
      companyName = '',
      jobDescriptionText = '',
      roleId = '',
      applicationId = null,
    } = payload;

    const cleanJd = String(jobDescriptionText || '').trim();
    let roleFramework = null;
    let resolvedRole = String(targetRole || '').trim();

    if (sourceType === 'role_recommendation') {
      const lookupKey = String(roleId || resolvedRole || '').trim();
      let matchedTaxonomy = lookupKey ? findRole(lookupKey) : null;
      if (!matchedTaxonomy && resolvedRole) {
        matchedTaxonomy = findRole(resolvedRole);
      }

      if (!matchedTaxonomy && lookupKey) {
        const lowerKey = lookupKey.toLowerCase();
        matchedTaxonomy = TAXONOMY_ROLES.find(
          (r) =>
            r.isActive !== false &&
            ((r.role_id && r.role_id.toLowerCase() === lowerKey) ||
              (r.title && r.title.toLowerCase() === lowerKey))
        ) || null;
      }

      let matchedSkillRole = null;
      if (!matchedTaxonomy) {
        const rolesData = await skillService.getRoles();
        const roleList = Array.isArray(rolesData) ? rolesData : (rolesData?.roles || []);
        const lowerId = String(roleId || '').toLowerCase().trim();
        const lowerTitle = resolvedRole.toLowerCase();
        matchedSkillRole = roleList.find((r) => {
          const rId = String(r?.role_id || r?.id || '').toLowerCase().trim();
          const rTitle = String(r?.title || r?.role || r?.name || '').toLowerCase().trim();
          return (
            (lowerId && (rId === lowerId || rTitle === lowerId)) ||
            (lowerTitle && (rTitle === lowerTitle || rId === lowerTitle))
          );
        }) || null;

        if (matchedSkillRole) {
          matchedTaxonomy =
            findRole(matchedSkillRole.title || matchedSkillRole.role || matchedSkillRole.role_id || '') || null;
        }
      }

      const rawSource = matchedTaxonomy || matchedSkillRole;
      if (!rawSource) {
        throw ApiError.badRequest('Selected role framework was not found in the platform taxonomy.');
      }

      const resolvedTitle = String(
        rawSource.title || rawSource.role || rawSource.name || resolvedRole || ''
      ).trim();
      const resolvedSkills = Array.isArray(rawSource.skills)
        ? rawSource.skills
        : Array.isArray(rawSource.requiredSkills)
          ? rawSource.requiredSkills
          : [];

      roleFramework = {
        role_id: rawSource.role_id || rawSource.id || roleId || resolvedTitle,
        role: resolvedTitle,
        title: resolvedTitle,
        category:
          rawSource.jobFamilyName ||
          rawSource.category ||
          rawSource.seniority ||
          rawSource.track ||
          '',
        track: rawSource.track || '',
        description: rawSource.description || '',
        requiredSkills: resolvedSkills,
        recommendedSkills: Array.isArray(rawSource.recommendedSkills) ? rawSource.recommendedSkills : [],
      };
      resolvedRole = resolvedTitle;
    } else if (cleanJd.length < 30) {
      throw ApiError.badRequest('Please paste at least 30 characters of a job description.');
    }

    const prompt = buildJobBlueprintExtractionPrompt({
      sourceType,
      targetRole: resolvedRole,
      companyName: String(companyName || '').trim(),
      jobDescriptionText: cleanJd,
      roleFramework,
    });

    let raw;
    try {
      raw = await geminiClient.generateJson({
        prompt,
        temperature: 0.15,
        maxOutputTokens: 4096,
        timeoutMs: 22000,
        strictJson: true,
      });
    } catch (err) {
      logger.error(`[JobBlueprint] Extraction failed: ${err.message}`);
      throw ApiError.serviceUnavailable('AI extraction is temporarily unavailable. Please try again.');
    }

    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.technicalCompetencies)) {
      throw ApiError.serviceUnavailable('AI returned an invalid preparation blueprint schema.');
    }

    const finalRole = String(raw.targetRole || resolvedRole || 'Target Role').trim();
    const responsibilities = cleanList(raw.responsibilities, 20);
    const requiredTechnicalSkills = cleanList(raw.requiredTechnicalSkills, 30);
    const preferredSkills = cleanList(raw.preferredSkills, 20);
    const tools = cleanList(raw.tools, 25);
    const technicalCompetencies = cleanList(raw.technicalCompetencies, 12);
    const behavioralCompetencies = cleanList(raw.behavioralCompetencies, 10);
    const communicationRequirements = cleanList(raw.communicationRequirements, 10);

    const recommendedQuestions = this._normalizeQuestions(
      raw.recommendedQuestions,
      technicalCompetencies,
      behavioralCompetencies,
      finalRole
    );

    const { resumeAlignmentSnapshot, skillGapSnapshot } = await this._computeAlignmentSnapshots(
      userId,
      supabaseUserId,
      requiredTechnicalSkills,
      tools
    );

    const title =
      String(raw.title || '').trim() ||
      (companyName ? `${finalRole} — ${companyName}` : `${finalRole} Preparation Blueprint`);

    const blueprint = await JobBlueprint.create({
      userId,
      title,
      targetRole: finalRole,
      companyName: String(companyName || '').trim(),
      sourceType,
      jobDescriptionText: cleanJd,
      sourceBasis:
        String(raw.sourceBasis || '').trim() ||
        (sourceType === 'role_recommendation'
          ? `Extracted from MaVi platform role framework: ${finalRole}.`
          : 'Extracted directly from candidate-supplied Job Description text.'),
      responsibilities,
      requiredTechnicalSkills,
      preferredSkills,
      tools,
      technicalCompetencies,
      behavioralCompetencies,
      communicationRequirements,
      recommendedQuestions,
      resumeAlignmentSnapshot,
      skillGapSnapshot,
      applicationId: applicationId || null,
    });

    logger.info(`[JobBlueprint] Created blueprint ${blueprint._id} for role="${finalRole}" (${sourceType})`);
    return blueprint;
  }

  /**
   * Lists candidate's saved blueprints & JD history (strict ownership isolation).
   */
  async listBlueprints(userId, { page = 1, limit = 20 } = {}) {
    const safeLimit = Math.min(50, Math.max(1, Number(limit) || 20));
    const safePage = Math.max(1, Number(page) || 1);

    const [blueprints, total] = await Promise.all([
      JobBlueprint.find({ userId })
        .select('title targetRole companyName sourceType requiredTechnicalSkills technicalCompetencies behavioralCompetencies recommendedQuestions resumeAlignmentSnapshot.matchPercentage linkedInterviewIds applicationId createdAt updatedAt')
        .sort({ createdAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .lean(),
      JobBlueprint.countDocuments({ userId }),
    ]);

    return {
      blueprints,
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }

  /**
   * Retrieves a single blueprint verifying strict userId ownership.
   */
  async getBlueprint(userId, blueprintId) {
    const blueprint = await JobBlueprint.findById(blueprintId);
    if (!blueprint) {
      throw ApiError.notFound('Preparation blueprint not found');
    }
    if (blueprint.userId.toString() !== userId.toString()) {
      throw ApiError.forbidden('You do not have access to this preparation blueprint');
    }
    return blueprint;
  }

  /**
   * Allows student customization/editing of competencies, skills, tools, questions, and notes.
   */
  async updateBlueprint(userId, supabaseUserId, blueprintId, updates = {}) {
    const blueprint = await this.getBlueprint(userId, blueprintId);

    if (typeof updates.title === 'string' && updates.title.trim()) {
      blueprint.title = updates.title.trim().slice(0, 200);
    }
    if (typeof updates.targetRole === 'string' && updates.targetRole.trim()) {
      blueprint.targetRole = updates.targetRole.trim().slice(0, 140);
    }
    if (typeof updates.companyName === 'string') {
      blueprint.companyName = updates.companyName.trim().slice(0, 140);
    }
    if (Array.isArray(updates.responsibilities)) {
      blueprint.responsibilities = cleanList(updates.responsibilities, 25);
    }
    if (Array.isArray(updates.requiredTechnicalSkills)) {
      blueprint.requiredTechnicalSkills = cleanList(updates.requiredTechnicalSkills, 35);
    }
    if (Array.isArray(updates.preferredSkills)) {
      blueprint.preferredSkills = cleanList(updates.preferredSkills, 25);
    }
    if (Array.isArray(updates.tools)) {
      blueprint.tools = cleanList(updates.tools, 30);
    }
    if (Array.isArray(updates.technicalCompetencies)) {
      blueprint.technicalCompetencies = cleanList(updates.technicalCompetencies, 15);
    }
    if (Array.isArray(updates.behavioralCompetencies)) {
      blueprint.behavioralCompetencies = cleanList(updates.behavioralCompetencies, 15);
    }
    if (Array.isArray(updates.communicationRequirements)) {
      blueprint.communicationRequirements = cleanList(updates.communicationRequirements, 12);
    }
    if (Array.isArray(updates.recommendedQuestions)) {
      blueprint.recommendedQuestions = this._normalizeQuestions(
        updates.recommendedQuestions,
        blueprint.technicalCompetencies,
        blueprint.behavioralCompetencies,
        blueprint.targetRole
      );
    }
    if (typeof updates.userNotes === 'string') {
      blueprint.userNotes = updates.userNotes.slice(0, 4000);
    }

    const { resumeAlignmentSnapshot, skillGapSnapshot } = await this._computeAlignmentSnapshots(
      userId,
      supabaseUserId,
      blueprint.requiredTechnicalSkills,
      blueprint.tools
    );
    blueprint.resumeAlignmentSnapshot = resumeAlignmentSnapshot;
    blueprint.skillGapSnapshot = skillGapSnapshot;

    await blueprint.save();
    return blueprint;
  }

  async deleteBlueprint(userId, blueprintId) {
    const blueprint = await this.getBlueprint(userId, blueprintId);
    await JobBlueprint.deleteOne({ _id: blueprint._id, userId });
    return { deleted: true };
  }
}

module.exports = new JobBlueprintService();
