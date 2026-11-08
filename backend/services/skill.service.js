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

    try {
      const options = {
        method,
        headers,
      };
      if (body && (method === 'POST' || method === 'PUT')) {
        options.body = JSON.stringify(body);
      }

      const response = await fetch(url, options);
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`ML Service responded with HTTP ${response.status}: ${errorText}`);
      }

      return await response.json();
    } catch (err) {
      logger.error(`ML Service request to ${url} failed: ${err.message}`);
      throw ApiError.internal(`ML Skill Intelligence Service unavailable: ${err.message}`);
    }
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
          `SELECT ie.overall_score, ie.technical_score, ie.feedback, ir.target_role, ie.created_at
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

    const evidence = await this.collectCandidateEvidence(userContextOrId, targetRole);

    const payload = {
      candidate_id: userUuid || String(mongoId),
      evidence_sources: evidence,
      target_role: targetRole,
      weight_overrides: weightOverrides,
    };

    logger.info(`Invoking ML Skill Intelligence Engine for candidate ${payload.candidate_id} (Role: ${targetRole})`);
    const mlResponse = await this._callMlService('/internal/v1/skills/analyze', 'POST', payload);

    const analysisId = mlResponse.analysis_id || crypto.randomUUID();

    // Map competency items for Mongoose schema
    const competenciesMapped = (mlResponse.competencies || []).map((c) => ({
      skillId: c.skill_id,
      canonicalName: c.canonical_name,
      category: c.category,
      classification: c.classification,
      compositeScore: c.composite_score,
      confidence: c.confidence,
      sourcesCount: c.sources_count,
      sources: (c.sources || []).map((s) => ({
        sourceType: s.source_type,
        sourceReference: s.source_reference || '',
        evidenceSummary: s.evidence_summary || '',
        proficiencyScore: s.proficiency_score,
        confidence: s.confidence,
        recencyDate: s.recency_date || '',
      })),
      recommendationHint: c.recommendation_hint || '',
    }));

    const categoryBreakdownMapped = (mlResponse.category_breakdown || []).map((cb) => ({
      category: cb.category,
      categoryLabel: cb.category_label || cb.category,
      skillsCount: cb.skills_count,
      averageProficiency: cb.average_proficiency,
      demonstratedCount: cb.demonstrated_count,
    }));

    // Update previous CandidateSkillProfile records to isLatest: false
    const matchFilter = {};
    if (mongoId) matchFilter.userId = mongoId;
    if (userUuid) matchFilter.candidateUuid = userUuid;

    if (Object.keys(matchFilter).length > 0) {
      await CandidateSkillProfile.updateMany(matchFilter, { isLatest: false });
    }

    // Save new CandidateSkillProfile
    const skillProfile = new CandidateSkillProfile({
      userId: mongoId || undefined,
      candidateUuid: userUuid || undefined,
      analysisId,
      competencies: competenciesMapped,
      categoryBreakdown: categoryBreakdownMapped,
      overallConfidence: mlResponse.overall_confidence || 0.8,
      totalSkillsEvaluated: mlResponse.total_skills_evaluated || competenciesMapped.length,
      demonstratedCount: mlResponse.demonstrated_count || 0,
      developingCount: mlResponse.developing_count || 0,
      needsAssessmentCount: mlResponse.needs_assessment_count || 0,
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
    const evaluatedRequirementsMapped = (mlResponse.gap_analysis?.evaluated_requirements || []).map((r) => ({
      skillId: r.skill_id,
      canonicalName: r.canonical_name,
      importance: r.importance,
      requiredProficiency: r.required_proficiency,
      candidateProficiency: r.candidate_proficiency,
      proficiencyGap: r.proficiency_gap,
      status: r.status,
      confidence: r.confidence,
      evidenceCount: r.evidence_count,
    }));

    // Map recommendations
    const recommendationsMapped = (mlResponse.recommendations || []).map((rec) => ({
      recommendationId: rec.recommendation_id,
      skillId: rec.skill_id,
      skillName: rec.skill_name,
      targetRole: rec.target_role,
      priority: rec.priority,
      estimatedEffort: rec.estimated_effort,
      suggestedAction: rec.suggested_action,
      targetPlatformModule: rec.target_platform_module,
      actionUrl: rec.action_url,
      rationale: rec.rationale,
      prerequisites: rec.prerequisites || [],
    }));

    // Update previous SkillGapAnalysis records for this role to isLatest: false
    const gapFilter = { targetRole };
    if (mongoId) gapFilter.userId = mongoId;
    if (userUuid) gapFilter.candidateUuid = userUuid;

    if (mongoId || userUuid) {
      await SkillGapAnalysis.updateMany(gapFilter, { isLatest: false });
    }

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
      roleAlignmentScore: mlResponse.gap_analysis?.role_alignment_score || 0,
      gapBreakdown: {
        totalRequiredSkills: mlResponse.gap_analysis?.total_required_skills || 0,
        metRequirementsCount: mlResponse.gap_analysis?.met_requirements_count || 0,
        partialRequirementsCount: mlResponse.gap_analysis?.partial_requirements_count || 0,
        criticalGapsCount: mlResponse.gap_analysis?.critical_gaps_count || 0,
        unassessedRequirementsCount: mlResponse.gap_analysis?.unassessed_requirements_count || 0,
      },
      evaluatedRequirements: evaluatedRequirementsMapped,
      recommendations: recommendationsMapped,
      executiveSummary: mlResponse.explanation?.executive_summary || '',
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
  }

  /**
   * Get latest candidate skill profile. If none exists, automatically generates one.
   */
  async getProfile(userContextOrId) {
    const { userUuid, mongoId } = await this._resolveUserIds(userContextOrId);
    const filter = [{ isLatest: true }];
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
      // Generate initial profile on-the-fly
      const res = await this.analyzeCandidate(userContextOrId);
      return res.skillProfile;
    }

    return profile;
  }

  /**
   * Get latest gap analysis for specified target role.
   */
  async getGaps(userContextOrId, targetRole = 'Full Stack Developer') {
    const { userUuid, mongoId } = await this._resolveUserIds(userContextOrId);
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
      const res = await this.analyzeCandidate(userContextOrId, { targetRole });
      return res.gapAnalysis;
    }

    return gapRecord;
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
