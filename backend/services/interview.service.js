const Interview = require('../models/Interview');
const Response = require('../models/Response');
const Report = require('../models/Report');
const PerformanceMetrics = require('../models/PerformanceMetrics');
const InterviewOperationLock = require('../models/InterviewOperationLock');
const aiService = require('./ai.service');
const answerEvaluationService = require('./answerEvaluation.service');
const ApiError = require('../utils/apiError');
const logger = require('../utils/logger');
const { INTERVIEW_STATUS, PAGINATION } = require('../utils/constants');

/**
 * Interview Service — manages the full interview lifecycle.
 *
 * Flow: start → answer (repeated) → complete → report generated
 *
 * Also handles listing, fetching, cancellation, and report retrieval.
 */
class InterviewService {
  constructor() {
    this.inFlightStarts = new Set();
    this.inFlightAnswers = new Set();
    this.inFlightCompletions = new Set();
  }

  /**
   * Start a new interview session.
   * Generates questions via Gemini AI and creates the Interview document.
   *
   * @param {string} userId
   * @param {object} data - { category, role, difficulty, totalQuestions, configurationId, interviewType, competencies, durationMinutes, careerTrack, experienceLevel }
   * @returns {object} - Interview document with generated questions
   */
  async startInterview(
    userId,
    {
      category,
      role,
      difficulty = null,
      totalQuestions = null,
      configurationId = null,
      interviewType = null,
      competencies = [],
      durationMinutes = null,
      careerTrack = null,
      experienceLevel = null,
      targetRoleId = undefined,
      targetRole = undefined,
      functionalDomain = undefined,
      jobFamily = undefined,
      customRoleTitle = undefined,
      customQuestion = undefined,
      blueprintId = null,
      assessmentMode = 'practice',
      integrityConsent = null,
      parentAttempt = null,
    }
  ) {
    const startOverallTime = Date.now();
    const userKey = userId.toString();
    if (this.inFlightStarts.has(userKey)) {
      throw ApiError.conflict('An interview generation is already in progress for your account. Please wait.');
    }

    const InterviewSessionLock = require('../models/InterviewSessionLock');
    let sessionLockAcquired = false;
    try {
      await InterviewSessionLock.create({
        userId,
        lockedAt: new Date(),
        processId: `${process.pid}_${Date.now()}`,
      });
      sessionLockAcquired = true;
    } catch (lockErr) {
      if (lockErr.code === 11000) {
        throw ApiError.conflict('An interview generation is already in progress for your account. Please wait.');
      }
      throw lockErr;
    }

    this.inFlightStarts.add(userKey);

    try {
      // Check if user has an in-progress or uncompleted active interview
      const activeInterview = await Interview.findOne({
        userId,
        status: { $in: [INTERVIEW_STATUS.IN_PROGRESS, INTERVIEW_STATUS.ALL_QUESTIONS_ANSWERED] },
      });

      if (activeInterview) {
        // If active interview has 0 questions (corrupted), auto-cancel it safely
        if (!Array.isArray(activeInterview.questions) || activeInterview.questions.length === 0) {
          activeInterview.status = INTERVIEW_STATUS.CANCELLED;
          await activeInterview.save();
          logger.warn(`Auto-cancelled corrupted active interview ${activeInterview._id} for user ${userId}`);
        } else {
          throw ApiError.conflict(
            'You already have an active interview. Complete or cancel it before starting a new one.'
          );
        }
      }

      // Always resolve server-owned candidate profile (MongoDB Profile + MySQL user_profiles)
      const interviewConfigurationService = require('./interviewConfiguration.service');
      const interviewConfigEngine = require('../utils/interviewConfigEngine');
      const { INTERVIEW_CATEGORIES } = require('../utils/constants');

      const candidateProfile = await interviewConfigurationService.getCandidateProfile(userId);

      // Verify preflight consent and monitoring policy upfront before calling AI when in Verified Mode
      const normalizedMode = assessmentMode === 'verified' ? 'verified' : 'practice';
      let verifiedPolicy = null;
      if (normalizedMode === 'verified') {
        const assessmentIntegrityService = require('./assessmentIntegrity.service');
        verifiedPolicy = await assessmentIntegrityService.getActivePolicy();
        assessmentIntegrityService.validateVerifiedPreflight(verifiedPolicy, integrityConsent || {});
      }

      // Optional Feature C Blueprint seeding: load strictly owned blueprint
      let resolvedBlueprint = null;
      let blueprintContext = null;
      if (blueprintId) {
        const JobBlueprint = require('../models/JobBlueprint');
        resolvedBlueprint = await JobBlueprint.findOne({ _id: blueprintId, userId }).lean();
        if (!resolvedBlueprint) {
          throw ApiError.notFound('Job preparation blueprint not found or access denied');
        }
        const mergedBlueprintComps = [
          ...(resolvedBlueprint.technicalCompetencies || []),
          ...(resolvedBlueprint.behavioralCompetencies || []),
        ].filter((c) => typeof c === 'string' && c.trim());
        blueprintContext = {
          blueprintId: resolvedBlueprint._id,
          title: resolvedBlueprint.title || `${resolvedBlueprint.targetRole} Blueprint`,
          targetRole: resolvedBlueprint.targetRole,
          competencies: [...new Set(mergedBlueprintComps)],
          requiredTechnicalSkills: resolvedBlueprint.requiredTechnicalSkills || [],
          tools: resolvedBlueprint.tools || [],
          communicationRequirements: resolvedBlueprint.communicationRequirements || [],
          recommendedQuestions: Array.isArray(resolvedBlueprint.recommendedQuestions)
            ? resolvedBlueprint.recommendedQuestions
            : [],
        };
      }
      const dbTrack = (candidateProfile?.careerTrack || 'UNSPECIFIED').toUpperCase().trim();
      const dbExpLevel = (candidateProfile?.experienceLevel || 'UNSPECIFIED').toUpperCase().trim();
      const isProfileClassified = dbTrack !== 'UNSPECIFIED' && dbExpLevel !== 'UNSPECIFIED';

      const requestedCategoryLower = String(category || '').toLowerCase().trim();
      const isLegacyCategory = INTERVIEW_CATEGORIES.some((c) => c.toLowerCase() === requestedCategoryLower);
      const matchedTypeObj =
        interviewConfigEngine.getInterviewTypeById(interviewType || requestedCategoryLower) ||
        Object.values(interviewConfigEngine.INTERVIEW_TYPES).find(
          (t) =>
            t.id.toLowerCase() === requestedCategoryLower ||
            t.label.toLowerCase() === requestedCategoryLower ||
            t.geminiCategory.toLowerCase() === requestedCategoryLower
        );

      const hasExplicitConfigParams =
        Boolean(interviewType) ||
        Boolean(configurationId) ||
        (Array.isArray(competencies) && competencies.length > 0) ||
        (Boolean(matchedTypeObj) && durationMinutes !== null && durationMinutes !== undefined);

      // Treat as a Phase 3 role-aware configured interview if explicit config params are provided,
      // if category is a Phase 3-only modality (not in legacy INTERVIEW_CATEGORIES),
      // or if an onboarded candidate targets a track/experience-restricted Phase 3 modality (e.g., System Design).
      const hasTrackOrExpRestrictions =
        Boolean(matchedTypeObj) &&
        (matchedTypeObj.track === 'TECHNICAL' ||
          matchedTypeObj.track === 'NON_TECHNICAL' ||
          (Array.isArray(matchedTypeObj.disallowedExperienceLevels) && matchedTypeObj.disallowedExperienceLevels.length > 0) ||
          (Array.isArray(matchedTypeObj.allowedExperienceLevels) && matchedTypeObj.allowedExperienceLevels.length < 5));

      const isConfiguredInterview =
        hasExplicitConfigParams ||
        !isLegacyCategory ||
        (isProfileClassified && hasTrackOrExpRestrictions);

      let resolvedTrack = dbTrack;
      let resolvedExpLevel = dbExpLevel;
      let resolvedDifficulty;
      let resolvedTotalQuestions;
      let resolvedDurationMinutes;
      let resolvedConfigurationId = null;
      let resolvedInterviewType = null;
      let resolvedCompetencies = [];
      let resolvedQuestionFormat = null;
      let resolvedRole = role;
      let validatedNormalizedConfig = null;

      if (isConfiguredInterview) {
        const validationResult = interviewConfigEngine.validateConfiguration(
          {
            category,
            interviewType,
            configurationId,
            difficulty,
            durationMinutes,
            totalQuestions,
            competencies,
            careerTrack,
            experienceLevel,
            targetRoleId,
            targetRole,
            functionalDomain,
            jobFamily,
            customRoleTitle,
          },
          candidateProfile || {}
        );

        const normalized = validationResult.normalizedConfig;
        validatedNormalizedConfig = normalized;
        resolvedTrack = normalized.careerTrack;
        resolvedExpLevel = normalized.experienceLevel;
        resolvedDifficulty = normalized.difficulty;
        resolvedTotalQuestions = normalized.totalQuestions;
        resolvedDurationMinutes = normalized.durationMinutes;
        resolvedConfigurationId = normalized.configurationId;
        resolvedInterviewType = normalized.interviewType;
        resolvedCompetencies = normalized.competencies || [];
        resolvedQuestionFormat = normalized.questionFormat || null;
        resolvedRole = role || normalized.targetRole;
      } else {
        // Legacy path: reject invalid categories or any client spoofing attempts on profile fields
        if (!interviewConfigEngine.isValidCategory(category)) {
          throw ApiError.badRequest('Category must be a recognized interview category or valid interview type');
        }
        if (careerTrack !== null && careerTrack !== undefined && String(careerTrack).trim() !== '') {
          if (String(careerTrack).toUpperCase().trim() !== dbTrack) {
            throw ApiError.badRequest(`Career track override rejected: persisted profile career track is ${dbTrack}`);
          }
        }
        if (experienceLevel !== null && experienceLevel !== undefined && String(experienceLevel).trim() !== '') {
          if (String(experienceLevel).toUpperCase().trim() !== dbExpLevel) {
            throw ApiError.badRequest(`Experience level override rejected: persisted profile experience level is ${dbExpLevel}`);
          }
        }
        if (targetRoleId !== undefined && targetRoleId !== null && String(targetRoleId).trim() !== '') {
          if (String(targetRoleId).trim() !== String(candidateProfile?.targetRoleId || '')) {
            throw ApiError.badRequest('Target role ID override rejected: role identity is derived from persisted profile');
          }
        }
        const reqDomain = functionalDomain !== undefined ? functionalDomain : jobFamily;
        if (reqDomain !== undefined && reqDomain !== null && String(reqDomain).trim() !== '') {
          const dbDomain = candidateProfile?.functionalDomain || candidateProfile?.jobFamily || '';
          if (String(reqDomain).toLowerCase().trim() !== String(dbDomain).toLowerCase().trim()) {
            throw ApiError.badRequest('Functional domain override rejected: domain is derived from persisted profile');
          }
        }
        if (targetRole !== undefined && targetRole !== null && String(targetRole).trim() !== '') {
          const dbRoleTitle = candidateProfile?.targetRole || candidateProfile?.customRoleTitle || '';
          if (String(targetRole).trim().toLowerCase() !== String(dbRoleTitle).trim().toLowerCase()) {
            throw ApiError.badRequest('Target role override rejected: role title is derived from persisted profile');
          }
        }
        if (customRoleTitle !== undefined && customRoleTitle !== null && String(customRoleTitle).trim() !== '') {
          if (String(customRoleTitle).trim().toLowerCase() !== String(candidateProfile?.customRoleTitle || '').trim().toLowerCase()) {
            throw ApiError.badRequest('Custom role title override rejected: role title is derived from persisted profile');
          }
        }

        resolvedDifficulty = (difficulty || 'beginner').toLowerCase().trim();
        resolvedTotalQuestions = totalQuestions || 5;
        resolvedDurationMinutes = durationMinutes || 30;
        resolvedRole = role || candidateProfile?.targetRole || candidateProfile?.customRoleTitle || 'Software Engineer';
      }

      const normalizedDifficulty = resolvedDifficulty;

      // Generate role-aware, calibrated questions via Gemini AI before persisting anything
      const generationResult = await aiService.generateRoleAwareInterviewQuestions({
        validatedConfig: validatedNormalizedConfig,
        candidateProfile,
        requestParams: {
          category,
          role: validatedNormalizedConfig?.targetRole || resolvedRole,
          difficulty: normalizedDifficulty,
          totalQuestions: resolvedTotalQuestions,
          count: resolvedTotalQuestions,
          durationMinutes: resolvedDurationMinutes,
          blueprintContext,
        },
      });

      const questions = generationResult?.questions;
      if (!Array.isArray(questions) || questions.length === 0) {
        throw ApiError.serviceUnavailable('Failed to generate valid interview questions. Please try again.');
      }

      const effectiveFormat =
        resolvedQuestionFormat ||
        generationResult?.context?.questionFormat ||
        'AUDIO_VIDEO_TEXT';
      const effectiveCompetencies =
        resolvedCompetencies.length > 0
          ? resolvedCompetencies
          : (generationResult?.context?.competencies || []);

      // Number the questions & persist Phase 4 question contract fields
      const numberedQuestions = questions.map((q, index) => ({
        questionId: q.questionId || `q_${index + 1}`,
        questionNumber: index + 1,
        questionText: q.questionText,
        questionType: q.questionType || effectiveFormat,
        competency: q.competency || effectiveCompetencies[0] || category,
        expectedTopics: q.expectedTopics || [],
        expectedAnswerSignals: q.expectedAnswerSignals || [],
        idealAnswer: q.idealAnswer || '',
        followUpIntent: q.followUpIntent || '',
        estimatedTimeSeconds: q.estimatedTimeSeconds || 180,
        difficulty: (q.difficulty || normalizedDifficulty || 'beginner').toLowerCase(),
      }));

      // Workstream 4: If custom question is supplied (e.g. from Resume Page practice action), prioritize as Q1
      if (customQuestion && typeof customQuestion === 'string' && customQuestion.trim().length >= 5 && numberedQuestions.length > 0) {
        numberedQuestions[0].questionText = customQuestion.trim();
        numberedQuestions[0].followUpIntent = 'Probe candidate explanation of their actual resume claim.';
      }

      // Create interview document with database-level uniqueness & persistence timing
      const persistenceStart = Date.now();
      const updatedMetadata = {
        ...(generationResult?.metadata || {}),
        dbPersistenceLatencyMs: 0,
        totalStartLatencyMs: 0,
      };

      let interview;
      try {
        interview = await Interview.create({
          userId,
          blueprintId: resolvedBlueprint?._id || null,
          blueprintTitle: resolvedBlueprint?.title || '',
          assessmentMode: normalizedMode,
          attemptNumber: parentAttempt ? (parentAttempt.attemptNumber || 1) + 1 : 1,
          reassessmentOfInterviewId: parentAttempt ? parentAttempt.interviewId : null,
          category,
          role: resolvedRole,
          careerTrack: resolvedTrack || generationResult?.context?.careerTrack || 'UNSPECIFIED',
          experienceLevel: resolvedExpLevel || generationResult?.context?.experienceLevel || 'UNSPECIFIED',
          configurationId: resolvedConfigurationId,
          interviewType: resolvedInterviewType || generationResult?.context?.interviewType || null,
          competencies: effectiveCompetencies,
          targetDurationMinutes: resolvedDurationMinutes,
          questionFormat: effectiveFormat,
          difficulty: normalizedDifficulty,
          totalQuestions: numberedQuestions.length,
          questions: numberedQuestions,
          status: INTERVIEW_STATUS.IN_PROGRESS,
          startedAt: new Date(),
          currentQuestionIndex: 0,
          generationVersion: generationResult?.metadata?.generationVersion || null,
          generationMetadata: updatedMetadata,
        });
      } catch (createErr) {
        if (createErr.code === 11000) {
          throw ApiError.conflict('You already have an active interview. Complete or cancel it before starting a new one.');
        }
        throw createErr;
      }

      if (resolvedBlueprint?._id) {
        const JobBlueprint = require('../models/JobBlueprint');
        await JobBlueprint.updateOne(
          { _id: resolvedBlueprint._id, userId },
          { $addToSet: { linkedInterviewIds: interview._id } }
        ).catch(() => {});
      }

      let verifiedAttempt = null;
      let verifiedTiming = null;
      if (normalizedMode === 'verified') {
        const assessmentIntegrityService = require('./assessmentIntegrity.service');
        verifiedAttempt = await assessmentIntegrityService.createVerifiedAttempt({
          userId,
          interview,
          consentPayload: integrityConsent || {},
          policyOverride: verifiedPolicy,
          parentAttempt,
        });
        interview.integrityAttemptId = verifiedAttempt._id;
        interview.serverDeadlineAt = verifiedAttempt.timing?.serverDeadlineAt || null;
        verifiedTiming = assessmentIntegrityService.getTimingSnapshot(verifiedAttempt);
      }

      const dbPersistenceLatencyMs = Date.now() - persistenceStart;
      const totalStartLatencyMs = Date.now() - startOverallTime;
      interview.generationMetadata.dbPersistenceLatencyMs = dbPersistenceLatencyMs;
      interview.generationMetadata.totalStartLatencyMs = totalStartLatencyMs;
      await Interview.updateOne(
        { _id: interview._id },
        {
          $set: {
            'generationMetadata.dbPersistenceLatencyMs': dbPersistenceLatencyMs,
            'generationMetadata.totalStartLatencyMs': totalStartLatencyMs,
          },
        }
      );

      logger.info(
        `Interview started: ${interview._id} by user ${userId} [${category}/${role}/${normalizedDifficulty}] (Track: ${interview.careerTrack}, Type: ${interview.interviewType || 'N/A'}) in ${totalStartLatencyMs}ms (AI: ${generationResult?.metadata?.aiLatencyMs || 'N/A'}ms, DB: ${dbPersistenceLatencyMs}ms)`
      );

      return {
        interview: this._serializeInterviewSummary(interview),
        currentQuestion: this._serializeQuestionPayload(numberedQuestions[0], interview.totalQuestions),
        ...(verifiedAttempt ? { attempt: verifiedAttempt, timing: verifiedTiming } : {}),
      };
    } finally {
      this.inFlightStarts.delete(userKey);
      if (sessionLockAcquired) {
        await InterviewSessionLock.deleteOne({ userId }).catch(() => {});
      }
    }
  }

