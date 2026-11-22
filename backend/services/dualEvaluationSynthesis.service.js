const logger = require('../utils/logger');
const ApiError = require('../utils/ApiError');
const Report = require('../models/Report');
const mysqlService = require('./mysql.service');
const {
  getRubricForCategory,
  RUBRIC_DEFINITIONS,
} = require('../src/ai/rubrics/interviewRubrics');

/**
 * DualEvaluationSynthesisService
 *
 * Implements Phase 6.4: Human Scorecard Submission & Dual-Evaluation Report Synthesis.
 * Harmonizes AI objective rubric evaluation with Human Expert practitioner scorecards.
 */
class DualEvaluationSynthesisService {
  /**
   * Validate and normalize human criteria scores against the modality rubric.
   *
   * @param {Object} criteriaScores - e.g. { architecturalSoundness: 8.5 } or { architecturalSoundness: { score: 8.5, feedback: "..." } }
   * @param {string} rubricType - Canonical rubric identifier or interview modality
   * @param {string} defaultCategory - Fallback category/interview type
   * @returns {Object} { rubricType, normalizedCriteria, computedOverallScore, legacyScores }
   */
  validateAndNormalizeHumanCriteria(criteriaScores = {}, rubricType = null, defaultCategory = 'technical') {
    const categoryKey = rubricType || defaultCategory || 'technical';
    const rubric = getRubricForCategory(categoryKey);
    const resolvedRubricType = rubric?.id || 'technical';

    const normalizedCriteria = {};
    let weightedSum = 0;
    let totalWeight = 0;

    for (const crit of rubric.criteria) {
      const input = criteriaScores[crit.id] ?? criteriaScores[crit.name];
      let scoreVal = null;
      let critFeedback = '';

      if (input !== undefined && input !== null) {
        if (typeof input === 'object') {
          scoreVal = parseFloat(input.score);
          critFeedback = typeof input.feedback === 'string' ? input.feedback : '';
        } else {
          scoreVal = parseFloat(input);
        }
      }

      if (scoreVal !== null && !isNaN(scoreVal)) {
        if (scoreVal < 0 || scoreVal > 10) {
          throw ApiError.badRequest(
            `Criterion '${crit.label}' score must be between 0.0 and 10.0 (received ${scoreVal})`
          );
        }
      } else {
        // Fallback default score if criterion not provided
        scoreVal = 7.5;
      }

      const roundedScore = Number(scoreVal.toFixed(1));
      normalizedCriteria[crit.id] = {
        criterionId: crit.id,
        label: crit.label,
        weight: crit.weight,
        score: roundedScore,
        weightedScore: Number((roundedScore * crit.weight).toFixed(2)),
        feedback: critFeedback || crit.description,
      };

      weightedSum += roundedScore * crit.weight;
      totalWeight += crit.weight;
    }

    const computedOverallScore = totalWeight > 0
      ? Number((weightedSum / totalWeight).toFixed(1))
      : 7.5;

    // Map to legacy 4-scores for 100% backward compatibility
    const critKeys = Object.keys(normalizedCriteria);
    const legacyScores = {
      technicalScore: normalizedCriteria[critKeys[0]]?.score ?? computedOverallScore,
      problemSolvingScore: normalizedCriteria[critKeys[1]]?.score ?? computedOverallScore,
      communicationScore:
        normalizedCriteria.clarityOfExplanation?.score ??
        normalizedCriteria[critKeys[critKeys.length - 1]]?.score ??
        computedOverallScore,
      confidenceScore:
        normalizedCriteria[critKeys[2]]?.score ??
        normalizedCriteria[critKeys[critKeys.length - 2]]?.score ??
        computedOverallScore,
    };

    return {
      rubricType: resolvedRubricType,
      rubricName: rubric.name,
      normalizedCriteria,
      computedOverallScore,
      legacyScores,
    };
  }

  /**
   * Extract average AI criteria scores from an existing AI Report.
   */
  extractAiCriteriaScores(aiReport, rubricDefinition) {
    const aiScores = {};
    if (!aiReport) return aiScores;

    const questionSummaries = aiReport.questionSummaries || [];

    for (const crit of rubricDefinition.criteria) {
      const matchedScores = [];

      for (const q of questionSummaries) {
        if (q.criterionScores && q.criterionScores[crit.id]) {
          const s = q.criterionScores[crit.id].score;
          if (s !== undefined && !isNaN(s)) matchedScores.push(Number(s));
        } else if (Array.isArray(q.criteria)) {
          const found = q.criteria.find(
            (c) => c.name === crit.id || c.id === crit.id || c.label === crit.label
          );
          if (found && found.score !== undefined && !isNaN(found.score)) {
            matchedScores.push(Number(found.score));
          }
        }
      }

      if (matchedScores.length > 0) {
        const avg = matchedScores.reduce((sum, v) => sum + v, 0) / matchedScores.length;
        aiScores[crit.id] = Number(avg.toFixed(1));
      } else {
        // Fallback to AI overall score
        aiScores[crit.id] = Number((aiReport.scores?.overall ?? 7.0).toFixed(1));
      }
    }

    return aiScores;
  }

