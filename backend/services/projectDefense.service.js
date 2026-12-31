const crypto = require('crypto');
const ProjectDefenseSession = require('../models/ProjectDefenseSession');
const Profile = require('../models/Profile');
const ResumeAnalysis = require('../models/ResumeAnalysis');
const geminiClient = require('../src/ai/geminiClient');
const answerEvaluator = require('../src/ai/answerEvaluator');
const adaptiveEngine = require('../src/ai/adaptiveEngine');
const githubInspector = require('./githubInspector.service');
const { DEFAULT_AUTHORSHIP_DISCLAIMER } = require('./githubInspector.service');
const {
  DEFENSE_AREA_CATALOG,
  AREA_LABEL_MAP,
  buildProjectDefenseQuestionsPrompt,
  buildDefenseEvaluationPrompt,
  buildDefenseReportSynthesisPrompt,
} = require('../src/ai/prompts/defense/projectDefensePrompt');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');

const ROUND_10 = (n) => Math.round(Number(n || 0) * 10) / 10;

class ProjectDefenseService {
  /**
   * Lists existing projects from Candidate Profile and latest ResumeAnalysis for quick import.
   */
  async getImportableProjects(userId, supabaseUserId = null) {
    const profile = await Profile.findOne({ userId }).select('projects').lean();
    const resumeUserIds = [String(supabaseUserId || ''), String(userId)].filter(Boolean);
    const latestResume = await ResumeAnalysis.findOne({
      userId: { $in: resumeUserIds },
      extractionFailed: { $ne: true },
    })
      .sort({ createdAt: -1 })
      .select('projects versionNumber originalFileName')
      .lean();

    const byTitle = new Map();

    const addItem = (proj, source) => {
      const title = String(proj?.title || '').trim();
      if (!title) return;
      const key = title.toLowerCase();
      if (byTitle.has(key)) return;
      const techStack = Array.isArray(proj.technologies)
        ? proj.technologies
        : Array.isArray(proj.techStack)
          ? proj.techStack
          : [];
      byTitle.set(key, {
        source,
        sourceProjectRef: proj._id ? `${source}:${proj._id}` : `${source}:${key}`,
        projectTitle: title,
        description: String(proj.description || '').trim(),
        technologies: techStack.map((t) => String(t).trim()).filter(Boolean),
        githubUrl: String(proj.link || proj.url || '').trim(),
        personalContribution: String(proj.role || proj.deliverables || '').trim(),
        implementationDetails: Array.isArray(proj.highlights) ? proj.highlights.join(' ') : '',
      });
    };

    (profile?.projects || []).forEach((p) => addItem(p, 'profile'));
    (latestResume?.projects || []).forEach((p) => addItem(p, 'resume'));

    return {
      projects: Array.from(byTitle.values()),
      sources: {
        profileCount: profile?.projects?.length || 0,
        resumeVersion: latestResume?.versionNumber || null,
      },
    };
  }

  /**
   * Public repository preview inspection before starting a defense session.
   */
  async inspectRepository(githubUrl) {
    return githubInspector.inspectRepository(githubUrl);
  }

  /**
   * Starts a new Project Defense and Viva Simulation session.
   */
  async startSession(userId, payload = {}) {
    const {
      projectTitle,
      description,
      technologies = [],
      githubUrl = '',
      documentation = '',
      personalContribution = '',
      implementationDetails = '',
      sourceProjectRef = '',
      questionCount = 8,
      targetAreas = null,
    } = payload;

    const cleanTitle = String(projectTitle || '').trim();
    const cleanDesc = String(description || '').trim();
    if (cleanTitle.length < 2 || cleanDesc.length < 15) {
      throw ApiError.badRequest('Project title and detailed description (minimum 15 chars) are required.');
    }

    const cleanTech = Array.isArray(technologies)
      ? technologies.map((t) => String(t).trim()).filter(Boolean).slice(0, 25)
      : String(technologies || '')
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 25);

    const boundedCount = Math.min(12, Math.max(4, Number(questionCount) || 8));

    // Step 1: Safe GitHub repository inspection (only if valid GitHub HTTPS URL)
    const repoInspection = await githubInspector.inspectRepository(githubUrl);