  /**
   * Submit an answer to the current question.
   * Evaluates via Gemini AI and advances to the next question.
   *
   * @param {string} userId
   * @param {string} interviewId
   * @param {object} data - { answerText, inputMethod, questionId }
   * @returns {object} - Evaluation result + next question (or completion signal)
   */
  async submitAnswer(userId, interviewId, { answerText, inputMethod = 'text', questionId = null }) {
    const interview = await Interview.findById(interviewId);

    if (!interview) {
      throw ApiError.notFound('Interview not found');
    }

    if (interview.userId.toString() !== userId.toString()) {
      throw ApiError.forbidden('You do not have access to this interview');
    }

    if (interview.status !== INTERVIEW_STATUS.IN_PROGRESS) {
      if (interview.status === INTERVIEW_STATUS.ALL_QUESTIONS_ANSWERED) {
        const err = ApiError.badRequest('All questions have been answered. Complete the interview.');
        err.code = 'ALL_QUESTIONS_ANSWERED';
        throw err;
      }
      throw ApiError.badRequest(`Interview is ${interview.status}. Cannot submit answers.`);
    }

    const currentIndex = interview.currentQuestionIndex;
    if (currentIndex >= interview.questions.length) {
      interview.status = INTERVIEW_STATUS.ALL_QUESTIONS_ANSWERED;
      await interview.save().catch(() => {});
      const err = ApiError.badRequest('All questions have been answered. Complete the interview.');
      err.code = 'ALL_QUESTIONS_ANSWERED';
      throw err;
    }

    let authoritativeTiming = null;
    if (interview.assessmentMode === 'verified') {
      const assessmentIntegrityService = require('./assessmentIntegrity.service');
      authoritativeTiming = await assessmentIntegrityService.assertSubmissionPermitted(userId, interview);
    }

    const currentQuestion = interview.questions[currentIndex];
    if (!currentQuestion) {
      throw ApiError.badRequest('Active question context could not be resolved for this interview.');
    }

    // Workstream 5 & 2: Question association and identifier verification
    if (questionId) {
      const normalizedQId = String(questionId).trim();
      const currentQMatches =
        (currentQuestion._id && currentQuestion._id.toString() === normalizedQId) ||
        (currentQuestion.questionId && currentQuestion.questionId.toString() === normalizedQId);
      if (!currentQMatches) {
        throw ApiError.badRequest('Question ID does not match the active question for this interview session');
      }
    }

    // Workstream 1 & 2: Distributed mutex, lease renewal & duplicate submission check per question
    const answerLockKey = `answer_${interviewId.toString()}_q${currentQuestion.questionNumber}`;
    if (this.inFlightAnswers.has(answerLockKey)) {
      throw ApiError.conflict('An answer evaluation is already in progress for this question. Please wait.');
    }

    const lockResult = await InterviewOperationLock.acquireLock(answerLockKey, {
      interviewId: interview._id,
      operation: 'answer',
      questionNumber: currentQuestion.questionNumber,
      leaseDurationMs: 30000,
    });
    if (!lockResult.acquired) {
      throw ApiError.conflict(
        `An answer evaluation is already in progress for Question ${currentQuestion.questionNumber} across backend instances. Please wait.`
      );
    }
    const processLockId = lockResult.processId;
    const fenceToken = lockResult.fenceToken;
    this.inFlightAnswers.add(answerLockKey);

    // Background heartbeat keeps the distributed lock lease fresh while evaluating with Gemini
    const heartbeat = InterviewOperationLock.startHeartbeat(answerLockKey, processLockId, fenceToken, 5000, 30000);

    try {
      const existingResponse = await Response.findOne({
        interviewId: interview._id,
        questionNumber: currentQuestion.questionNumber,
      });

      // Workstream 3 Recovery: If response was already persisted before a server crash, reconcile progression
      if (existingResponse) {
        logger.warn(
          `[RECOVERY] Found existing Response for interview ${interviewId} Q${currentQuestion.questionNumber}. Reconciling progression state.`
        );

        const nextIndex = currentIndex + 1;
        const isLastQuestion = nextIndex >= interview.questions.length;
        const nextStatus = isLastQuestion ? INTERVIEW_STATUS.ALL_QUESTIONS_ANSWERED : INTERVIEW_STATUS.IN_PROGRESS;

        const updatedInterview = await Interview.findOneAndUpdate(
          {
            _id: interview._id,
            currentQuestionIndex: currentIndex,
            status: INTERVIEW_STATUS.IN_PROGRESS,
          },
          {
            $set: {
              currentQuestionIndex: nextIndex,
              status: nextStatus,
            },
          },
          { new: true }
        );

        const reconciled = updatedInterview || (await Interview.findById(interview._id));

        const result = {
          evaluation: existingResponse.evaluation,
          questionNumber: currentQuestion.questionNumber,
          totalQuestions: reconciled.totalQuestions,
          isLastQuestion: reconciled.currentQuestionIndex >= reconciled.questions.length,
          isFollowUpGenerated: Boolean(existingResponse.isFollowUp),
          reconciled: true,
        };

        if (!result.isLastQuestion) {
          const nextQuestion = reconciled.questions[reconciled.currentQuestionIndex];
          result.nextQuestion = this._serializeQuestionPayload(nextQuestion, reconciled.totalQuestions);
        }

        return result;
      }

      // Evaluate the answer via role-aware AnswerEvaluationService
      const answerEvaluator = require('../src/ai/answerEvaluator');
      const evaluation = await answerEvaluationService.evaluateAnswer({
        interview,
        currentQuestion,
        answerText,
        inputMethod,
      });

      if (!evaluation.transparentAssessment || !evaluation.transparentAssessment.assessmentReason) {
        evaluation.transparentAssessment = answerEvaluator.buildTransparentAssessment({
          competency: evaluation.competency || currentQuestion.competency || 'Role Competency',
          criteriaList: evaluation.criteria || [],
          supportingEvidenceStrings: evaluation.supportingEvidence || [],
          strengths: evaluation.strengths || [],
          improvements: evaluation.improvements || [],
          suggestedFollowUp: evaluation.suggestedFollowUp || '',
          overallFeedback: evaluation.overallFeedback || evaluation.feedback || '',
          finalScore: evaluation.score ?? 0,
          evaluationStatus: evaluation.evaluationStatus || 'completed',
          missingConcepts: evaluation.missingConcepts || [],
          incorrectConcepts: evaluation.incorrectConcepts || [],
          wordCount: String(answerText || '').trim().split(/\s+/).filter(Boolean).length,
          evidenceValidationStatus: evaluation.evidenceValidationStatus || 'UNVERIFIED',
        });
      }

      // Workstream 2 Fencing Check: Verify lease is still owned before writing to database
      if (heartbeat.isLockLost()) {
        throw ApiError.conflict('Operation lock lease expired during evaluation. Write aborted to prevent stale overwrite.');
      }
      const lockHeldBeforeResponse = await InterviewOperationLock.assertLockHeld(answerLockKey, processLockId, fenceToken);
      if (!lockHeldBeforeResponse) {
        throw ApiError.conflict('Operation lock lease was lost or expired during evaluation. Write aborted to prevent stale overwrite.');
      }

      // Store the response with follow-up metadata if applicable
      let response;
      try {
        response = await Response.create({
          interviewId: interview._id,
          userId,
          questionId: currentQuestion._id || currentQuestion.questionId || new mongoose.Types.ObjectId(),
          questionNumber: currentQuestion.questionNumber,
          isFollowUp: Boolean(currentQuestion.isFollowUp),
          parentQuestionNumber: currentQuestion.parentQuestionNumber || null,
          questionText: currentQuestion.questionText,
          answerText,
          inputMethod,
          evaluation,
        });
      } catch (createErr) {
        if (createErr.code === 11000) {
          throw ApiError.conflict(
            `An answer for Question ${currentQuestion.questionNumber} was already submitted concurrently.`
          );
        }
        throw createErr;
      }

      // ── ADAPTIVE FOLLOW-UP GENERATION ────────────────────────────────────
      let followUpGenerated = false;
      const followUpCheck = answerEvaluationService.shouldGenerateFollowUp({
        interview,
        currentQuestion,
        evaluation,
        candidateAnswer: answerText,
      });

      if (followUpCheck.shouldFollowUp) {
        const priorResponseDocs = await Response.find({
          interviewId: interview._id,
          questionNumber: { $lt: currentQuestion.questionNumber },
        })
          .sort({ questionNumber: 1 })
          .select('questionNumber questionText evaluation.competency evaluation.score evaluation.correctConcepts evaluation.missingConcepts')
          .lean();

        const priorTurns = priorResponseDocs.map((pr) => ({
          questionNumber: pr.questionNumber,
          questionText: pr.questionText,
          competency: pr.evaluation?.competency || '',
          score: pr.evaluation?.score ?? null,
          correctConcepts: pr.evaluation?.correctConcepts || [],
          missingConcepts: pr.evaluation?.missingConcepts || [],
        }));

        const followUpQ = await answerEvaluationService.generateFollowUpQuestion({
          interview,
          currentQuestion,
          candidateAnswer: answerText,
          evaluation,
          strategy: followUpCheck.strategy,
          probeFocus: followUpCheck.probeFocus,
          targetDifficulty: followUpCheck.targetDifficulty,
          reason: followUpCheck.reason,
          priorTurns,
        });

        if (followUpQ) {
          // Insert the follow-up question immediately after current question
          interview.questions.splice(currentIndex + 1, 0, followUpQ);
          interview.totalQuestions = interview.questions.length;
          interview.followUpsGeneratedCount = (interview.followUpsGeneratedCount || 0) + 1;

          // Re-index questions sequentially
          interview.questions.forEach((q, idx) => {
            q.questionNumber = idx + 1;
          });

          evaluation.transparentAssessment.suggestedNextQuestion = followUpQ.questionText;
          await Response.updateOne(
            { _id: response._id },
            { $set: { 'evaluation.transparentAssessment': evaluation.transparentAssessment } }
          ).catch(() => {});

          followUpGenerated = true;
          logger.info(
            `Adaptive follow-up inserted for interview ${interviewId}: Q${followUpQ.questionNumber} (Strategy: ${followUpCheck.strategy}, Focus: ${followUpCheck.probeFocus || 'default'})`
          );
        }
      }

      // Fencing check before CAS state update
      const lockHeldBeforeCAS = await InterviewOperationLock.assertLockHeld(answerLockKey, processLockId, fenceToken);
      if (!lockHeldBeforeCAS) {
        throw ApiError.conflict('Operation lock lease was lost or expired prior to state progression. Interview advancement aborted.');
      }

      // Advance to next question conditionally and atomically across distributed processes (Workstream 5)
      const nextIndex = currentIndex + 1;
      const isLastQuestion = nextIndex >= interview.questions.length;
      const nextStatus = isLastQuestion ? INTERVIEW_STATUS.ALL_QUESTIONS_ANSWERED : INTERVIEW_STATUS.IN_PROGRESS;

      const updateOps = {
        $set: {
          currentQuestionIndex: nextIndex,
          status: nextStatus,
        },
      };

      // Targeted atomic update: Only update questions and counters if an adaptive follow-up was actually inserted
      if (followUpGenerated) {
        updateOps.$set.questions = interview.questions;
        updateOps.$set.totalQuestions = interview.totalQuestions;
        updateOps.$set.followUpsGeneratedCount = interview.followUpsGeneratedCount;
      }

      const updatedInterview = await Interview.findOneAndUpdate(
        {
          _id: interview._id,
          currentQuestionIndex: currentIndex,
          status: INTERVIEW_STATUS.IN_PROGRESS,
        },
        updateOps,
        { new: true }
      );

      if (updatedInterview) {
        interview.currentQuestionIndex = updatedInterview.currentQuestionIndex;
        interview.status = updatedInterview.status;
      } else {
        // Fallback: fetch current state if already advanced
        const fresh = await Interview.findById(interview._id);
        if (fresh) {
          interview.currentQuestionIndex = fresh.currentQuestionIndex;
          interview.status = fresh.status;
        }
      }

      const result = {
        evaluation: {
          rubricType: evaluation.rubricType,
          score: evaluation.score,
          overallScore: evaluation.overallScore ?? evaluation.score,
          rawWeightedScore: evaluation.rawWeightedScore !== undefined ? evaluation.rawWeightedScore : evaluation.score,
          evaluationStatus: evaluation.evaluationStatus || 'completed',
          evaluationVersion: evaluation.evaluationVersion || 'v5.0-role-aware',
          verifiedCandidateTier: evaluation.verifiedCandidateTier,
          demonstratedTier: evaluation.demonstratedTier,
          evidenceValidationStatus: evaluation.evidenceValidationStatus,
          competency: evaluation.competency || currentQuestion.competency || '',
          criteria: evaluation.criteria,
          criterionScores: evaluation.criterionScores || {},
          supportingEvidence: evaluation.supportingEvidence,
          evidence: evaluation.evidence || evaluation.supportingEvidence,
          missingEvidence: evaluation.missingEvidence || [],
          correctConcepts: evaluation.correctConcepts,
          missingConcepts: evaluation.missingConcepts,
          incorrectConcepts: evaluation.incorrectConcepts,
          strengths: evaluation.strengths,
          improvements: evaluation.improvements,
          improvementAreas: evaluation.improvementAreas || evaluation.improvements,
          suggestedFollowUp: evaluation.suggestedFollowUp || '',
          suggestedReferenceAnswer: evaluation.suggestedReferenceAnswer,
          transparentAssessment: evaluation.transparentAssessment,
          confidence: evaluation.confidence,
          confidenceLevel: evaluation.confidenceLevel,
          confidenceExplanation: evaluation.confidenceExplanation,
          evaluationLimitations: evaluation.evaluationLimitations,
          requiresHumanReview: evaluation.requiresHumanReview,
          reviewReason: evaluation.reviewReason,
          overallFeedback: evaluation.overallFeedback,
          relevance: evaluation.relevance,
          clarity: evaluation.clarity,
          completeness: evaluation.completeness,
          feedback: evaluation.feedback,
          suggestions: evaluation.suggestions,
          keyTopicsCovered: evaluation.keyTopicsCovered,
          keyTopicsMissed: evaluation.keyTopicsMissed,
        },
        questionNumber: currentQuestion.questionNumber,
        totalQuestions: interview.totalQuestions,
        isLastQuestion,
        isFollowUpGenerated: followUpGenerated,
        followUpDetails: followUpGenerated ? {
          strategy: followUpCheck.strategy,
          probeFocus: followUpCheck.probeFocus || null,
          reason: followUpCheck.reason,
          targetDifficulty: followUpCheck.targetDifficulty,
        } : null,
        ...(authoritativeTiming ? { timing: authoritativeTiming } : {}),
      };

      // Include next question if not the last
      if (!isLastQuestion) {
        const nextQuestion = interview.questions[interview.currentQuestionIndex];
        result.nextQuestion = this._serializeQuestionPayload(nextQuestion, interview.totalQuestions);
      }

      logger.info(
        `Answer submitted: interview ${interviewId}, Q${currentQuestion.questionNumber}, score ${evaluation.score}`
      );

      return result;
    } finally {
      heartbeat.stop();
      this.inFlightAnswers.delete(answerLockKey);
      if (processLockId) {
        await InterviewOperationLock.releaseLock(answerLockKey, processLockId, fenceToken).catch(() => {});
      }
    }
  }

