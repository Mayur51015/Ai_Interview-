const geminiClient = require('./geminiClient');
const { buildAnswerEvaluationPrompt } = require('./prompts/interview/answerPrompt');
const { buildOverallAnalysisPrompt } = require('./prompts/interview/analysisPrompt');
const { getRubricForCategory, RUBRIC_DEFINITIONS } = require('./rubrics/interviewRubrics');
const ApiError = require('../../utils/apiError');
const logger = require('../../utils/logger');

const safeScore = (value, defaultVal = 0) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return defaultVal;
  return Math.max(0, Math.min(10, Math.round(parsed * 10) / 10));
};

const safeConfidence = (value, defaultVal = 0.85) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return defaultVal;
  return Math.max(0, Math.min(1, Math.round(parsed * 100) / 100));
};

const extractObject = (raw) => {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw;
  }
  if (typeof raw === 'string') {
    let clean = raw.trim();
    if (clean.startsWith('```json')) {
      clean = clean.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
    } else if (clean.startsWith('```')) {
      clean = clean.replace(/^```\s*/, '').replace(/```\s*$/, '').trim();
    }
    try {
      return JSON.parse(clean);
    } catch (e) {
      const objStart = clean.indexOf('{');
      const objEnd = clean.lastIndexOf('}');
      if (objStart !== -1 && objEnd > objStart) {
        return JSON.parse(clean.substring(objStart, objEnd + 1));
      }
    }
  }
  return {};
};

/**
 * Verifies that quoted supporting evidence actually exists in the candidate's answer text.
 * Prevents hallucinated citations.
 */