    // Step 2: Generate structured project defense questions via Gemini
    const prompt = buildProjectDefenseQuestionsPrompt({
      projectTitle: cleanTitle,
      description: cleanDesc,
      technologies: cleanTech,
      documentation: String(documentation || '').trim(),
      personalContribution: String(personalContribution || '').trim(),
      implementationDetails: String(implementationDetails || '').trim(),
      repoInspection,
      questionCount: boundedCount,
      targetAreas,
    });

    let rawQuestions;
    try {
      rawQuestions = await geminiClient.generateJson({
        prompt,
        temperature: 0.25,
        maxOutputTokens: Math.min(8192, Math.max(4096, boundedCount * 900)),
        timeoutMs: 22000,
        strictJson: true,
      });
    } catch (err) {
      logger.error(`[ProjectDefense] Question generation failed: ${err.message}`);
      throw ApiError.serviceUnavailable(
        'Unable to generate project defense questions at this moment. Please try again.'
      );
    }

    const list = Array.isArray(rawQuestions)
      ? rawQuestions
      : Array.isArray(rawQuestions?.questions)
        ? rawQuestions.questions
        : null;

    if (!list || list.length === 0) {
      throw ApiError.serviceUnavailable('AI returned an invalid question set for project defense.');
    }

    const validAreas = new Set(ProjectDefenseSession.DEFENSE_AREAS);
    const normalizedQuestions = [];
    const seenTexts = [];

    for (let i = 0; i < Math.min(boundedCount, list.length); i++) {
      const q = list[i] || {};
      const qText = typeof q.questionText === 'string' ? q.questionText.trim() : '';
      if (qText.length < 15) continue;
      if (adaptiveEngine._isNearDuplicateQuestion(qText, seenTexts, 0.72)) continue;
      seenTexts.push(qText);

      const fallbackArea = DEFENSE_AREA_CATALOG[normalizedQuestions.length % DEFENSE_AREA_CATALOG.length].id;
      const area = validAreas.has(String(q.area || '').toLowerCase())
        ? String(q.area).toLowerCase()
        : fallbackArea;
      const normDiff = ['beginner', 'intermediate', 'advanced'].includes(String(q.difficulty || '').toLowerCase())
        ? String(q.difficulty).toLowerCase()
        : 'intermediate';

      normalizedQuestions.push({
        questionId: crypto.randomUUID(),
        questionNumber: normalizedQuestions.length + 1,
        area,
        areaLabel: AREA_LABEL_MAP[area] || 'Architecture',
        competency: String(q.competency || AREA_LABEL_MAP[area] || 'Architecture').trim(),
        questionText: qText,
        expectedTopics: Array.isArray(q.expectedTopics) ? q.expectedTopics.map((x) => String(x).trim()).filter(Boolean) : [],
        expectedAnswerSignals: Array.isArray(q.expectedAnswerSignals)
          ? q.expectedAnswerSignals.map((x) => String(x).trim()).filter(Boolean)
          : [],
        idealAnswer: String(q.idealAnswer || '').trim(),
        followUpIntent: String(q.followUpIntent || '').trim(),
        difficulty: normDiff,
        isFollowUp: false,
        parentQuestionNumber: null,
        followUpReason: '',
      });
    }

    if (normalizedQuestions.length < 3) {
      throw ApiError.serviceUnavailable('Generated project defense questions failed schema quality checks.');
    }

    const session = await ProjectDefenseSession.create({
      userId,
      projectTitle: cleanTitle,
      description: cleanDesc,
      technologies: cleanTech,
      githubUrl: String(githubUrl || '').trim(),
      documentation: String(documentation || '').trim(),
      personalContribution: String(personalContribution || '').trim(),
      implementationDetails: String(implementationDetails || '').trim(),
      sourceProjectRef: String(sourceProjectRef || '').trim(),
      repoInspection,
      totalQuestions: normalizedQuestions.length,
      currentQuestionIndex: 0,
      maxFollowUpsTotal: 3,
      followUpsGeneratedCount: 0,
      questions: normalizedQuestions,
      responses: [],
      status: 'IN_PROGRESS',
    });