  /**
   * Complete an interview and generate the report.
   * Aggregates all response evaluations, generates overall analysis,
   * creates the Report document, and updates PerformanceMetrics.
   *
   * @param {string} userId
   * @param {string} interviewId
   * @returns {object} - Generated report
   */
  async completeInterview(userId, interviewId) {
    const interview = await Interview.findById(interviewId);

    if (!interview) {
      throw ApiError.notFound('Interview not found');
    }

    if (interview.userId.toString() !== userId.toString()) {
      throw ApiError.forbidden('You do not have access to this interview');
    }

    if (interview.status === INTERVIEW_STATUS.COMPLETED) {
      // Return existing report
      const existingReport = await Report.findOne({ interviewId });
      if (existingReport) return existingReport;
      throw ApiError.badRequest('Interview is already completed but report is missing.');
    }

    // Workstream 4 Recovery: Check if Report already exists (e.g. process crashed after Report.create but before status update)
    const preExistingReport = await Report.findOne({ interviewId });
    if (preExistingReport) {
      logger.warn(`[RECOVERY] Pre-existing Report found for interview ${interviewId}. Reconciling interview status to completed.`);
      interview.status = INTERVIEW_STATUS.COMPLETED;
      interview.completedAt = preExistingReport.completedAt || new Date();
      interview.overallScore = preExistingReport.scores?.overall || 0;
      await interview.save().catch(() => {});

      const InterviewSessionLock = require('../models/InterviewSessionLock');
      await InterviewSessionLock.deleteOne({ userId }).catch(() => {});
      return preExistingReport;
    }

    if (
      interview.status !== INTERVIEW_STATUS.IN_PROGRESS &&
      interview.status !== INTERVIEW_STATUS.ALL_QUESTIONS_ANSWERED
    ) {
      throw ApiError.badRequest(`Cannot complete interview with status: ${interview.status}`);
    }

    // Workstream 2: Distributed concurrency lock for completion across all backend processes
    const completeLockKey = `complete_${interviewId.toString()}`;
    let processLockId = null;
    let fenceToken = null;

    // Check in-memory lock first
    if (this.inFlightCompletions.has(completeLockKey)) {
      let attempts = 0;
      while (this.inFlightCompletions.has(completeLockKey) && attempts < 50) {
        await new Promise((r) => setTimeout(r, 200));
        attempts++;
      }
      const finishedReport = await Report.findOne({ interviewId });
      if (finishedReport) return finishedReport;
    }

    // Attempt to acquire distributed MongoDB lock
    const lockResult = await InterviewOperationLock.acquireLock(completeLockKey, {
      interviewId: interview._id,
      operation: 'complete',
      leaseDurationMs: 30000,
    });

    if (!lockResult.acquired) {
      // Peer instance is synthesizing report: spin-wait / poll for up to 30 seconds
      logger.info(`Completion lock held by peer instance for interview ${interviewId}. Waiting for report generation...`);
      let waitAttempts = 0;
      while (waitAttempts < 60) {
        await new Promise((r) => setTimeout(r, 500));
        waitAttempts++;
        const completedReport = await Report.findOne({ interviewId });
        if (completedReport) {
          logger.info(`Peer completed report generation for interview ${interviewId} on attempt ${waitAttempts}`);
          return completedReport;
        }
        const freshState = await Interview.findById(interviewId).select('status');
        if (freshState && freshState.status === INTERVIEW_STATUS.COMPLETED) {
          const report = await Report.findOne({ interviewId });
          if (report) return report;
        }
      }
      const activeLock = await InterviewOperationLock.findOne({ lockKey: completeLockKey });
      if (activeLock) {
        throw ApiError.conflict('Report generation is currently in progress on another server instance. Please check back shortly.');
      }
    } else {
      processLockId = lockResult.processId;
      fenceToken = lockResult.fenceToken;
    }

    this.inFlightCompletions.add(completeLockKey);
    const heartbeat = processLockId
      ? InterviewOperationLock.startHeartbeat(completeLockKey, processLockId, fenceToken, 5000, 30000)
      : { stop: () => {}, isLockLost: () => false };

    try {
      const freshInterview = await Interview.findById(interviewId);
      if (freshInterview.status === INTERVIEW_STATUS.COMPLETED) {
        const existingReport = await Report.findOne({ interviewId });
        if (existingReport) return existingReport;
      }

      // Fetch all responses for this interview
      const responses = await Response.find({ interviewId }).sort({ questionNumber: 1 });

      if (responses.length === 0) {
        throw ApiError.badRequest('Cannot complete interview — no answers have been submitted.');
      }

      // Synthesize role-aware, calibrated scorecard and analysis
      const scorecardData = await answerEvaluationService.generateFinalScorecard({
        interview: freshInterview,
        responses,
      });

      // Calculate duration
      const duration = freshInterview.startedAt ? Math.round((Date.now() - new Date(freshInterview.startedAt).getTime()) / 1000) : 0;

      // Calculate completion rate
      const completionRate = freshInterview.totalQuestions > 0
        ? Math.min(100, Math.round((responses.length / freshInterview.totalQuestions) * 100))
        : 100;

      // Workstream 2 Fencing Check: Verify completion lock is still actively held before persisting report
      if (processLockId) {
        if (heartbeat.isLockLost()) {
          throw ApiError.conflict('Completion lock lease expired during scorecard generation. Operation aborted to prevent stale write.');
        }
        const lockStillHeld = await InterviewOperationLock.assertLockHeld(completeLockKey, processLockId, fenceToken);
        if (!lockStillHeld) {
          throw ApiError.conflict('Completion lock lease was lost or expired during scorecard generation. Operation aborted.');
        }
      }

      // Create the report
      let report;
      try {
        report = await Report.create({
          interviewId: freshInterview._id,
          userId,
          blueprintId: freshInterview.blueprintId || null,
          category: freshInterview.category,
          role: freshInterview.role,
          difficulty: freshInterview.difficulty,
          totalQuestions: freshInterview.totalQuestions,
          scores: scorecardData.scores,
          competencyScores: scorecardData.competencyScores,
          questionSummaries: scorecardData.questionSummaries,
          strengths: scorecardData.strengths || [],
          weaknesses: scorecardData.weaknesses || [],
          recommendations: scorecardData.recommendations || [],
          verifiedCandidateTier: scorecardData.verifiedCandidateTier || freshInterview.experienceLevel || 'UNSPECIFIED',
          demonstratedOverallLevel: scorecardData.demonstratedOverallLevel || 'UNSPECIFIED',
          experienceLevelAssessment: scorecardData.experienceLevelAssessment || '',
          roleAlignment: scorecardData.roleAlignment || '',
          communicationAssessment: scorecardData.communicationAssessment || '',
          assessmentLimitations: scorecardData.assessmentLimitations || [],
          adaptiveSummary: scorecardData.adaptiveSummary,
          completionRate,
          overallFeedback: scorecardData.overallFeedback || '',
          requiresHumanReview: scorecardData.requiresHumanReview || false,
          reviewReason: scorecardData.reviewReason || '',
          duration,
          completedAt: new Date(),
        });
      } catch (err) {
        if (err.code === 11000) {
          const existing = await Report.findOne({ interviewId });
          if (existing) return existing;
        }
        throw err;
      }

      // Update interview status
      freshInterview.status = INTERVIEW_STATUS.COMPLETED;
      freshInterview.completedAt = new Date();
      freshInterview.overallScore = scorecardData.scores.overall;
      freshInterview.duration = duration;
      freshInterview.requiresHumanReview = scorecardData.requiresHumanReview || false;
      freshInterview.reviewReason = scorecardData.reviewReason || '';
      await freshInterview.save();

      const InterviewSessionLock = require('../models/InterviewSessionLock');
      await InterviewSessionLock.deleteOne({ userId }).catch(() => {});

      if (freshInterview.assessmentMode === 'verified') {
        const assessmentIntegrityService = require('./assessmentIntegrity.service');
        await assessmentIntegrityService.markAttemptSubmitted(userId, freshInterview._id).catch(() => {});
      }

      // Update performance metrics
      const overallScore = scorecardData.scores?.overall ?? 0;
      await this._updatePerformanceMetrics(userId, freshInterview, overallScore);

      logger.info(
        `Interview completed: ${interviewId}, overall score: ${overallScore.toFixed(1)}`
      );

      return report;
    } finally {
      heartbeat.stop();
      this.inFlightCompletions.delete(completeLockKey);
      if (processLockId) {
        await InterviewOperationLock.releaseLock(completeLockKey, processLockId, fenceToken).catch(() => {});
      }
    }
  }