  /**
   * Determine agreement level between AI and Human scores based on variance.
   */
  calculateAgreementLevel(variance) {
    const absVar = Math.abs(variance);
    if (absVar <= 1.5) return 'STRONG_ALIGNMENT';
    if (absVar <= 3.0) return 'MODERATE_ALIGNMENT';
    return 'DIVERGENT';
  }

  /**
   * Determine hiring consensus between AI and Human recommendations.
   */
  determineHiringConsensus(aiOverallScore, humanRecommendation) {
    let aiRec = 'hire';
    if (aiOverallScore >= 8.0) aiRec = 'strong_hire';
    else if (aiOverallScore >= 6.5) aiRec = 'hire';
    else if (aiOverallScore >= 5.0) aiRec = 'leaning_hire';
    else aiRec = 'no_hire';

    const humanRec = (humanRecommendation || 'hire').toLowerCase();

    let consensus = 'CONDITIONAL_HIRE';
    const isAiHire = aiRec === 'strong_hire' || aiRec === 'hire';
    const isHumanHire = humanRec === 'strong_hire' || humanRec === 'hire';
    const isAiNoHire = aiRec === 'no_hire';
    const isHumanNoHire = humanRec === 'no_hire';

    if (isAiHire && isHumanHire) {
      consensus = 'UNANIMOUS_HIRE';
    } else if (isAiNoHire && isHumanNoHire) {
      consensus = 'UNANIMOUS_NO_HIRE';
    } else if ((isAiHire && isHumanNoHire) || (isAiNoHire && isHumanHire)) {
      consensus = 'SPLIT_DECISION';
    } else {
      consensus = 'CONDITIONAL_HIRE';
    }

    return {
      aiRecommendation: aiRec,
      humanRecommendation: humanRec,
      consensus,
    };
  }

  /**
   * Synthesize dual scorecard combining AI Report and Human Scorecard.
   */
  synthesizeDualScorecard(aiReport, humanEvaluation) {
    const aiOverall = Number(parseFloat(aiReport.scores?.overall ?? 0).toFixed(1));
    const humanOverall = Number(parseFloat(humanEvaluation.overall_score ?? 0).toFixed(1));
    const variance = Number(Math.abs(humanOverall - aiOverall).toFixed(1));
    const agreementLevel = this.calculateAgreementLevel(variance);

    const rubricType = humanEvaluation.rubric_type || aiReport.category || 'technical';
    const rubric = getRubricForCategory(rubricType);
    const aiCriteria = this.extractAiCriteriaScores(aiReport, rubric);

    let parsedHumanCriteria = {};
    try {
      parsedHumanCriteria =
        typeof humanEvaluation.criteria_scores === 'string'
          ? JSON.parse(humanEvaluation.criteria_scores)
          : humanEvaluation.criteria_scores || {};
    } catch {
      parsedHumanCriteria = {};
    }

    const criteriaComparison = rubric.criteria.map((crit) => {
      const aiScore = aiCriteria[crit.id] ?? aiOverall;
      const humanEntry = parsedHumanCriteria[crit.id];
      const humanScore = humanEntry
        ? typeof humanEntry === 'object'
          ? Number(humanEntry.score)
          : Number(humanEntry)
        : humanOverall;
      const delta = Number((humanScore - aiScore).toFixed(1));

      let status = 'aligned';
      if (Math.abs(delta) > 1.0) {
        status = humanScore > aiScore ? 'higher_human' : 'higher_ai';
      }

      return {
        criterionId: crit.id,
        label: crit.label,
        weight: crit.weight,
        aiScore,
        humanScore,
        delta,
        status,
      };
    });

    const consensus = this.determineHiringConsensus(aiOverall, humanEvaluation.recommendation);

    // Build synthesized narrative summary
    let agreementNarrative = '';
    if (agreementLevel === 'STRONG_ALIGNMENT') {
      agreementNarrative = `Both the AI assessment (${aiOverall}/10) and expert interviewer evaluation (${humanOverall}/10) demonstrate strong consensus on the candidate's core readiness.`;
    } else if (agreementLevel === 'MODERATE_ALIGNMENT') {
      agreementNarrative = `The AI evaluation (${aiOverall}/10) and practitioner scorecard (${humanOverall}/10) show moderate alignment with nuanced variance in practical execution.`;
    } else {
      agreementNarrative = `A notable divergence of ${variance} points exists between the algorithmic benchmark (${aiOverall}/10) and the industry expert's evaluation (${humanOverall}/10).`;
    }

    const synthesizedSummary = `${agreementNarrative} Overall hiring consensus is classified as ${consensus.consensus}. Evaluators recommend targeted preparation focusing on observed growth areas.`;

    return {
      hasDualEvaluation: true,
      overallComparison: {
        aiOverallScore: aiOverall,
        humanOverallScore: humanOverall,
        variance,
        agreementLevel,
      },
      criteriaComparison,
      hiringConsensus: consensus,
      synthesizedSummary,
      synthesizedAt: new Date(),
    };
  }