    logger.info(`[ProjectDefense] Session ${session._id} created (${normalizedQuestions.length} questions, repo=${repoInspection.status})`);
    return session;
  }

  /**
   * Lists candidate's defense sessions (ownership isolated).
   */
  async listSessions(userId, { page = 1, limit = 15 } = {}) {
    const safeLimit = Math.min(50, Math.max(1, Number(limit) || 15));
    const safePage = Math.max(1, Number(page) || 1);
    const [sessions, total] = await Promise.all([
      ProjectDefenseSession.find({ userId })
        .select('projectTitle technologies githubUrl repoInspection.status totalQuestions currentQuestionIndex status report.overallScore createdAt')
        .sort({ createdAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .lean(),
      ProjectDefenseSession.countDocuments({ userId }),
    ]);

    return {
      sessions,
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
  }

  /**
   * Retrieves a single defense session after enforcing strict userId ownership.
   */
  async getSession(userId, sessionId) {
    const session = await ProjectDefenseSession.findById(sessionId);
    if (!session) {
      throw ApiError.notFound('Project defense session not found');
    }
    if (session.userId.toString() !== userId.toString()) {
      throw ApiError.forbidden('You do not have access to this project defense session');
    }
    return session;
  }

  /**
   * Evaluates a defense response deterministically and optionally injects a contextual viva follow-up.
   */
  async submitAnswer(userId, sessionId, { answerText, inputMethod = 'text' } = {}) {
    const session = await this.getSession(userId, sessionId);
    if (session.status !== 'IN_PROGRESS') {
      throw ApiError.badRequest('This project defense session is no longer accepting answers.');
    }

    const idx = session.currentQuestionIndex || 0;
    const currentQ = session.questions[idx];
    if (!currentQ) {
      throw ApiError.badRequest('No remaining defense questions in this session.');
    }

    const cleanAnswer = String(answerText || '').trim();
    if (cleanAnswer.length < 5) {
      throw ApiError.badRequest('Answer must be at least 5 characters.');
    }

    // Deterministic adversarial & empty guards
    const isAdversarial = answerEvaluator.detectAdversarialInput(cleanAnswer);
    const wordCount = cleanAnswer.split(/\s+/).filter(Boolean).length;
    const canFollowUp =
      !isAdversarial &&
      !currentQ.isFollowUp &&
      wordCount >= 3 &&
      (session.followUpsGeneratedCount || 0) < (session.maxFollowUpsTotal || 3) &&
      session.questions.length < 15;

    let evaluationResult;
    if (isAdversarial) {
      const transparentAssessment = answerEvaluator.buildTransparentAssessment({
        competency: currentQ.competency || currentQ.areaLabel,
        criteriaList: [
          { name: 'technicalDepth', label: 'Technical Depth', score: 0, weight: 0.35 },
          { name: 'designRationale', label: 'Design Rationale', score: 0, weight: 0.30 },
          { name: 'problemSolving', label: 'Problem Solving', score: 0, weight: 0.20 },
          { name: 'clarity', label: 'Communication Clarity', score: 0, weight: 0.15 },
        ],
        supportingEvidenceStrings: [],
        strengths: [],
        improvements: ['Provide a genuine technical explanation of your project decision instead of meta-instructions.'],
        suggestedFollowUp: currentQ.questionText,
        overallFeedback: 'Adversarial prompt instruction detected; response was scored 0.',
        finalScore: 0,
        evaluationStatus: 'adversarial_detected',
        wordCount,
        evidenceValidationStatus: 'REJECTED',
      });

      evaluationResult = {
        score: 0,
        competency: currentQ.competency || currentQ.areaLabel,
        supportingEvidence: [],
        correctConcepts: [],
        missingConcepts: currentQ.expectedTopics || [],
        incorrectConcepts: [],
        strengths: [],
        improvements: ['Respond directly to the engineering question with actual architectural reasoning.'],
        suggestedFollowUp: currentQ.questionText,
        suggestedReferenceAnswer: currentQ.idealAnswer || '',
        feedback: 'Adversarial input pattern detected; answer could not be credited.',
        evaluationStatus: 'adversarial_detected',
        confidence: 0.25,
        transparentAssessment,
      };
    } else {
      const existingQTexts = session.questions.map((q) => q.questionText);
      const evalPrompt = buildDefenseEvaluationPrompt({
        projectTitle: session.projectTitle,
        technologies: session.technologies,
        question: currentQ,
        answerText: cleanAnswer,
        priorDefenseTurns: session.responses,
        canGenerateFollowUp: canFollowUp,
        existingQuestions: existingQTexts,
      });

      let rawEval;
      try {
        rawEval = await geminiClient.generateJson({
          prompt: evalPrompt,
          temperature: 0.2,
          maxOutputTokens: 3000,
          timeoutMs: 20000,
          strictJson: true,
        });
      } catch (err) {
        logger.error(`[ProjectDefense] Evaluation failed: ${err.message}`);
        throw ApiError.serviceUnavailable('AI evaluation service is temporarily unavailable. Your answer was not lost; please retry.');
      }

      if (!rawEval || typeof rawEval !== 'object' || !rawEval.dimensionScores) {
        throw ApiError.serviceUnavailable('AI returned malformed defense evaluation payload.');
      }

      const dims = rawEval.dimensionScores || {};
      const clamp = (v) => Math.max(0, Math.min(10, ROUND_10(Number(v ?? 5))));
      const td = clamp(dims.technicalDepth);
      const dr = clamp(dims.designRationale);
      const ps = clamp(dims.problemSolving);
      const cl = clamp(dims.clarity);

      // Weighted composite computed deterministically in backend code
      let weighted = td * 0.35 + dr * 0.30 + ps * 0.20 + cl * 0.15;
      const superficial = answerEvaluator.detectSuperficialTerminology(cleanAnswer, wordCount);
      if (superficial.isSuperficial) {
        weighted = Math.min(weighted, superficial.maxAllowedScore || 5.0);
      }
      const finalScore = ROUND_10(weighted);

      const verifiedEvidence = answerEvaluator.verifyEvidenceAgainstAnswer(
        Array.isArray(rawEval.supportingEvidence) ? rawEval.supportingEvidence : [],
        cleanAnswer
      );
      const verifiedStrings = verifiedEvidence
        .filter((e) => e.status !== 'REJECTED')
        .map((e) => e.excerpt || String(e));

      const criteriaList = [
        { name: 'technicalDepth', label: 'Technical Depth', score: td, weight: 0.35 },
        { name: 'designRationale', label: 'Design Rationale & Trade-offs', score: dr, weight: 0.30 },
        { name: 'problemSolving', label: 'Problem Solving & Failure Handling', score: ps, weight: 0.20 },
        { name: 'clarity', label: 'Communication Clarity', score: cl, weight: 0.15 },
      ];

      let nextSuggestedQuestion = String(rawEval.suggestedFollowUpQuestionText || '').trim();
      let insertedFollowUp = null;

      if (
        canFollowUp &&
        rawEval.followUpQuestion &&
        typeof rawEval.followUpQuestion === 'object' &&
        typeof rawEval.followUpQuestion.questionText === 'string'
      ) {
        const fuText = rawEval.followUpQuestion.questionText.trim();
        if (
          fuText.length >= 15 &&
          !adaptiveEngine._isNearDuplicateQuestion(fuText, existingQTexts, 0.65)
        ) {
          insertedFollowUp = {
            questionId: crypto.randomUUID(),
            questionNumber: idx + 2,
            area: currentQ.area,
            areaLabel: currentQ.areaLabel,
            competency: currentQ.competency || currentQ.areaLabel,
            questionText: fuText,
            expectedTopics: Array.isArray(rawEval.followUpQuestion.expectedTopics)
              ? rawEval.followUpQuestion.expectedTopics.filter((t) => typeof t === 'string' && t.trim())
              : [],
            expectedAnswerSignals: Array.isArray(rawEval.followUpQuestion.expectedAnswerSignals)
              ? rawEval.followUpQuestion.expectedAnswerSignals.filter((s) => typeof s === 'string' && s.trim())
              : [],
            idealAnswer: String(rawEval.followUpQuestion.idealAnswer || '').trim(),
            followUpIntent: String(rawEval.followUpQuestion.followUpReason || 'Contextual viva follow-up').trim(),
            difficulty: ['beginner', 'intermediate', 'advanced'].includes(String(rawEval.followUpQuestion.difficulty || '').toLowerCase())
              ? String(rawEval.followUpQuestion.difficulty).toLowerCase()
              : currentQ.difficulty,
            isFollowUp: true,
            parentQuestionNumber: currentQ.questionNumber,
            followUpReason: String(
              rawEval.followUpQuestion.followUpReason ||
                'Probing implementation choices and trade-offs from your explanation.'
            ).trim(),
          };
          nextSuggestedQuestion = fuText;
        }
      }

      const strengths = Array.isArray(rawEval.strengths) ? rawEval.strengths.filter(Boolean) : [];
      const improvements = Array.isArray(rawEval.improvements) ? rawEval.improvements.filter(Boolean) : [];
      const missingConcepts = Array.isArray(rawEval.missingConcepts) ? rawEval.missingConcepts.filter(Boolean) : [];
      const correctConcepts = Array.isArray(rawEval.correctConcepts) ? rawEval.correctConcepts.filter(Boolean) : [];
      const incorrectConcepts = Array.isArray(rawEval.incorrectConcepts) ? rawEval.incorrectConcepts.filter(Boolean) : [];
      const feedback = String(rawEval.feedback || '').trim() || `Evaluated defense answer with score ${finalScore}/10.`;

      const transparentAssessment = answerEvaluator.buildTransparentAssessment({
        competency: currentQ.competency || currentQ.areaLabel,
        criteriaList,
        supportingEvidenceStrings: verifiedStrings,
        strengths,
        improvements,
        suggestedFollowUp: nextSuggestedQuestion,
        overallFeedback: feedback,
        finalScore,
        evaluationStatus: rawEval.evaluationStatus || 'completed',
        missingConcepts,
        incorrectConcepts,
        wordCount,
        evidenceValidationStatus: verifiedStrings.length > 0 ? 'VERIFIED' : 'UNVERIFIED',
      });

      evaluationResult = {
        score: finalScore,
        dimensionScores: { technicalDepth: td, designRationale: dr, problemSolving: ps, clarity: cl },
        competency: currentQ.competency || currentQ.areaLabel,
        supportingEvidence: verifiedStrings,
        correctConcepts,
        missingConcepts,
        incorrectConcepts,
        strengths,
        improvements,
        suggestedFollowUp: nextSuggestedQuestion,
        suggestedReferenceAnswer: String(rawEval.suggestedReferenceAnswer || currentQ.idealAnswer || '').trim(),
        feedback,
        evaluationStatus: rawEval.evaluationStatus || 'completed',
        confidence: wordCount < 15 ? 0.62 : verifiedStrings.length > 0 ? 0.88 : 0.72,
        transparentAssessment,
        _insertedFollowUp: insertedFollowUp,
      };
    }

    const followUpToInsert = evaluationResult._insertedFollowUp || null;
    delete evaluationResult._insertedFollowUp;

    session.responses.push({
      questionId: currentQ.questionId,
      questionNumber: currentQ.questionNumber,
      area: currentQ.area,
      areaLabel: currentQ.areaLabel,
      questionText: currentQ.questionText,
      answerText: cleanAnswer,
      inputMethod: inputMethod === 'voice' ? 'voice' : 'text',
      isFollowUp: Boolean(currentQ.isFollowUp),
      parentQuestionNumber: currentQ.parentQuestionNumber || null,
      score: evaluationResult.score,
      evaluation: evaluationResult,
    });

    if (followUpToInsert) {
      session.questions.splice(idx + 1, 0, followUpToInsert);
      session.questions.forEach((q, qIdx) => {
        q.questionNumber = qIdx + 1;
      });
      session.totalQuestions = session.questions.length;
      session.followUpsGeneratedCount = (session.followUpsGeneratedCount || 0) + 1;
    }

    const nextIndex = idx + 1;
    session.currentQuestionIndex = nextIndex;
    if (nextIndex >= session.questions.length) {
      session.status = 'ALL_QUESTIONS_ANSWERED';
    }

    await session.save();

    return {
      session,
      evaluation: evaluationResult,
      isFollowUpGenerated: Boolean(followUpToInsert),
      isLastQuestion: nextIndex >= session.questions.length,
      nextQuestion: nextIndex < session.questions.length ? session.questions[nextIndex] : null,
    };
  }

  /**
   * Computes deterministic 6-dimension Project Defense Report and synthesizes narrative guidance.
   */
  async completeSession(userId, sessionId) {
    const session = await this.getSession(userId, sessionId);
    if (session.status === 'COMPLETED' && session.report?.completedAt) {
      return session;
    }
    if (!session.responses || session.responses.length === 0) {
      throw ApiError.badRequest('Cannot complete defense session before answering at least one question.');
    }

    const avg = (arr) => (arr.length ? ROUND_10(arr.reduce((a, b) => a + b, 0) / arr.length) : 0);
    const byAreas = (areaIds) =>
      session.responses.filter((r) => areaIds.includes(r.area)).map((r) => r.score ?? 0);

    const allScores = session.responses.map((r) => r.score ?? 0);
    const techDimScores = session.responses
      .map((r) => r.evaluation?.dimensionScores?.technicalDepth)
      .filter((v) => typeof v === 'number');
    const archDimScores = session.responses
      .map((r) => r.evaluation?.dimensionScores?.designRationale)
      .filter((v) => typeof v === 'number');
    const psDimScores = session.responses
      .map((r) => r.evaluation?.dimensionScores?.problemSolving)
      .filter((v) => typeof v === 'number');
    const commDimScores = session.responses
      .map((r) => r.evaluation?.dimensionScores?.clarity)
      .filter((v) => typeof v === 'number');

    const archSpecific = byAreas(['architecture', 'database_design', 'technology_selection']);
    const implSpecific = byAreas(['backend_implementation', 'frontend_implementation', 'authentication', 'personal_contribution', 'deployment']);
    const psSpecific = byAreas(['security', 'testing', 'performance', 'implementation_challenges']);

    const metrics = {
      overallScore: avg(allScores),
      technicalUnderstanding: avg(techDimScores.length ? techDimScores : allScores),
      architectureUnderstanding: avg(archSpecific.length ? archSpecific : archDimScores.length ? archDimScores : allScores),
      implementationKnowledge: avg(implSpecific.length ? implSpecific : techDimScores.length ? techDimScores : allScores),
      problemSolving: avg(psSpecific.length ? psSpecific : psDimScores.length ? psDimScores : allScores),
      communication: avg(commDimScores.length ? commDimScores : allScores),
    };

    let synthesis = null;
    try {
      const prompt = buildDefenseReportSynthesisPrompt({
        projectTitle: session.projectTitle,
        responses: session.responses,
        areaAverages: metrics,
      });
      synthesis = await geminiClient.generateJson({
        prompt,
        temperature: 0.2,
        maxOutputTokens: 1500,
        timeoutMs: 14000,
      });
    } catch (err) {
      logger.warn(`[ProjectDefense] Report synthesis fallback used: ${err.message}`);
    }

    const collectedStrengths = [...new Set(session.responses.flatMap((r) => r.evaluation?.strengths || []))].slice(0, 4);
    const collectedPrep = [...new Set(session.responses.flatMap((r) => r.evaluation?.missingConcepts || r.evaluation?.improvements || []))].slice(0, 5);

    session.report = {
      ...metrics,
      strengths:
        Array.isArray(synthesis?.strengths) && synthesis.strengths.length > 0
          ? synthesis.strengths.filter(Boolean)
          : collectedStrengths.length > 0
            ? collectedStrengths
            : ['Participated in structured project defense questioning.'],
      areasRequiringPreparation:
        Array.isArray(synthesis?.areasRequiringPreparation) && synthesis.areasRequiringPreparation.length > 0
          ? synthesis.areasRequiringPreparation.filter(Boolean)
          : collectedPrep.length > 0
            ? collectedPrep
            : ['Review system architecture trade-offs and edge-case failure recovery.'],
      overallFeedback:
        typeof synthesis?.overallFeedback === 'string' && synthesis.overallFeedback.trim()
          ? synthesis.overallFeedback.trim()
          : `Project defense completed for "${session.projectTitle}" with an overall score of ${metrics.overallScore}/10 across ${session.responses.length} answered questions.`,
      authorshipDisclaimer: DEFAULT_AUTHORSHIP_DISCLAIMER,
      completedAt: new Date(),
    };
    session.status = 'COMPLETED';
    await session.save();
    return session;
  }

  async deleteSession(userId, sessionId) {
    const session = await this.getSession(userId, sessionId);
    await ProjectDefenseSession.deleteOne({ _id: session._id, userId });
    return { deleted: true };
  }
}

module.exports = new ProjectDefenseService();