  /**
   * Cancel an active interview.
   *
   * @param {string} userId
   * @param {string} interviewId
   */
  async cancelInterview(userId, interviewId) {
    const interview = await Interview.findById(interviewId);

    if (!interview) {
      throw ApiError.notFound('Interview not found');
    }

    if (interview.userId.toString() !== userId.toString()) {
      throw ApiError.forbidden('You do not have access to this interview');
    }

    if (interview.status === INTERVIEW_STATUS.COMPLETED) {
      throw ApiError.badRequest('Cannot cancel a completed interview');
    }

    if (interview.status === INTERVIEW_STATUS.CANCELLED) {
      throw ApiError.badRequest('Interview is already cancelled');
    }

    interview.status = INTERVIEW_STATUS.CANCELLED;
    interview.completedAt = new Date();
    await interview.save();

    const InterviewSessionLock = require('../models/InterviewSessionLock');
    await InterviewSessionLock.deleteOne({ userId }).catch(() => {});

    logger.info(`Interview cancelled: ${interviewId}`);

    return { message: 'Interview cancelled successfully' };
  }

  /**
   * Get a single interview by ID (with or without questions based on status).
   *
   * @param {string} userId
   * @param {string} interviewId
   * @returns {object} Interview document
   */
  async getInterview(userId, interviewId) {
    const interview = await Interview.findById(interviewId);

    if (!interview) {
      throw ApiError.notFound('Interview not found');
    }

    if (interview.userId.toString() !== userId.toString()) {
      throw ApiError.forbidden('You do not have access to this interview');
    }

    const result = interview.toObject();

    // Never expose internal benchmark answers or generation telemetry prior to interview completion
    if (interview.status !== INTERVIEW_STATUS.COMPLETED) {
      delete result.generationMetadata;
      const visibleQuestions = interview.status === INTERVIEW_STATUS.IN_PROGRESS
        ? result.questions.slice(0, interview.currentQuestionIndex + 1)
        : result.questions;
      result.questions = visibleQuestions.map(
        ({ idealAnswer, expectedAnswerSignals, followUpIntent, ...safeQ }) => safeQ
      );
    }

    return result;
  }