  /**
   * Link an expert evaluation to an AI Report and synthesize the dual scorecard.
   *
   * @param {string} bookingId - MySQL interviewer_bookings ID
   * @param {Object} humanEvaluation - MySQL evaluation row
   * @param {string} [optionalInterviewId] - Explicit MongoDB Interview ID
   * @param {string} [candidateId] - Candidate user ID
   * @returns {Promise<Object>}
   */
  async linkAndSynthesize(bookingId, humanEvaluation, optionalInterviewId = null, candidateId = null) {
    try {
      let aiReport = null;

      // 1. If evaluation already has dual_report_id, fetch the exact report directly
      if (humanEvaluation.dual_report_id) {
        aiReport = await Report.findById(humanEvaluation.dual_report_id);
      }

      // 2. Look up by optional explicit interviewId
      if (!aiReport && optionalInterviewId) {
        aiReport = await Report.findOne({ interviewId: optionalInterviewId });
      }

      // 3. Fallback: Find candidate's report by candidate ID
      if (!aiReport && candidateId) {
        const User = require('../models/User');
        const mongoUser = await User.findOne({
          $or: [{ supabaseId: candidateId }, { email: candidateId }],
        });

        if (mongoUser) {
          aiReport = await Report.findOne({ userId: mongoUser._id }).sort({ createdAt: -1 });
        }
      }

      if (!aiReport) {
        logger.info(`[DualSynthesis] No matching AI report found for booking ${bookingId}`);
        return {
          synthesized: false,
          message: 'No corresponding AI report found for candidate',
        };
      }

      const dualScorecard = this.synthesizeDualScorecard(aiReport, humanEvaluation);

      // Parse human scorecard fields
      let strengths = [];
      let growthAreas = [];
      let recommendedTopics = [];
      let parsedCriteria = {};

      try {
        strengths =
          typeof humanEvaluation.strengths === 'string'
            ? JSON.parse(humanEvaluation.strengths)
            : humanEvaluation.strengths || [];
        growthAreas =
          typeof humanEvaluation.growth_areas === 'string'
            ? JSON.parse(humanEvaluation.growth_areas)
            : humanEvaluation.growth_areas || [];
        recommendedTopics =
          typeof humanEvaluation.recommended_topics === 'string'
            ? JSON.parse(humanEvaluation.recommended_topics)
            : humanEvaluation.recommended_topics || [];
        parsedCriteria =
          typeof humanEvaluation.criteria_scores === 'string'
            ? JSON.parse(humanEvaluation.criteria_scores)
            : humanEvaluation.criteria_scores || {};
      } catch {
        // Fallback to empty arrays
      }

      // Update MongoDB Report
      aiReport.humanEvaluationId = humanEvaluation.id;
      aiReport.humanScorecard = {
        evaluationId: humanEvaluation.id,
        overallScore: parseFloat(humanEvaluation.overall_score),
        rubricType: humanEvaluation.rubric_type || aiReport.category,
        criteriaScores: parsedCriteria,
        technicalScore: parseFloat(humanEvaluation.technical_score),
        problemSolvingScore: parseFloat(humanEvaluation.problem_solving_score),
        communicationScore: parseFloat(humanEvaluation.communication_score),
        confidenceScore: parseFloat(humanEvaluation.confidence_score),
        detailedFeedback: humanEvaluation.detailed_feedback,
        strengths,
        growthAreas,
        recommendedTopics,
        recommendation: humanEvaluation.recommendation || 'hire',
        interviewerId: humanEvaluation.interviewer_id,
        submittedAt: humanEvaluation.created_at || new Date(),
        isLocked: true,
      };
      aiReport.dualScorecard = dualScorecard;

      await aiReport.save();

      // Update MySQL interviewer_evaluations with dual_report_id
      await mysqlService.query(
        'UPDATE interviewer_evaluations SET dual_report_id = ? WHERE id = ?',
        [aiReport._id.toString(), humanEvaluation.id]
      );

      logger.info(
        `[DualSynthesis] Successfully synthesized dual scorecard for evaluation ${humanEvaluation.id} and report ${aiReport._id}`
      );

      return {
        synthesized: true,
        reportId: aiReport._id.toString(),
        dualScorecard,
      };
    } catch (err) {
      logger.error(`[DualSynthesis] Synthesis failed for booking ${bookingId}: ${err.message}`);
      return {
        synthesized: false,
        error: err.message,
      };
    }
  }
}

module.exports = new DualEvaluationSynthesisService();
