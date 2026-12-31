const answerEvaluator = require('../src/ai/answerEvaluator');
const adaptiveEngine = require('../src/ai/adaptiveEngine');
const logger = require('../utils/logger');
const ApiError = require('../utils/apiError');

/**
 * Answer Evaluation Service — Centralized, role-aware, experience-calibrated
 * answer evaluation, adaptive follow-up decisioning, and final scorecard synthesis.
 */
class AnswerEvaluationService {
  /**
   * Evaluates a candidate's submitted answer using domain-specific rubrics,
   * experience-level calibration, and grounded evidence verification.
   *
   * @param {object} params
   * @param {object} params.interview - Authoritative Interview document
   * @param {object} params.currentQuestion - The question being answered
   * @param {string} params.answerText - Candidate submitted answer
   * @param {string} [params.inputMethod='text'] - 'text' | 'voice'
   * @returns {Promise<object>} Structured evaluation output
   */
  async evaluateAnswer({
    interview,
    currentQuestion,
    answerText = '',
    inputMethod = 'text',
  }) {
    if (!interview || !currentQuestion) {
      throw ApiError.badRequest('Interview session and question context are required for evaluation');
    }

    const evaluationContext = {
      questionText: currentQuestion.questionText,
      answerText: (answerText || '').trim(),
      expectedTopics: currentQuestion.expectedTopics || [],
      expectedAnswerSignals: currentQuestion.expectedAnswerSignals || [],
      category: interview.category,
      careerTrack: interview.careerTrack || 'UNSPECIFIED',
      experienceLevel: interview.experienceLevel || 'UNSPECIFIED',
      role: interview.role || 'Professional',
      interviewType: interview.interviewType || null,
      competency: currentQuestion.competency || 'Role Competency',
      questionType: currentQuestion.questionType || 'AUDIO_VIDEO_TEXT',
      idealAnswer: currentQuestion.idealAnswer || '',
      questionId: currentQuestion._id ? currentQuestion._id.toString() : (currentQuestion.questionId || null),
      difficulty: currentQuestion.difficulty || interview.difficulty || 'beginner',
    };

    logger.info(
      `[AnswerEval] Evaluating Q${currentQuestion.questionNumber} [Track: ${evaluationContext.careerTrack} | Exp: ${evaluationContext.experienceLevel} | Type: ${evaluationContext.interviewType || evaluationContext.category} | Competency: ${evaluationContext.competency}]`
    );

    return answerEvaluator.evaluateAnswer(evaluationContext);
  }

  /**
   * Determines whether an adaptive follow-up question should be generated.
   *
   * @param {object} params - { interview, currentQuestion, evaluation, candidateAnswer }
   * @returns {object} - { shouldFollowUp: boolean, strategy: string, targetDifficulty: string, reason: string }
   */
  shouldGenerateFollowUp({ interview, currentQuestion, evaluation, candidateAnswer }) {
    return adaptiveEngine.shouldGenerateFollowUp({
      interview,
      currentQuestion,
      evaluation,
      candidateAnswer,
    });
  }

  /**
   * Generates a context-aware, track-isolated adaptive follow-up question.
   *
   * @param {object} params
   * @returns {Promise<object|null>}
   */
  async generateFollowUpQuestion({
    interview,
    currentQuestion,
    candidateAnswer,
    evaluation,
    strategy,
    probeFocus,
    targetDifficulty,
    reason,
    priorTurns = [],
  }) {
    return adaptiveEngine.generateFollowUpQuestion({
      interview,
      currentQuestion,
      candidateAnswer,
      evaluation,
      strategy,
      probeFocus,
      targetDifficulty,
      reason,
      priorTurns,
    });
  }

  /**
   * Calculates average score across a numeric array, rounded to 1 decimal place.
   */
  _average(numbers = []) {
    const valid = numbers.filter((n) => typeof n === 'number' && Number.isFinite(n));
    if (valid.length === 0) return 0;
    const sum = valid.reduce((acc, n) => acc + n, 0);
    return Math.round((sum / valid.length) * 10) / 10;
  }

