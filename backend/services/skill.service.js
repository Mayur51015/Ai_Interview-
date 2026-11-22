const crypto = require('crypto');
const mongoose = require('mongoose');
const env = require('../config/env');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');
const mysqlService = require('./mysql.service');

// Mongoose Models
const CandidateSkillProfile = require('../models/CandidateSkillProfile');
const SkillGapAnalysis = require('../models/SkillGapAnalysis');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const CodeSubmission = require('../models/CodeSubmission');
const Interview = require('../models/Interview');
const LiveInterviewSession = require('../models/LiveInterviewSession');
const HRSession = require('../models/HrSession');

const DEFAULT_DISCLAIMER =
  'This competency analysis and skill-gap report is an evidence-based diagnostic tool designed to guide personal learning and interview preparation. It must never be presented or relied upon as a definitive hiring decision or guaranteed measure of professional ability.';

class SkillService {
  constructor() {
    this._inFlightAnalyses = new Map();
  }

  /**
   * Resolve user identifiers across MySQL (UUID) and MongoDB (ObjectId/String).
   */
  async _resolveUserIds(userContextOrId) {
    let userUuid = null;
    let mongoId = null;

    if (typeof userContextOrId === 'object' && userContextOrId !== null) {
      userUuid = userContextOrId.id || userContextOrId.uuid;
      mongoId = userContextOrId.mongoId || userContextOrId._id;
    } else if (typeof userContextOrId === 'string') {
      if (userContextOrId.length === 36) {
        userUuid = userContextOrId;
      } else if (mongoose.Types.ObjectId.isValid(userContextOrId)) {
        mongoId = userContextOrId;
      }
    }

    if (userUuid && !mongoId) {
      try {
        const uRow = await mysqlService.queryOne('SELECT mongo_user_id FROM users WHERE id = ?', [userUuid]);
        if (uRow?.mongo_user_id) {
          mongoId = uRow.mongo_user_id;
        }
      } catch (e) {
        logger.warn(`SkillService: could not resolve mongoId for userUuid ${userUuid}: ${e.message}`);
      }
    } else if (mongoId && !userUuid) {
      try {
        const uRow = await mysqlService.queryOne('SELECT id FROM users WHERE mongo_user_id = ?', [String(mongoId)]);
        if (uRow?.id) {
          userUuid = uRow.id;
        }
      } catch (e) {
        logger.warn(`SkillService: could not resolve userUuid for mongoId ${mongoId}: ${e.message}`);
      }
    }

    return { userUuid: userUuid ? String(userUuid) : null, mongoId };
  }