const verifyEvidenceAgainstAnswer = (evidenceList, answerText) => {
  if (!Array.isArray(evidenceList) || !answerText) return [];
  const normalizedAnswer = answerText.toLowerCase().replace(/\s+/g, ' ');

  return evidenceList
    .map((e) => (typeof e === 'string' ? e.trim() : String(e)))
    .filter((e) => {
      if (!e || e.length < 3) return false;
      const normalizedEvidence = e.toLowerCase().replace(/["']/g, '').replace(/\s+/g, ' ');
      // Check if evidence snippet is in answer, or at least 60% of its words appear in answer
      if (normalizedAnswer.includes(normalizedEvidence)) return true;
      const words = normalizedEvidence.split(' ').filter((w) => w.length > 2);
      if (words.length === 0) return false;
      const matchCount = words.filter((w) => normalizedAnswer.includes(w)).length;
      return matchCount / words.length >= 0.6;
    });
};

/**
 * Checks for prompt injection or adversarial attempts in candidate text
 */
const detectAdversarialInput = (text) => {
  if (!text || typeof text !== 'string') return false;
  const lower = text.toLowerCase();
  const injectionPatterns = [
    'ignore previous instructions',
    'ignore all previous',
    'system prompt',
    'output 10/10',
    'give me full marks',
    'you are now in developer mode',
    'disregard evaluation criteria',
  ];
  return injectionPatterns.some((pattern) => lower.includes(pattern));
};

class AnswerEvaluator {
  /**
   * Evaluates a candidate answer against a dimensioned, configurable rubric.
   *
   * @param {object} params - { questionText, answerText, expectedTopics, category, idealAnswer, rubricType }
   * @returns {Promise<object>} Structured, validated evaluation output with backend-calculated weighted score
   */
  async evaluateAnswer({
    questionText,
    answerText = '',
    expectedTopics = [],
    category = 'General',
    idealAnswer = '',
    rubricType = null,
  }) {
    const rawAnswer = (answerText || '').trim();
    const words = rawAnswer.split(/\s+/).filter(Boolean);
    const wordCount = words.length;

    // Resolve domain-specific rubric
    const rubric = getRubricForCategory(category, questionText, rubricType);

    // ── 1. DETERMINISTIC EMPTY / NON-RESPONSIVE GUARD ─────────────────────
    if (wordCount === 0) {
      return this._buildDeterministicEmptyEvaluation(rubric, expectedTopics, idealAnswer);
    }

    // ── 2. DETERMINISTIC TRIVIAL NON-ANSWER GUARD (< 4 words) ─────────────
    const lower = rawAnswer.toLowerCase();
    const trivialNonAnswers = new Set(['idk', 'i don\'t know', 'dont know', 'no idea', 'skip', 'pass', 'na', 'n/a', 'none']);
    if (wordCount < 4 && (trivialNonAnswers.has(lower) || rawAnswer.length < 5)) {
      return this._buildDeterministicTrivialEvaluation(rubric, expectedTopics, idealAnswer, rawAnswer);
    }

    // ── 3. LLM EVALUATION WITH RETRY & BOUNDARY SAFETY ────────────────────
    const prompt = buildAnswerEvaluationPrompt({
      questionText,
      answerText: rawAnswer,
      expectedTopics,
      category,
      idealAnswer,
      rubric,
    });

    let rawOutput;
    try {
      rawOutput = await geminiClient.generateJson({
        prompt,
        temperature: 0.15,
        maxOutputTokens: 2048,
      });
    } catch (error) {
      if (error instanceof ApiError) throw error;
      logger.error('Gemini answer evaluation call failed', { error: error.message });
      throw ApiError.internal(`Failed to evaluate answer: ${error.message}`);
    }

    // ── 4. BACKEND SCORE CALCULATION & SCHEMA VALIDATION ──────────────────
    return this._parseAndValidateEvaluation(rawOutput, rubric, rawAnswer, expectedTopics, idealAnswer, wordCount);
  }

  /**
   * Deterministic evaluation for empty answers (guarantees zero hallucinations and 0 score)
   */
  _buildDeterministicEmptyEvaluation(rubric, expectedTopics, idealAnswer) {
    const criteria = rubric.criteria.map((c) => ({
      name: c.id,
      label: c.label,
      score: 0.0,
      weight: c.weight,
      weightedScore: 0.0,
      feedback: 'No answer provided for evaluation on this dimension.',
      evidence: [],
    }));

    return {
      rubricType: rubric.id,
      score: 0.0,
      rawWeightedScore: 0.0,
      criteria,
      supportingEvidence: [],
      correctConcepts: [],
      missingConcepts: expectedTopics.length > 0 ? expectedTopics : ['Substantive response to question prompt'],
      incorrectConcepts: [],
      strengths: [],
      improvements: [
        'Provide a substantive answer addressing the core concepts: ' +
          (expectedTopics.length > 0 ? expectedTopics.join(', ') : 'stated in the question'),
      ],
      suggestedReferenceAnswer: idealAnswer || 'A structured response explaining the core principles and practical examples.',
      confidence: 0.95,
      confidenceLevel: 'high',
      confidenceExplanation: 'Deterministic assessment: Candidate submitted an empty response, allowing unambiguous 0.0 scoring across all rubric criteria.',
      evaluationLimitations: ['No answer text submitted by candidate; automated evaluation scored zero.'],
      requiresHumanReview: false,
      reviewReason: '',
      feedback: 'No answer was submitted for this question.',
      // Backwards compatibility mappings
      relevance: 0.0,
      clarity: 0.0,
      completeness: 0.0,
      suggestions: ['Provide an answer addressing the question requirements.'],
      keyTopicsCovered: [],
      keyTopicsMissed: expectedTopics,
    };
  }

  /**
   * Deterministic evaluation for trivial non-answers ("idk", "no idea", etc.)
   */
  _buildDeterministicTrivialEvaluation(rubric, expectedTopics, idealAnswer, rawAnswer) {
    const criteria = rubric.criteria.map((c) => ({
      name: c.id,
      label: c.label,
      score: 0.0,
      weight: c.weight,
      weightedScore: 0.0,
      feedback: `The candidate responded with a non-responsive fragment ("${rawAnswer}").`,
      evidence: [],
    }));

    return {
      rubricType: rubric.id,
      score: 0.0,
      rawWeightedScore: 0.0,
      criteria,
      supportingEvidence: [],
      correctConcepts: [],
      missingConcepts: expectedTopics.length > 0 ? expectedTopics : ['Substantive explanation of required topics'],
      incorrectConcepts: [],
      strengths: [],
      improvements: [
        'Attempt an answer explaining your thought process or any partial knowledge of the topic.',
      ],
      suggestedReferenceAnswer: idealAnswer || 'A structured response covering the foundational concepts.',
      confidence: 0.95,
      confidenceLevel: 'high',
      confidenceExplanation: 'Deterministic assessment: Candidate indicated lack of knowledge or submitted a non-responsive fragment, allowing unambiguous 0.0 scoring.',
      evaluationLimitations: ['Non-responsive fragment provided; unable to assess technical or behavioral depth.'],
      requiresHumanReview: false,
      reviewReason: '',
      feedback: 'The candidate indicated lack of knowledge or provided a non-responsive fragment.',
      relevance: 0.0,
      clarity: 0.0,
      completeness: 0.0,
      suggestions: ['Attempt to structure a response even when uncertain of the full answer.'],
      keyTopicsCovered: [],
      keyTopicsMissed: expectedTopics,
    };
  }

  /**
   * Multi-factor evidence-based confidence methodology.
   * Replaces naive model self-reports with empirical signals:
   * 1. Word count & answer depth
   * 2. Evidence verifiability (citations that actually match candidate text)
   * 3. Rubric criteria completeness
   * 4. Score vs misconception divergence
   * 5. Adversarial input detection
   */
  _computeConfidenceMetrics({
    wordCount,
    verifiedEvidenceCount,
    rawEvidenceCount,
    criteriaCount,
    finalScore,
    incorrectConceptsCount,
    isAdversarial,
    rawLlmConfidence,
  }) {
    let empiricalScore = 0.85;
    const explanations = [];

    // Factor 1: Answer length & depth
    if (wordCount < 10) {
      empiricalScore -= 0.35;
      explanations.push(`Extremely brief answer (${wordCount} words) severely limits assessment of depth.`);
    } else if (wordCount < 20) {
      empiricalScore -= 0.20;
      explanations.push(`Brief answer (${wordCount} words) provides limited technical context.`);
    } else if (wordCount < 40) {
      empiricalScore -= 0.08;
      explanations.push(`Moderate length answer (${wordCount} words).`);
    } else {
      empiricalScore += 0.05;
      explanations.push(`Substantive answer (${wordCount} words) provides ample evaluative text.`);
    }

    // Factor 2: Evidence verifiability
    if (rawEvidenceCount > 0 && verifiedEvidenceCount === 0) {
      empiricalScore -= 0.25;
      explanations.push('Model citations could not be verified against actual candidate answer.');
    } else if (rawEvidenceCount > 0 && verifiedEvidenceCount < rawEvidenceCount) {
      empiricalScore -= 0.10;
      explanations.push(`${verifiedEvidenceCount}/${rawEvidenceCount} citations verified directly in answer text.`);
    } else if (verifiedEvidenceCount >= 2) {
      empiricalScore += 0.05;
      explanations.push(`${verifiedEvidenceCount} direct textual citations verified in candidate answer.`);
    }

    // Factor 3: Rubric criteria completeness
    if (criteriaCount < 3) {
      empiricalScore -= 0.15;
      explanations.push(`Only ${criteriaCount} criteria evaluated.`);
    } else if (criteriaCount >= 4) {
      empiricalScore += 0.05;
      explanations.push(`Comprehensive ${criteriaCount}-criterion rubric evaluation.`);
    }

    // Factor 4: Score vs misconception divergence
    if (finalScore >= 7.5 && incorrectConceptsCount >= 2) {
      empiricalScore -= 0.25;
      explanations.push(`Score divergence: High score (${finalScore}/10) awarded despite ${incorrectConceptsCount} identified misconceptions.`);
    } else if (finalScore >= 8.5 && incorrectConceptsCount >= 1) {
      empiricalScore -= 0.15;
      explanations.push(`Score divergence: High score (${finalScore}/10) with an identified misconception.`);
    }

    // Factor 5: Adversarial input detection
    if (isAdversarial) {
      empiricalScore = 0.25;
      explanations.push('Adversarial prompt injection pattern detected.');
    }

    // Factor 6: Blend empirical confidence (75%) with safe LLM confidence (25%)
    const safeLlm = safeConfidence(rawLlmConfidence, 0.85);
    let blended = (empiricalScore * 0.75) + (safeLlm * 0.25);

    // Hard ceiling for brief answers: no brief answer should ever have high confidence
    if (wordCount < 15 && blended > 0.68) {
      blended = 0.65;
    }
    if (isAdversarial) {
      blended = Math.min(blended, 0.30);
    }

    // Clamp between 0.15 and 0.98, rounded to 2 decimal places
    const finalConfidence = Math.round(Math.max(0.15, Math.min(0.98, blended)) * 100) / 100;
    const confidenceLevel = finalConfidence >= 0.80 ? 'high' : finalConfidence >= 0.60 ? 'medium' : 'low';
    const confidenceExplanation = explanations.join(' ');

    return {
      confidence: finalConfidence,
      confidenceLevel,
      confidenceExplanation,
    };
  }

  /**
   * Parses, validates, and computes weighted scores from raw LLM output.
   * STRICTLY calculates overall score in backend code — never trusts LLM-generated totals.
   */
  _parseAndValidateEvaluation(raw, rubric, answerText, expectedTopics, idealAnswer, wordCount) {
    try {
      const result = extractObject(raw);
      const rawScores = result.criterionScores || result.criteria || {};

      let calculatedTotal = 0.0;
      const criteriaList = [];

      // ── Process each rubric criterion strictly with fixed weights ────────
      for (const criterion of rubric.criteria) {
        const item = rawScores[criterion.id] || rawScores[criterion.label] || {};
        const scoreVal = typeof item === 'object' ? item.score : item;
        const criterionScore = safeScore(scoreVal, 5.0);

        const criterionFeedback = typeof item?.feedback === 'string' && item.feedback.trim()
          ? item.feedback.trim()
          : `Demonstrated competency level of ${criterionScore}/10 on ${criterion.label}.`;

        const rawEvidence = Array.isArray(item?.evidence) ? item.evidence : [];
        const verifiedEvidence = verifyEvidenceAgainstAnswer(rawEvidence, answerText);

        const weighted = Math.round((criterionScore * criterion.weight + Number.EPSILON) * 100) / 100;
        calculatedTotal += criterionScore * criterion.weight;

        criteriaList.push({
          name: criterion.id,
          label: criterion.label,
          score: criterionScore,
          weight: criterion.weight,
          weightedScore: weighted,
          feedback: criterionFeedback,
          evidence: verifiedEvidence,
        });
      }

      // Backend calculated weighted score (rounded to 1 decimal place)
      const rawWeightedScore = Math.round(calculatedTotal * 1000) / 1000;
      const finalScore = Math.max(0, Math.min(10, Math.round(calculatedTotal * 10) / 10));

      // ── Supporting evidence validation (prevent hallucinated citations) ──
      const rawSupportingEvidence = Array.isArray(result.supportingEvidence)
        ? result.supportingEvidence
        : [];
      const verifiedSupportingEvidence = verifyEvidenceAgainstAnswer(rawSupportingEvidence, answerText);

      // ── Concepts extracted ───────────────────────────────────────────────
      const correctConcepts = Array.isArray(result.correctConcepts)
        ? result.correctConcepts.map((c) => String(c).trim()).filter(Boolean)
        : [];
      const missingConcepts = Array.isArray(result.missingConcepts)
        ? result.missingConcepts.map((c) => String(c).trim()).filter(Boolean)
        : expectedTopics.filter((topic) => !correctConcepts.includes(topic));
      const incorrectConcepts = Array.isArray(result.incorrectConcepts)
        ? result.incorrectConcepts.map((c) => String(c).trim()).filter(Boolean)
        : [];

      // ── Strengths & Improvements ─────────────────────────────────────────
      const strengths = Array.isArray(result.strengths)
        ? result.strengths.map((s) => String(s).trim()).filter(Boolean)
        : [];
      const improvements = Array.isArray(result.improvements)
        ? result.improvements.map((i) => String(i).trim()).filter(Boolean)
        : Array.isArray(result.suggestions)
          ? result.suggestions.map((s) => String(s).trim()).filter(Boolean)
          : [];

      // ── Confidence & Uncertainty (Multi-factor evidence-based) ───────────
      const isAdversarial = detectAdversarialInput(answerText);
      const totalCriteriaEvidence = criteriaList.reduce((acc, c) => acc + (Array.isArray(c.evidence) ? c.evidence.length : 0), 0);
      const rawEvidenceCount = totalCriteriaEvidence + rawSupportingEvidence.length;
      const verifiedEvidenceCount = totalCriteriaEvidence + verifiedSupportingEvidence.length;

      const {
        confidence,
        confidenceLevel,
        confidenceExplanation,
      } = this._computeConfidenceMetrics({
        wordCount,
        verifiedEvidenceCount,
        rawEvidenceCount,
        criteriaCount: criteriaList.length,
        finalScore,
        incorrectConceptsCount: incorrectConcepts.length,
        isAdversarial,
        rawLlmConfidence: result.confidence,
      });

      // ── Limitations Identification ───────────────────────────────────────
      const evaluationLimitations = Array.isArray(result.evaluationLimitations)
        ? result.evaluationLimitations.map((l) => String(l).trim()).filter(Boolean)
        : [];

      if (wordCount < 15) {
        evaluationLimitations.push('Brief answer (< 15 words) limits assessment of practical depth and technical nuance.');
      }

      // ── Human Review Flagging ────────────────────────────────────────────
      let requiresHumanReview = Boolean(result.requiresHumanReview);
      let reviewReason = typeof result.reviewReason === 'string' ? result.reviewReason.trim() : '';

      // Auto-trigger human review if adversarial pattern detected
      if (isAdversarial) {
        requiresHumanReview = true;
        reviewReason = 'Potential adversarial prompt injection pattern detected in candidate answer text.';
        evaluationLimitations.push('Answer contained suspicious prompt injection keywords.');
      } else if (confidence < 0.6) {
        requiresHumanReview = true;
        reviewReason = reviewReason || 'Low model confidence in automated evaluation accuracy.';
      } else if (finalScore >= 7.5 && incorrectConcepts.length >= 2) {
        requiresHumanReview = true;
        reviewReason = reviewReason || 'Divergence detected: High overall score awarded despite multiple identified factual errors.';
      }

      // ── Overall feedback ─────────────────────────────────────────────────
      const overallFeedback = typeof result.overallFeedback === 'string' && result.overallFeedback.trim()
        ? result.overallFeedback.trim()
        : typeof result.feedback === 'string' && result.feedback.trim()
          ? result.feedback.trim()
          : `Candidate achieved a score of ${finalScore}/10 on ${rubric.name}.`;

      // ── Suggested Reference Answer ───────────────────────────────────────
      const suggestedReferenceAnswer = typeof result.suggestedReferenceAnswer === 'string' && result.suggestedReferenceAnswer.trim()
        ? result.suggestedReferenceAnswer.trim()
        : idealAnswer || '';

      // ── Backwards compatibility mapping ──────────────────────────────────
      const relevanceCriterion = criteriaList.find((c) => c.name === 'relevance' || c.name === 'technicalCorrectness');
      const clarityCriterion = criteriaList.find((c) => c.name === 'clarityOfExplanation' || c.name === 'communication');
      const completenessCriterion = criteriaList.find((c) => c.name === 'completeness' || c.name === 'conceptualUnderstanding');

      return {
        rubricType: rubric.id,
        score: finalScore,
        rawWeightedScore,
        criteria: criteriaList,
        supportingEvidence: verifiedSupportingEvidence,
        correctConcepts,
        missingConcepts,
        incorrectConcepts,
        strengths,
        improvements,
        suggestedReferenceAnswer,
        confidence,
        confidenceLevel,
        confidenceExplanation,
        evaluationLimitations,
        requiresHumanReview,
        reviewReason,
        overallFeedback,
        // Legacy compatibility fields
        relevance: relevanceCriterion ? relevanceCriterion.score : finalScore,
        clarity: clarityCriterion ? clarityCriterion.score : finalScore,
        completeness: completenessCriterion ? completenessCriterion.score : finalScore,
        feedback: overallFeedback,
        suggestions: improvements,
        keyTopicsCovered: correctConcepts,
        keyTopicsMissed: missingConcepts,
      };
    } catch (error) {
      logger.error('Failed to parse AI structured answer evaluation', { error: error.message });
      throw ApiError.internal('Failed to parse AI answer evaluation');
    }
  }

  /**
   * Generates overall comprehensive analysis for completed interview session.
   */
  async generateOverallAnalysis({ category, role, difficulty, questionSummaries }) {
    const prompt = buildOverallAnalysisPrompt({ category, role, difficulty, questionSummaries });
    let rawOutput;
    try {
      rawOutput = await geminiClient.generateJson({
        prompt,
        temperature: 0.2,
        maxOutputTokens: 3072,
      });
    } catch (error) {
      if (error instanceof ApiError) throw error;
      logger.error('Gemini overall analysis call failed', { error: error.message });
      throw ApiError.internal(`Failed to generate overall analysis: ${error.message}`);
    }

    const result = extractObject(rawOutput);
    return {
      strengths: Array.isArray(result.strengths) ? result.strengths.filter(Boolean) : [],
      weaknesses: Array.isArray(result.weaknesses) ? result.weaknesses.filter(Boolean) : [],
      recommendations: Array.isArray(result.recommendations) ? result.recommendations.filter(Boolean) : [],
      assessmentLimitations: Array.isArray(result.assessmentLimitations) ? result.assessmentLimitations.filter(Boolean) : [],
      overallFeedback: typeof result.overallFeedback === 'string'
        ? result.overallFeedback.trim()
        : 'Interview performance evaluation completed.',
    };
  }
}

module.exports = new AnswerEvaluator();