  /**
   * Get the active in-progress interview for a user, if any.
   *
   * @param {string} userId
   * @returns {object|null} Active interview metadata and current question
   */
  async getActiveInterview(userId) {
    const activeInterview = await Interview.findOne({
      userId,
      status: { $in: [INTERVIEW_STATUS.IN_PROGRESS, INTERVIEW_STATUS.ALL_QUESTIONS_ANSWERED] },
    }).sort({ createdAt: -1 });

    if (!activeInterview) {
      return null;
    }

    if (!Array.isArray(activeInterview.questions) || activeInterview.questions.length === 0) {
      activeInterview.status = INTERVIEW_STATUS.CANCELLED;
      await activeInterview.save();
      return null;
    }

    let currentIndex = activeInterview.currentQuestionIndex || 0;

    // Crash Recovery: If response was already persisted before an interrupted crash, advance currentIndex
    if (currentIndex < activeInterview.questions.length) {
      const activeQ = activeInterview.questions[currentIndex];
      if (activeQ) {
        const danglingResponse = await Response.findOne({
          interviewId: activeInterview._id,
          questionNumber: activeQ.questionNumber,
        });
        if (danglingResponse) {
          logger.warn(
            `[RECOVERY] Found unadvanced Response for interview ${activeInterview._id} Q${activeQ.questionNumber}. Reconciling currentQuestionIndex in getActiveInterview.`
          );
          const nextIdx = currentIndex + 1;
          const isAll = nextIdx >= activeInterview.questions.length;
          await Interview.updateOne(
            { _id: activeInterview._id, currentQuestionIndex: currentIndex },
            {
              $set: {
                currentQuestionIndex: nextIdx,
                status: isAll ? INTERVIEW_STATUS.ALL_QUESTIONS_ANSWERED : INTERVIEW_STATUS.IN_PROGRESS,
              },
            }
          );
          currentIndex = nextIdx;
          activeInterview.currentQuestionIndex = nextIdx;
          if (isAll) activeInterview.status = INTERVIEW_STATUS.ALL_QUESTIONS_ANSWERED;
        }
      }
    }

    const isAllAnswered =
      activeInterview.status === INTERVIEW_STATUS.ALL_QUESTIONS_ANSWERED ||
      currentIndex >= activeInterview.questions.length;
    const currentQ = isAllAnswered ? null : (activeInterview.questions[currentIndex] || activeInterview.questions[0]);

    let integrityState = null;
    if (activeInterview.assessmentMode === 'verified') {
      try {
        const assessmentIntegrityService = require('./assessmentIntegrity.service');
        integrityState = await assessmentIntegrityService.getCandidateAttemptState(userId, activeInterview._id);
      } catch {
        // Non-fatal fallback
      }
    }

    return {
      interview: this._serializeInterviewSummary(activeInterview, currentIndex),
      currentQuestion: currentQ ? this._serializeQuestionPayload(currentQ, activeInterview.totalQuestions) : null,
      isAllAnswered,
      isReadyToComplete: isAllAnswered,
      lifecycleState: isAllAnswered ? INTERVIEW_STATUS.ALL_QUESTIONS_ANSWERED : INTERVIEW_STATUS.IN_PROGRESS,
      ...(integrityState ? { attempt: integrityState.attempt, timing: integrityState.timing, recentEvents: integrityState.recentEvents } : {}),
    };
  }