  /**
   * Synthesizes the complete final scorecard and performance analysis report
   * for an interview after all questions are completed.
   *
   * Deterministic Scorecard Aggregation Methodology:
   * 1. Evaluated Filter: Only responses with valid evaluations and status !== 'evaluation_unavailable'
   *    are included in scoring calculations. Unevaluated responses are excluded to avoid score fabrication.
   * 2. Adaptive Follow-Up Question Weighting:
   *    When a base question has an associated follow-up:
   *      compositeQuestionScore = round((0.70 * baseScore) + (0.30 * followUpScore), 1)
   *    Stand-alone base questions have composite score = baseScore.
   * 3. Overall Interview Score:
   *    overallScore = round(mean(compositeQuestionScores), 1)
   * 4. Per-Competency Aggregation:
   *    competencyScore[c] = round(mean(evaluated scores mapped to competency c), 1)
   * 5. Dimensional Scores (Relevance, Clarity, Completeness):
   *    Arithmetic mean of the respective criterion scores across all evaluated responses.
   *
   * @param {object} params
   * @param {object} params.interview - Interview document
   * @param {Array<object>} params.responses - All Response documents for this interview
   * @returns {Promise<object>} Complete scorecard ready for Report creation
   */
  async generateFinalScorecard({ interview, responses = [] }) {
    if (!interview || !Array.isArray(responses) || responses.length === 0) {
      throw ApiError.badRequest('Interview and non-empty responses array are required to generate scorecard');
    }

    // 1. Separate evaluated vs unevaluated responses (zero score fabrication for unevaluated answers)
    const evaluatedResponses = responses.filter(
      (r) => r.evaluation && r.evaluation.evaluationStatus !== 'evaluation_unavailable'
    );

    // 2. Pair base questions with their adaptive follow-ups to compute composite question scores
    const baseResponses = responses.filter((r) => !r.isFollowUp);
    const followUpResponses = responses.filter((r) => r.isFollowUp);

    const compositeScores = [];
    const pairedFollowUpNumbers = new Set();

    for (const base of baseResponses) {
      if (!base.evaluation || base.evaluation.evaluationStatus === 'evaluation_unavailable') {
        continue; // Unevaluated, do not fabricate score into composite pool
      }
      const baseScore = base.evaluation.score ?? base.evaluation.overallScore ?? 0;
      
      // Find all validly evaluated follow-ups matching this base question
      const matchingFollowUps = followUpResponses.filter(
        (fu) => fu.parentQuestionNumber === base.questionNumber &&
                fu.evaluation &&
                fu.evaluation.evaluationStatus !== 'evaluation_unavailable'
      );

      if (matchingFollowUps.length > 0) {
        matchingFollowUps.forEach((fu) => pairedFollowUpNumbers.add(fu.questionNumber));
        const avgFuScore = matchingFollowUps.reduce(
          (acc, fu) => acc + (fu.evaluation.score ?? fu.evaluation.overallScore ?? 0),
          0
        ) / matchingFollowUps.length;
        const composite = Math.round(((0.70 * baseScore) + (0.30 * avgFuScore)) * 10) / 10;
        compositeScores.push(composite);
      } else {
        // Base answer without follow-up, or all follow-ups unavailable (no penalty for missing follow-up)
        compositeScores.push(baseScore);
      }
    }

    // Include any valid evaluated follow-up whose parent was unavailable or not found
    for (const fu of followUpResponses) {
      if (!pairedFollowUpNumbers.has(fu.questionNumber) && fu.evaluation && fu.evaluation.evaluationStatus !== 'evaluation_unavailable') {
        compositeScores.push(fu.evaluation.score ?? fu.evaluation.overallScore ?? 0);
      }
    }

    // If there were only follow-ups or no base questions paired, fallback to all evaluated scores
    const scorePool = compositeScores.length > 0
      ? compositeScores
      : evaluatedResponses.map((r) => r.evaluation.score ?? r.evaluation.overallScore ?? 0);

    const scores = {
      overall: this._average(scorePool),
      relevance: this._average(evaluatedResponses.map((r) => r.evaluation?.relevance ?? r.evaluation?.score)),
      clarity: this._average(evaluatedResponses.map((r) => r.evaluation?.clarity ?? r.evaluation?.score)),
      completeness: this._average(evaluatedResponses.map((r) => r.evaluation?.completeness ?? r.evaluation?.score)),
    };

    // 3. Build per-question summaries and calculate competency-wise scores
    const competencyBuckets = {};

    const questionSummaries = responses.map((r) => {
      const matchingQ = (interview.questions || []).find(
        (q) => q.questionNumber === r.questionNumber || (q._id && r.questionId && q._id.toString() === r.questionId.toString())
      );

      const comp = r.evaluation?.competency || matchingQ?.competency || 'General Competency';
      const isEvaluated = r.evaluation && r.evaluation.evaluationStatus !== 'evaluation_unavailable';
      const qScore = isEvaluated ? (r.evaluation.score ?? r.evaluation.overallScore ?? 0) : 0;

      if (isEvaluated) {
        if (!competencyBuckets[comp]) {
          competencyBuckets[comp] = [];
        }
        competencyBuckets[comp].push(qScore);
      }

      return {
        questionNumber: r.questionNumber,
        questionText: r.questionText,
        answerText: r.answerText || '',
        score: qScore,
        feedback: r.evaluation?.feedback || r.evaluation?.overallFeedback || (isEvaluated ? '' : 'Evaluation unavailable for this question.'),
        strengths: r.evaluation?.strengths && r.evaluation.strengths.length > 0
          ? r.evaluation.strengths
          : (r.evaluation?.keyTopicsCovered || []),
        improvements: r.evaluation?.improvementAreas && r.evaluation.improvementAreas.length > 0
          ? r.evaluation.improvementAreas
          : (r.evaluation?.improvements || r.evaluation?.suggestions || []),
        rubricType: r.evaluation?.rubricType,
        criteria: r.evaluation?.criteria || [],
        criterionScores: r.evaluation?.criterionScores || {},
        supportingEvidence: r.evaluation?.supportingEvidence || r.evaluation?.evidence || [],
        missingEvidence: r.evaluation?.missingEvidence || [],
        correctConcepts: r.evaluation?.correctConcepts || [],
        missingConcepts: r.evaluation?.missingConcepts || [],
        incorrectConcepts: r.evaluation?.incorrectConcepts || [],
        suggestedReferenceAnswer: r.evaluation?.suggestedReferenceAnswer || matchingQ?.idealAnswer || '',
        suggestedFollowUp: r.evaluation?.suggestedFollowUp || '',
        confidence: r.evaluation?.confidence ?? (isEvaluated ? 0.85 : 0.0),
        evaluationLimitations: r.evaluation?.evaluationLimitations || [],
        requiresHumanReview: Boolean(r.evaluation?.requiresHumanReview || !isEvaluated),
        isFollowUp: Boolean(r.isFollowUp || matchingQ?.isFollowUp),
        parentQuestionNumber: r.parentQuestionNumber || matchingQ?.parentQuestionNumber || null,
        followUpType: matchingQ?.followUpType || null,
        followUpReason: matchingQ?.followUpReason || null,
        competency: comp,
        verifiedCandidateTier: r.evaluation?.verifiedCandidateTier || interview.experienceLevel || 'UNSPECIFIED',
        demonstratedTier: r.evaluation?.demonstratedTier || 'UNSPECIFIED',
        evidenceValidationStatus: r.evaluation?.evidenceValidationStatus || 'VERIFIED',
        evaluationStatus: r.evaluation?.evaluationStatus || (isEvaluated ? 'completed' : 'evaluation_unavailable'),
        evaluationVersion: r.evaluation?.evaluationVersion || 'v5.0-role-aware',
        transparentAssessment:
          r.evaluation?.transparentAssessment && r.evaluation.transparentAssessment.assessmentReason
            ? r.evaluation.transparentAssessment
            : answerEvaluator.buildTransparentAssessment({
                competency: comp,
                criteriaList: r.evaluation?.criteria || [],
                supportingEvidenceStrings: r.evaluation?.supportingEvidence || r.evaluation?.evidence || [],
                strengths: r.evaluation?.strengths || [],
                improvements: r.evaluation?.improvementAreas || r.evaluation?.improvements || [],
                suggestedFollowUp: matchingQ?.followUpReason ? '' : (r.evaluation?.suggestedFollowUp || ''),
                overallFeedback: r.evaluation?.overallFeedback || r.evaluation?.feedback || '',
                finalScore: qScore,
                evaluationStatus: r.evaluation?.evaluationStatus || (isEvaluated ? 'completed' : 'evaluation_unavailable'),
                missingConcepts: r.evaluation?.missingConcepts || [],
                incorrectConcepts: r.evaluation?.incorrectConcepts || [],
                wordCount: String(r.answerText || '').trim().split(/\s+/).filter(Boolean).length,
                evidenceValidationStatus: r.evaluation?.evidenceValidationStatus || 'UNVERIFIED',
              }),
      };
    });

    // 4. Compute competency score map (only from evaluated questions)
    const competencyScores = {};
    for (const [comp, compScores] of Object.entries(competencyBuckets)) {
      competencyScores[comp] = this._average(compScores);
    }

    // 5. Synthesize AI scorecard and analysis
    const analysis = await answerEvaluator.generateFinalScorecard({
      category: interview.category,
      role: interview.role,
      careerTrack: interview.careerTrack || 'UNSPECIFIED',
      experienceLevel: interview.experienceLevel || 'UNSPECIFIED',
      interviewType: interview.interviewType || null,
      difficulty: interview.difficulty || 'beginner',
      questionSummaries,
      competencyScores,
    });

    // 6. Gather adaptive summary
    const followUps = responses.filter((r) => r.isFollowUp);
    const adaptiveSummary = {
      followUpsTriggered: followUps.length,
      strategiesUsed: [...new Set(questionSummaries.filter((q) => q.followUpType).map((q) => q.followUpType))],
      resolvedGaps: questionSummaries
        .filter((q) => q.isFollowUp && q.score >= 6.0)
        .flatMap((q) => q.correctConcepts)
        .slice(0, 5),
    };

    const requiresHumanReview = Boolean(
      analysis.requiresHumanReview || questionSummaries.some((q) => q.requiresHumanReview)
    );
    const reviewReason = requiresHumanReview
      ? (analysis.reviewReason || questionSummaries.find((q) => q.reviewReason)?.reviewReason || 'One or more responses were flagged for human reviewer assessment.')
      : '';

    return {
      scores,
      competencyScores,
      questionSummaries,
      strengths: analysis.strengths,
      weaknesses: analysis.weaknesses,
      recommendations: analysis.recommendations,
      verifiedCandidateTier: analysis.verifiedCandidateTier || interview.experienceLevel || 'UNSPECIFIED',
      demonstratedOverallLevel: analysis.demonstratedOverallLevel || 'UNSPECIFIED',
      experienceLevelAssessment: analysis.experienceLevelAssessment,
      roleAlignment: analysis.roleAlignment,
      communicationAssessment: analysis.communicationAssessment,
      assessmentLimitations: analysis.assessmentLimitations,
      overallFeedback: analysis.overallFeedback,
      adaptiveSummary,
      requiresHumanReview,
      reviewReason,
    };
  }
}

module.exports = new AnswerEvaluationService();