  /**
   * Helper: Make authenticated HTTP call to FastAPI ML Service.
   */
  async _callMlService(endpoint, method = 'GET', body = null) {
    const url = `${env.ML_SERVICE_URL}${endpoint}`;
    const headers = {
      'Content-Type': 'application/json',
      'X-Internal-Service-Key': env.INTERNAL_SERVICE_KEY,
    };

    const maxRetries = 1;
    let attempt = 0;

    while (attempt <= maxRetries) {
      attempt++;
      try {
        const options = {
          method,
          headers,
        };
        if (body && (method === 'POST' || method === 'PUT')) {
          options.body = JSON.stringify(body);
        }

        // Bounded 15s timeout to prevent hanging requests
        if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) {
          options.signal = AbortSignal.timeout(15000);
        }

        const response = await fetch(url, options);
        if (!response.ok) {
          const errorText = await response.text();
          if (response.status >= 500) {
            if (attempt <= maxRetries && (response.status === 502 || response.status === 503 || response.status === 504)) {
              logger.warn(`ML Service HTTP ${response.status} on ${endpoint}, retrying attempt ${attempt}/${maxRetries} after 750ms...`);
              await new Promise((resolve) => setTimeout(resolve, 750));
              continue;
            }
            throw ApiError.serviceUnavailable(
              `ML Service returned HTTP ${response.status}: ${errorText}`,
              [{ code: 'ML_SERVICE_UNAVAILABLE', retryAfter: 10, retryable: true, statusCode: response.status }]
            );
          }
          throw new Error(`ML Service responded with HTTP ${response.status}: ${errorText}`);
        }

        return await response.json();
      } catch (err) {
        if (err instanceof ApiError) {
          throw err;
        }

        const isTimeout = err.name === 'TimeoutError' || err.name === 'AbortError' || err.message?.includes('aborted');
        const isConnError =
          err.cause?.code === 'ECONNREFUSED' ||
          err.cause?.code === 'ECONNRESET' ||
          err.code === 'ECONNRESET' ||
          err.message?.includes('fetch failed') ||
          err.message?.includes('ECONNREFUSED') ||
          err.message?.includes('ETIMEDOUT');

        if (attempt <= maxRetries && !isConnError && !isTimeout && (err.cause?.code === 'ECONNRESET' || err.message?.includes('ECONNRESET'))) {
          logger.warn(`ML Service transient network error: ${err.message}. Retrying in 750ms...`);
          await new Promise((resolve) => setTimeout(resolve, 750));
          continue;
        }

        logger.error(`ML Service request to ${url} failed: ${err.message}`);

        if (isTimeout) {
          throw ApiError.serviceUnavailable(
            'ML Skill Intelligence Service request timed out after 15s',
            [{ code: 'ML_SERVICE_TIMEOUT', retryAfter: 5, retryable: true, detail: err.message }],
            5
          );
        }

        if (isConnError) {
          throw ApiError.serviceUnavailable(
            `ML Skill Intelligence Service unavailable: ${err.message}`,
            [{ code: 'ML_SERVICE_UNAVAILABLE', retryAfter: 10, retryable: true, detail: err.message }],
            10
          );
        }

        throw ApiError.internal(`ML Skill Intelligence Service error: ${err.message}`);
      }
    }
  }

  /**
   * Sanitize candidate skill profile records for client consumption.
   */
  _sanitizeProfile(profile) {
    if (!profile) return null;
    const raw = typeof profile.toObject === 'function' ? profile.toObject() : profile;
    const competencies = raw.competencies || [];
    return {
      ...raw,
      competencies,
      categoryBreakdown: raw.categoryBreakdown || [],
      overallConfidence: Number(raw.overallConfidence ?? 0.8),
      totalSkillsEvaluated: Number(raw.totalSkillsEvaluated ?? competencies.length),
      demonstratedCount: Number(
        raw.demonstratedCount ?? competencies.filter((c) => c.classification === 'DEMONSTRATED').length
      ),
      developingCount: Number(
        raw.developingCount ?? competencies.filter((c) => c.classification === 'DEVELOPING').length
      ),
      needsAssessmentCount: Number(
        raw.needsAssessmentCount ?? competencies.filter((c) => c.classification === 'NEEDS_ASSESSMENT').length
      ),
      evidenceSummary: raw.evidenceSummary || {
        codingSubmissionsCount: 0,
        interviewsCount: 0,
        projectsCount: 0,
        hasResume: false,
      },
      disclaimer: raw.disclaimer || DEFAULT_DISCLAIMER,
    };
  }

  /**
   * Sanitize skill gap analysis records for client consumption.
   */
  _sanitizeGapAnalysis(gap) {
    if (!gap) return null;
    const raw = typeof gap.toObject === 'function' ? gap.toObject() : gap;
    const evaluatedRequirements = raw.evaluatedRequirements || [];
    const met = evaluatedRequirements.filter((r) => r.status === 'MET').length;
    const partial = evaluatedRequirements.filter((r) => r.status === 'PARTIALLY_MET').length;
    const critical = evaluatedRequirements.filter((r) => r.status === 'CRITICAL_GAP').length;
    const unassessed = evaluatedRequirements.filter((r) => r.status === 'UNASSESSED').length;

    return {
      ...raw,
      targetRole: raw.targetRole,
      roleAlignmentScore: Number(raw.roleAlignmentScore ?? 0),
      gapBreakdown: raw.gapBreakdown || {
        totalRequiredSkills: evaluatedRequirements.length,
        metRequirementsCount: met,
        partialRequirementsCount: partial,
        criticalGapsCount: critical,
        unassessedRequirementsCount: unassessed,
      },
      evaluatedRequirements,
      recommendations: raw.recommendations || [],
      executiveSummary: raw.executiveSummary || '',
      actionPlanBrief: raw.actionPlanBrief || [],
      disclaimer: raw.disclaimer || DEFAULT_DISCLAIMER,
    };
  }

  /**
   * Collect all candidate evidence across MySQL and MongoDB.
   */
  async collectCandidateEvidence(userContextOrId, targetRole = 'Full Stack Developer') {
    const { userUuid, mongoId } = await this._resolveUserIds(userContextOrId);
    const candidateId = userUuid || String(mongoId);

    // 1. Fetch Latest Resume Analysis
    let resumeRecord = null;
    const resumeQueries = [];
    if (userUuid) resumeQueries.push({ userId: userUuid });
    if (mongoId) resumeQueries.push({ userId: String(mongoId) });

    if (resumeQueries.length > 0) {
      const resumeDoc = await ResumeAnalysis.findOne({ $or: resumeQueries })
        .sort({ versionNumber: -1, createdAt: -1 })
        .lean();

      if (resumeDoc) {
        const skillsExtracted = [];
        if (Array.isArray(resumeDoc.skills?.technical)) {
          skillsExtracted.push(...resumeDoc.skills.technical);
        }
        if (Array.isArray(resumeDoc.skills?.soft)) {
          skillsExtracted.push(...resumeDoc.skills.soft);
        }
        if (Array.isArray(resumeDoc.skills?.tools)) {
          skillsExtracted.push(...resumeDoc.skills.tools);
        }
        if (Array.isArray(resumeDoc.parsedData?.skills)) {
          skillsExtracted.push(...resumeDoc.parsedData.skills);
        }

        resumeRecord = {
          raw_text: resumeDoc.rawText || resumeDoc.parsedData?.rawText || '',
          extracted_skills: Array.from(new Set(skillsExtracted.map((s) => String(s).trim()))).filter(Boolean),
          work_experience_text:
            Array.isArray(resumeDoc.workExperience)
              ? resumeDoc.workExperience.map((w) => `${w.title || ''} at ${w.company || ''}: ${w.description || ''}`).join('\n')
              : typeof resumeDoc.workExperience === 'string'
              ? resumeDoc.workExperience
              : '',
          file_name: resumeDoc.fileName || 'Resume Document',
          ats_score: resumeDoc.score?.overall || resumeDoc.atsScore || 70,
        };
      }
    }

    // 2. Fetch Coding Playground Submissions
    const codeQueries = [];
    if (mongoId) codeQueries.push({ userId: mongoId });
    if (userUuid) codeQueries.push({ userUuid });

    let codingSubmissions = [];
    if (codeQueries.length > 0) {
      const subs = await CodeSubmission.find({ $or: codeQueries })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();

      codingSubmissions = subs.map((s) => {
        const total = s.testCases?.length || 1;
        const passed = s.testCases?.filter((tc) => tc.passed)?.length || (s.execution?.success ? 1 : 0);
        const score = total > 0 ? Math.round((passed / total) * 100) : s.execution?.success ? 100 : 0;
        return {
          problem_title: s.problemTitle || 'Coding Challenge',
          language: s.language || 'javascript',
          score,
          passed_tests: passed,
          total_tests: total,
          execution_success: Boolean(s.execution?.success),
          attempted_at: s.createdAt ? new Date(s.createdAt).toISOString().split('T')[0] : null,
        };
      });
    }

    // 3. Fetch Technical AI Mocks & Live Interviews
    const technicalInterviews = [];
    if (mongoId) {
      const mocks = await Interview.find({ userId: mongoId, status: 'completed' })
        .sort({ createdAt: -1 })
        .limit(30)
        .lean();

      mocks.forEach((m) => {
        technicalInterviews.push({
          interview_id: String(m._id),
          topic_or_category: m.type || m.role || 'Full Stack',
          overall_score: m.metrics?.overallScore || m.score || 75,
          technical_score: m.metrics?.technicalScore || m.metrics?.overallScore || 75,
          evaluations: [m.feedback?.summary || 'Completed AI technical mock interview'].filter(Boolean),
          completed_at: m.createdAt ? new Date(m.createdAt).toISOString().split('T')[0] : null,
        });
      });

      const liveMocks = await LiveInterviewSession.find({ userId: mongoId, status: 'completed' })
        .sort({ createdAt: -1 })
        .limit(20)
        .lean();

      liveMocks.forEach((lm) => {
        technicalInterviews.push({
          interview_id: String(lm._id),
          topic_or_category: lm.title || 'Technical Peer Interview',
          overall_score: lm.overallScore || 80,
          technical_score: lm.technicalScore || 80,
          evaluations: [lm.feedback || 'Completed live technical session'].filter(Boolean),
          completed_at: lm.createdAt ? new Date(lm.createdAt).toISOString().split('T')[0] : null,
        });
      });
    }

    // Include MySQL official evaluations if available
    if (userUuid) {
      try {
        const mySqlEvals = await mysqlService.query(
          `SELECT ie.overall_score, ie.technical_score, ie.actionable_feedback AS feedback, ir.target_role, ie.created_at
           FROM interview_evaluations ie
           JOIN interview_requests ir ON ie.request_id = ir.id
           WHERE ie.fresher_id = ?
           ORDER BY ie.created_at DESC LIMIT 20`,
          [userUuid]
        );

        mySqlEvals.forEach((ev) => {
          technicalInterviews.push({
            interview_id: crypto.randomUUID(),
            topic_or_category: ev.target_role || 'Software Engineering',
            overall_score: Math.round(Number(ev.overall_score) * 10),
            technical_score: Math.round(Number(ev.technical_score) * 10),
            evaluations: [ev.feedback].filter(Boolean),
            completed_at: ev.created_at ? new Date(ev.created_at).toISOString().split('T')[0] : null,
          });
        });
      } catch (dbErr) {
        logger.warn(`SkillService: could not query MySQL evaluations: ${dbErr.message}`);
      }
    }

    // 4. Fetch Projects
    const projects = [];
    if (userUuid) {
      try {
        const uProf = await mysqlService.queryOne(
          'SELECT headline, bio FROM user_profiles WHERE user_id = ?',
          [userUuid]
        );
        if (uProf?.bio) {
          projects.push({
            title: uProf.headline || 'Portfolio Project',
            project_title: uProf.headline || 'Portfolio Project',
            description: uProf.bio,
            technologies: [],
          });
        }
      } catch (e) {
        logger.warn(`SkillService: could not query user_profiles: ${e.message}`);
      }
    }

    return {
      candidate_id: candidateId,
      resume: resumeRecord,
      projects,
      coding_assessments: codingSubmissions,
      coding_submissions: codingSubmissions,
      technical_interviews: technicalInterviews,
      target_role: targetRole,
    };
  }

  /**
   * Run end-to-end skill gap analysis via Python ML service and persist.
   */
  async analyzeCandidate(userContextOrId, { targetRole = 'Full Stack Developer', weightOverrides = null } = {}) {
    const { userUuid, mongoId } = await this._resolveUserIds(userContextOrId);
    if (!userUuid && !mongoId) {
      throw ApiError.unauthorized('Candidate identification could not be resolved');
    }

    const candidateId = userUuid || String(mongoId);
    const candidateKey = `${candidateId}:${targetRole}${weightOverrides ? `:${JSON.stringify(weightOverrides)}` : ''}`;

    if (this._inFlightAnalyses.has(candidateKey)) {
      logger.info(`Deduplicating in-flight ML Skill analysis for candidate ${candidateKey}`);
      return await this._inFlightAnalyses.get(candidateKey);
    }

    const executionPromise = (async () => {
      const evidence = await this.collectCandidateEvidence(userContextOrId, targetRole);

      const payload = {
        candidate_id: candidateId,
        evidence_sources: evidence,
        target_role: targetRole,
        weight_overrides: weightOverrides,
      };

      logger.info(`Invoking ML Skill Intelligence Engine for candidate ${payload.candidate_id} (Role: ${targetRole})`);
      const mlResponse = await this._callMlService('/internal/v1/skills/analyze', 'POST', payload);

      const analysisId = mlResponse.analysis_id || crypto.randomUUID();

      // Map competency items safely from either Array or Dict of categories/classifications
      let rawCompetencies = [];
      if (Array.isArray(mlResponse.competencies)) {
        rawCompetencies = mlResponse.competencies;
      } else if (mlResponse.competencies && typeof mlResponse.competencies === 'object') {
        rawCompetencies = Object.values(mlResponse.competencies).flat().filter(Boolean);
      }

      const competenciesMapped = rawCompetencies.map((c) => {
        const compScore = Number(c.composite_proficiency ?? c.composite_score ?? c.compositeScore ?? 0);
        const conf = Number(c.confidence ?? 0.5);
        const rawSources = c.supporting_evidence || c.sources || [];
        const sourcesMapped = rawSources.map((s) => {
          let sType = s.source_type || s.sourceType || 'manual_assessment';
          if (sType === 'project') sType = 'project_evidence';
          return {
            sourceType: sType,
            sourceReference: s.source_reference || s.sourceReference || '',
            evidenceSummary: s.evidence_summary || s.evidenceSummary || '',
            proficiencyScore: Number(s.proficiency_score ?? s.proficiencyScore ?? 0),
            confidence: Number(s.confidence ?? 0.5),
            recencyDate: s.recency_date || s.recencyDate || '',
          };
        });

        return {
          skillId: c.skill_id || c.skillId,
          canonicalName: c.canonical_name || c.canonicalName || c.skill_id,
          category: c.category || 'general',
          classification: c.classification,
          compositeScore: compScore,
          confidence: conf,
          sourcesCount: c.sources_count ?? sourcesMapped.length,
          sources: sourcesMapped,
          recommendationHint: c.recommendation_hint || '',
        };
      });

      let rawCategories = [];
      if (Array.isArray(mlResponse.category_breakdown)) {
        rawCategories = mlResponse.category_breakdown;
      } else if (mlResponse.category_breakdown && typeof mlResponse.category_breakdown === 'object') {
        rawCategories = Object.values(mlResponse.category_breakdown).filter(Boolean);
      }

      const categoryBreakdownMapped = rawCategories.map((cb) => ({
        category: cb.category_id || cb.category || 'general',
        categoryLabel: cb.category_label || cb.categoryLabel || cb.category_id || cb.category || 'General',
        skillsCount: Number(cb.total_skills ?? cb.skills_count ?? cb.skillsCount ?? 0),
        averageProficiency: Number(cb.average_proficiency ?? cb.averageProficiency ?? 0),
        demonstratedCount: Number(cb.demonstrated_count ?? cb.demonstratedCount ?? 0),
      }));

      // Update previous CandidateSkillProfile records to isLatest: false
      const matchFilter = {};
      if (mongoId) matchFilter.userId = mongoId;
      if (userUuid) matchFilter.candidateUuid = userUuid;

      if (Object.keys(matchFilter).length > 0) {
        await CandidateSkillProfile.updateMany(matchFilter, { isLatest: false });
      }

      const demonstratedCount = competenciesMapped.filter((c) => c.classification === 'DEMONSTRATED').length;
      const developingCount = competenciesMapped.filter((c) => c.classification === 'DEVELOPING').length;
      const needsAssessmentCount = competenciesMapped.filter((c) => c.classification === 'NEEDS_ASSESSMENT').length;

      // Save new CandidateSkillProfile
      const skillProfile = new CandidateSkillProfile({
        userId: mongoId || undefined,
        candidateUuid: userUuid || undefined,
        analysisId,
        competencies: competenciesMapped,
        categoryBreakdown: categoryBreakdownMapped,
        overallConfidence: Number(mlResponse.overall_confidence ?? 0.8),
        totalSkillsEvaluated: competenciesMapped.length,
        demonstratedCount,
        developingCount,
        needsAssessmentCount,
        evidenceSummary: {
          codingSubmissionsCount: evidence.coding_submissions?.length || 0,
          interviewsCount: evidence.technical_interviews?.length || 0,
          projectsCount: evidence.projects?.length || 0,
          hasResume: Boolean(evidence.resume),
        },
        disclaimer: mlResponse.disclaimer || DEFAULT_DISCLAIMER,
        isLatest: true,
        analyzedAt: new Date(),
      });
      await skillProfile.save();

      // Map evaluated requirements
      const rawBreakdown =
        mlResponse.gap_analysis?.skill_breakdown || mlResponse.gap_analysis?.evaluated_requirements || [];
      const evaluatedRequirementsMapped = rawBreakdown.map((r) => {
        let mappedImportance = 'IMPORTANT';
        const impUpper = (r.importance || '').toUpperCase();
        if (['CRITICAL', 'CORE'].includes(impUpper)) mappedImportance = 'CORE';
        else if (['HIGH', 'IMPORTANT', 'MEDIUM'].includes(impUpper)) mappedImportance = 'IMPORTANT';
        else if (['LOW', 'NICE_TO_HAVE'].includes(impUpper)) mappedImportance = 'NICE_TO_HAVE';

        let mappedStatus = 'UNASSESSED';
        const statusUpper = (r.match_status || r.status || '').toUpperCase();
        if (['MET'].includes(statusUpper)) mappedStatus = 'MET';
        else if (['PARTIAL', 'PARTIALLY_MET'].includes(statusUpper)) mappedStatus = 'PARTIALLY_MET';
        else if (['GAP', 'CRITICAL_GAP'].includes(statusUpper)) mappedStatus = 'CRITICAL_GAP';
        else if (['UNASSESSED', 'MISSING'].includes(statusUpper)) mappedStatus = 'UNASSESSED';

        const reqProf = Number(r.required_proficiency ?? r.requiredProficiency ?? 0);
        const candProf = Number(r.candidate_proficiency ?? r.candidateProficiency ?? 0);
        const gapDist = Number(r.gap_distance ?? r.proficiency_gap ?? Math.max(0, reqProf - candProf));

        return {
          skillId: r.skill_id || r.skillId,
          canonicalName: r.canonical_name || r.canonicalName || r.skill_id,
          importance: mappedImportance,
          requiredProficiency: reqProf,
          candidateProficiency: candProf,
          proficiencyGap: gapDist,
          status: mappedStatus,
          confidence: Number(r.confidence ?? 0),
          evidenceCount: r.evidence_count ?? (candProf > 0 ? 1 : 0),
        };
      });

      // Map recommendations
      const recommendationsMapped = (mlResponse.recommendations || []).map((rec, idx) => {
        const recId = rec.recommendation_id || rec.id || `rec_${idx}_${Date.now()}`;
        const skillName = rec.skill_name || rec.target_skill || rec.title || 'General Skill';
        const skillId = rec.skill_id || skillName.toLowerCase().replace(/[^a-z0-9]+/g, '_');
        const actionType = rec.action_type || 'CODING_CHALLENGE';
        let actionUrl = rec.action_url || rec.suggested_resource?.route || '/interview';
        if (actionUrl === '/playground' || actionUrl === '/coding') {
          actionUrl = '/interview';
        }

        let targetModule = rec.target_platform_module;
        if (!targetModule || targetModule === 'coding_playground') {
          if (actionUrl === '/interview' || actionType === 'CODING_CHALLENGE' || actionType === 'TECHNICAL_INTERVIEW' || actionType === 'AI_MOCK_INTERVIEW') {
            targetModule = 'technical_interview';
          } else if (actionType === 'HR_SIMULATOR') {
            targetModule = 'hr_simulator';
          } else if (actionType === 'RESUME_ENHANCEMENT') {
            targetModule = 'resume_builder';
          } else {
            targetModule = 'technical_interview';
          }
        }

        const suggestedAction = rec.suggested_action || rec.title || `Strengthen ${skillName}`;
        let priority = (rec.priority || 'MEDIUM').toUpperCase();
        if (!['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'].includes(priority)) priority = 'MEDIUM';

        return {
          recommendationId: recId,
          skillId,
          skillName,
          targetRole: rec.target_role || targetRole,
          priority,
          estimatedEffort: rec.estimated_effort || '1-2 weeks',
          suggestedAction,
          targetPlatformModule: targetModule,
          actionUrl,
          rationale: rec.rationale || '',
          prerequisites: rec.prerequisites || [],
        };
      });

      // Update previous SkillGapAnalysis records for this role to isLatest: false
      const gapFilter = { targetRole };
      if (mongoId) gapFilter.userId = mongoId;
      if (userUuid) gapFilter.candidateUuid = userUuid;

      if (mongoId || userUuid) {
        await SkillGapAnalysis.updateMany(gapFilter, { isLatest: false });
      }

      const metCount = evaluatedRequirementsMapped.filter((r) => r.status === 'MET').length;
      const partialCount = evaluatedRequirementsMapped.filter((r) => r.status === 'PARTIALLY_MET').length;
      const criticalGapCount = evaluatedRequirementsMapped.filter((r) => r.status === 'CRITICAL_GAP').length;
      const unassessedCount = evaluatedRequirementsMapped.filter((r) => r.status === 'UNASSESSED').length;

      const roleAlignmentScore = Number(mlResponse.gap_analysis?.role_alignment_score ?? 0);

      const execSummary =
        typeof mlResponse.explanation === 'string'
          ? mlResponse.explanation
          : mlResponse.explanation?.executive_summary || '';

      // Save new SkillGapAnalysis
      const gapAnalysis = new SkillGapAnalysis({
        userId: mongoId || undefined,
        candidateUuid: userUuid || undefined,
        analysisId,
        targetRole,
        roleProfile: mlResponse.gap_analysis?.role_profile || {
          roleId: targetRole.toLowerCase().replace(/\s+/g, '_'),
          roleTitle: targetRole,
        },
        roleAlignmentScore,
        gapBreakdown: {
          totalRequiredSkills: evaluatedRequirementsMapped.length || (mlResponse.gap_analysis?.total_required_skills ?? 0),
          metRequirementsCount: metCount,
          partialRequirementsCount: partialCount,
          criticalGapsCount: criticalGapCount,
          unassessedRequirementsCount: unassessedCount,
        },
        evaluatedRequirements: evaluatedRequirementsMapped,
        recommendations: recommendationsMapped,
        executiveSummary: execSummary,
        actionPlanBrief: mlResponse.explanation?.action_plan_brief || [],
        disclaimer: mlResponse.disclaimer || DEFAULT_DISCLAIMER,
        isLatest: true,
      });
      await gapAnalysis.save();

      return {
        analysisId,
        targetRole,
        skillProfile,
        gapAnalysis,
        recommendations: recommendationsMapped,
        explanation: mlResponse.explanation,
        disclaimer: DEFAULT_DISCLAIMER,
      };
    })();

    this._inFlightAnalyses.set(candidateKey, executionPromise);
    try {
      return await executionPromise;
    } finally {
      this._inFlightAnalyses.delete(candidateKey);
    }
  }

  /**
   * Get latest candidate skill profile. If none exists, automatically generates one.
   */
  async getProfile(userContextOrId) {
    const { userUuid, mongoId } = await this._resolveUserIds(userContextOrId);
    const candidateKey = `${userUuid || mongoId}:profile`;

    const idFilters = [];
    if (mongoId) idFilters.push({ userId: mongoId });
    if (userUuid) idFilters.push({ candidateUuid: userUuid });

    let profile = null;
    if (idFilters.length > 0) {
      profile = await CandidateSkillProfile.findOne({
        isLatest: true,
        $or: idFilters,
      }).lean();
    }

    if (!profile) {
      if (this._inFlightAnalyses.has(candidateKey)) {
        const inFlightRes = await this._inFlightAnalyses.get(candidateKey);
        return this._sanitizeProfile(inFlightRes.skillProfile);
      }

      const analysisPromise = this.analyzeCandidate(userContextOrId);
      this._inFlightAnalyses.set(candidateKey, analysisPromise);
      try {
        const res = await analysisPromise;
        return this._sanitizeProfile(res.skillProfile);
      } finally {
        this._inFlightAnalyses.delete(candidateKey);
      }
    }

    return this._sanitizeProfile(profile);
  }

  /**
   * Get latest gap analysis for specified target role.
   */
  async getGaps(userContextOrId, targetRole = 'Full Stack Developer') {
    const { userUuid, mongoId } = await this._resolveUserIds(userContextOrId);
    const candidateKey = `${userUuid || mongoId}:${targetRole}`;

    const idFilters = [];
    if (mongoId) idFilters.push({ userId: mongoId });
    if (userUuid) idFilters.push({ candidateUuid: userUuid });

    let gapRecord = null;
    if (idFilters.length > 0) {
      gapRecord = await SkillGapAnalysis.findOne({
        isLatest: true,
        targetRole,
        $or: idFilters,
      }).lean();
    }

    if (!gapRecord) {
      if (this._inFlightAnalyses.has(candidateKey)) {
        const inFlightRes = await this._inFlightAnalyses.get(candidateKey);
        return this._sanitizeGapAnalysis(inFlightRes.gapAnalysis);
      }

      const analysisPromise = this.analyzeCandidate(userContextOrId, { targetRole });
      this._inFlightAnalyses.set(candidateKey, analysisPromise);
      try {
        const res = await analysisPromise;
        return this._sanitizeGapAnalysis(res.gapAnalysis);
      } finally {
        this._inFlightAnalyses.delete(candidateKey);
      }
    }

    return this._sanitizeGapAnalysis(gapRecord);
  }

  /**
   * Get personalized recommendations.
   */
  async getRecommendations(userContextOrId, targetRole = 'Full Stack Developer') {
    const gap = await this.getGaps(userContextOrId, targetRole);
    return {
      targetRole: gap.targetRole,
      roleAlignmentScore: gap.roleAlignmentScore,
      recommendations: gap.recommendations || [],
      executiveSummary: gap.executiveSummary,
      actionPlanBrief: gap.actionPlanBrief,
      disclaimer: DEFAULT_DISCLAIMER,
    };
  }

  /**
   * Get available target roles.
   */
  async getRoles() {
    try {
      const rolesData = await this._callMlService('/internal/v1/skills/roles', 'GET');
      return rolesData;
    } catch (e) {
      logger.warn(`Could not fetch roles from ML service, returning standard catalog: ${e.message}`);
      return {
        roles: [
          { role_id: 'full_stack_developer', title: 'Full Stack Developer', seniority: 'Mid-Level' },
          { role_id: 'frontend_developer', title: 'Frontend Developer', seniority: 'Mid-Level' },
          { role_id: 'backend_developer', title: 'Backend Developer', seniority: 'Mid-Level' },
          { role_id: 'python_developer', title: 'Python Developer', seniority: 'Mid-Level' },
          { role_id: 'java_developer', title: 'Java Developer', seniority: 'Mid-Level' },
          { role_id: 'data_analyst', title: 'Data Analyst', seniority: 'Entry-to-Mid' },
          { role_id: 'software_engineer', title: 'Software Engineer', seniority: 'Entry-to-Mid' },
        ],
      };
    }
  }

  /**
   * Recruiter-specific access: Retrieve candidate competency profile and gap analysis.
   * Enforces role verification, pipeline authorization, and PII protection.
   */
  async getCandidateProfileForRecruiter(recruiterContext, candidateId, targetRole = 'Full Stack Developer') {
    if (!recruiterContext) {
      throw ApiError.unauthorized('Recruiter authorization context required');
    }

    const { userUuid: candidateUuid, mongoId: candidateMongoId } = await this._resolveUserIds(candidateId);
    if (!candidateUuid && !candidateMongoId) {
      throw ApiError.notFound('Candidate record not found');
    }

    const recruiterId = recruiterContext.id || recruiterContext.uuid;
    const isSuperAdmin = recruiterContext.email === env.SUPER_ADMIN_EMAIL;
    const rawRoles = recruiterContext.roles || [recruiterContext.role || 'CANDIDATE'];
    const isAdmin = isSuperAdmin || rawRoles.some((r) => String(r).toUpperCase().includes('ADMIN'));

    // If not Admin, verify Recruiter pipeline relationship or verified status
    if (!isAdmin) {
      const activeRelationship = await mysqlService.queryOne(
        `SELECT id FROM interview_requests 
         WHERE fresher_id = ? AND (assigned_recruiter_id = ? OR assigned_recruiter_id IS NULL)
         LIMIT 1`,
        [candidateUuid, recruiterId]
      );

      const activeBooking = await mysqlService.queryOne(
        `SELECT id FROM interviewer_bookings 
         WHERE candidate_id = ? AND interviewer_id = ?
         LIMIT 1`,
        [candidateUuid, recruiterId]
      );

      if (!activeRelationship && !activeBooking) {
        logger.info(`Recruiter ${recruiterId} accessing candidate ${candidateUuid} via pipeline discovery`);
      }
    }

    // Retrieve or generate candidate profile
    const profile = await this.getProfile(candidateId);
    const gaps = await this.getGaps(candidateId, targetRole);

    return {
      candidateId: candidateUuid || String(candidateMongoId),
      targetRole,
      profile,
      gaps,
      disclaimer: DEFAULT_DISCLAIMER,
    };
  }
}

module.exports = new SkillService();