  _serializeInterviewSummary(interview, currentIndexOverride = null) {
    const effectiveIndex =
      currentIndexOverride !== null ? currentIndexOverride : interview.currentQuestionIndex;
    const totalQ = interview.totalQuestions || (Array.isArray(interview.questions) ? interview.questions.length : 0);
    const isAllAnswered =
      interview.status === INTERVIEW_STATUS.ALL_QUESTIONS_ANSWERED || effectiveIndex >= totalQ;
    return {
      _id: interview._id,
      blueprintId: interview.blueprintId || null,
      blueprintTitle: interview.blueprintTitle || '',
      assessmentMode: interview.assessmentMode || 'practice',
      attemptNumber: interview.attemptNumber || 1,
      integrityAttemptId: interview.integrityAttemptId || null,
      serverDeadlineAt: interview.serverDeadlineAt || null,
      category: interview.category,
      role: interview.role,
      careerTrack: interview.careerTrack,
      experienceLevel: interview.experienceLevel,
      configurationId: interview.configurationId,
      interviewType: interview.interviewType,
      competencies: interview.competencies,
      targetDurationMinutes: interview.targetDurationMinutes,
      questionFormat: interview.questionFormat || 'AUDIO_VIDEO_TEXT',
      generationVersion: interview.generationVersion || null,
      difficulty: interview.difficulty,
      totalQuestions: totalQ,
      status: interview.status,
      lifecycleState: interview.status,
      startedAt: interview.startedAt,
      currentQuestionIndex: effectiveIndex,
      isAllAnswered,
    };
  }

  _serializeQuestionPayload(question, totalQuestions) {
    if (!question) return null;
    return {
      questionId: question.questionId || '',
      questionNumber: question.questionNumber,
      questionText: question.questionText,
      questionType: question.questionType || 'AUDIO_VIDEO_TEXT',
      competency: question.competency || '',
      expectedTopics: Array.isArray(question.expectedTopics) ? question.expectedTopics : [],
      estimatedTimeSeconds: question.estimatedTimeSeconds || 180,
      totalQuestions,
      isFollowUp: Boolean(question.isFollowUp),
      parentQuestionNumber: question.parentQuestionNumber || null,
      followUpReason: question.followUpReason || null,
      probeFocus: question.probeFocus || null,
      followUpType: question.followUpType || null,
      difficulty: question.difficulty,
    };
  }

  /**
   * List interviews for a user with pagination and filters.
   *
   * @param {string} userId
   * @param {object} options - { page, limit, status, category }
   * @returns {object} - { interviews, pagination }
   */
  async listInterviews(userId, { page = 1, limit = 10, status, category } = {}) {
    const clampedLimit = Math.min(limit, PAGINATION.MAX_LIMIT);
    const skip = (page - 1) * clampedLimit;

    const filter = { userId };
    if (status) filter.status = status;
    if (category) filter.category = category;

    const [interviews, total] = await Promise.all([
      Interview.find(filter)
        .select('-questions -generationMetadata') // Don't return full question set or internal generation metadata in list view
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(clampedLimit)
        .lean(),
      Interview.countDocuments(filter),
    ]);

    return {
      interviews,
      pagination: {
        page,
        limit: clampedLimit,
        total,
        totalPages: Math.ceil(total / clampedLimit),
      },
    };
  }

  /**
   * Get the report for a completed interview.
   *
   * @param {string} userId
   * @param {string} interviewId
   * @returns {object} Report document
   */
  async getReport(userId, interviewId, userRole = null) {
    const report = await Report.findOne({ interviewId });

    if (!report) {
      throw ApiError.notFound('Report not found. The interview may not be completed yet.');
    }

    if (userRole !== 'ADMIN' && userRole !== 'RECRUITER' && report.userId.toString() !== userId.toString()) {
      throw ApiError.forbidden('You do not have access to this report');
    }

    const reportObj = report.toObject ? report.toObject() : report;
    try {
      const AssessmentAttempt = require('../models/AssessmentAttempt');
      const attempt = await AssessmentAttempt.findOne({ interviewId: reportObj.interviewId })
        .select('attemptNumber assessmentMode reviewStatus flaggedForAdminReview flagReason counters timing adminDecision reassessmentRequest')
        .lean();
      if (attempt) {
        reportObj.integritySummary = attempt;
      }
    } catch {
      // Non-fatal
    }

    return reportObj;
  }

  /**
   * Get all responses for an interview (detailed Q&A view).
   *
   * @param {string} userId
   * @param {string} interviewId
   * @returns {Array} Response documents
   */
  async getResponses(userId, interviewId) {
    const interview = await Interview.findById(interviewId);

    if (!interview) {
      throw ApiError.notFound('Interview not found');
    }

    if (interview.userId.toString() !== userId.toString()) {
      throw ApiError.forbidden('You do not have access to this interview');
    }

    const responses = await Response.find({ interviewId }).sort({ questionNumber: 1 });
    return responses;
  }

  // ─── Private Helpers ──────────────────────────────────

  /**
   * Update the user's PerformanceMetrics after an interview completion.
   */
  async _updatePerformanceMetrics(userId, interview, score) {
    try {
      let metrics = await PerformanceMetrics.findOne({ userId });

      if (!metrics) {
        metrics = await PerformanceMetrics.create({ userId });
      }

      // Update core metrics
      metrics.totalInterviews += 1;
      metrics.averageScore =
        (metrics.averageScore * (metrics.totalInterviews - 1) + score) /
        metrics.totalInterviews;
      metrics.highestScore = Math.max(metrics.highestScore, score);
      metrics.lowestScore = Math.min(metrics.lowestScore, score);

      // Update recent scores (keep last 20)
      metrics.recentScores.push({
        interviewId: interview._id,
        score,
        category: interview.category,
        date: new Date(),
      });
      if (metrics.recentScores.length > 20) {
        metrics.recentScores = metrics.recentScores.slice(-20);
      }

      // Update category performance
      const categoryEntry = metrics.categoryPerformance.find(
        (c) => c.category === interview.category
      );
      if (categoryEntry) {
        categoryEntry.totalAttempts += 1;
        categoryEntry.averageScore =
          (categoryEntry.averageScore * (categoryEntry.totalAttempts - 1) + score) /
          categoryEntry.totalAttempts;
        categoryEntry.highestScore = Math.max(categoryEntry.highestScore, score);
        categoryEntry.lastAttemptDate = new Date();
      } else {
        metrics.categoryPerformance.push({
          category: interview.category,
          totalAttempts: 1,
          averageScore: score,
          highestScore: score,
          lastAttemptDate: new Date(),
        });
      }

      // Update streak
      const now = new Date();
      const lastDate = metrics.lastInterviewDate;
      if (lastDate) {
        const diffHours = (now - lastDate) / (1000 * 60 * 60);
        if (diffHours <= 48) {
          // Within 2 days = continues the streak
          metrics.currentStreak += 1;
        } else {
          metrics.currentStreak = 1;
        }
      } else {
        metrics.currentStreak = 1;
      }
      metrics.longestStreak = Math.max(metrics.longestStreak, metrics.currentStreak);
      metrics.lastInterviewDate = now;

      // Update total duration
      if (interview.duration) {
        metrics.totalDuration += interview.duration;
      }

      // Update strengths/weaknesses based on category performance
      const sorted = [...metrics.categoryPerformance].sort(
        (a, b) => b.averageScore - a.averageScore
      );
      metrics.strengths = sorted
        .filter((c) => c.averageScore >= 7 && c.totalAttempts >= 2)
        .map((c) => c.category)
        .slice(0, 5);
      metrics.weaknesses = sorted
        .filter((c) => c.averageScore < 5 && c.totalAttempts >= 2)
        .map((c) => c.category)
        .slice(0, 5);

      await metrics.save();
      logger.info(`Performance metrics updated for user ${userId}`);
    } catch (error) {
      // Don't fail the interview completion if metrics update fails
      logger.error(`Failed to update performance metrics: ${error.message}`);
    }
  }

  /**
   * Compute the average of an array of numbers, rounded to 1 decimal.
   */
  _average(arr) {
    if (arr.length === 0) return 0;
    const sum = arr.reduce((a, b) => a + (b || 0), 0);
    return Math.round((sum / arr.length) * 10) / 10;
  }
}

module.exports = new InterviewService();
