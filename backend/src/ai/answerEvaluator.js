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
      if (objStart !== -1) {
        let searchIndex = clean.lastIndexOf('}');
        while (searchIndex > objStart) {
          try {
            const candidate = clean.substring(objStart, searchIndex + 1);
            const parsed = JSON.parse(candidate);
            if (parsed && typeof parsed === 'object') return parsed;
          } catch (_) {
            searchIndex = clean.lastIndexOf('}', searchIndex - 1);
          }
        }
      }
    }
  }
  return {};
};

/**
 * Verifies that cited supporting evidence actually exists in the candidate's answer text.
 * Prevents hallucinated citations and validates quote ground truth.
 *
 * @param {Array<string|object>} evidenceList - List of raw evidence items
 * @param {string} answerText - The raw candidate answer text
 * @param {string} [criterionId=''] - Associated rubric criterion ID
 * @returns {Array<object>} Validated evidence objects with status and confidence
 */
/**
 * Calibration scoring bands defining performance intervals across experience tiers.
 * Explicitly defines the previously undocumented 5.5–7.4 interval.
 */
const CALIBRATION_BOUNDARIES = {
  DEFICIENT: { min: 0.0, max: 3.9, code: 'DEFICIENT', label: 'Deficient / Foundational Gaps', expectedTiers: ['UNSPECIFIED'] },
  DEVELOPING: { min: 4.0, max: 5.4, code: 'DEVELOPING', label: 'Developing / Basic Understanding', expectedTiers: ['FRESHER', 'ENTRY_LEVEL'] },
  COMPETENT: { min: 5.5, max: 7.4, code: 'COMPETENT', label: 'Competent / Autonomous Operational Delivery', expectedTiers: ['ENTRY_LEVEL', 'EXPERIENCED'] },
  ADVANCED: { min: 7.5, max: 8.4, code: 'ADVANCED', label: 'Advanced / Nuanced Trade-off & Scale Mastery', expectedTiers: ['EXPERIENCED', 'SENIOR'] },
  EXEMPLARY: { min: 8.5, max: 10.0, code: 'EXEMPLARY', label: 'Exemplary / Strategic Thought Leadership', expectedTiers: ['SENIOR', 'LEADERSHIP'] },
};

const getCalibrationBand = (score) => {
  const num = Number(score) || 0;
  if (num < 4.0) return CALIBRATION_BOUNDARIES.DEFICIENT;
  if (num < 5.5) return CALIBRATION_BOUNDARIES.DEVELOPING;
  if (num < 7.5) return CALIBRATION_BOUNDARIES.COMPETENT;
  if (num < 8.5) return CALIBRATION_BOUNDARIES.ADVANCED;
  return CALIBRATION_BOUNDARIES.EXEMPLARY;
};

/**
 * Detects superficial keyword dumping (buzzwords without connective explanatory depth).
 * Prevents candidates from earning high marks by merely listing disconnected terminology.
 */
const detectSuperficialTerminology = (answerText, words = []) => {
  if (!answerText || words.length < 5) return false;
  const lower = answerText.toLowerCase();

  const explanatoryTokens = [
    'because', 'since', 'in order to', 'so that', 'which causes', 'which prevents',
    'trade-off', 'tradeoff', 'advantage', 'disadvantage', 'mitigates', 'ensures',
    'specifically', 'configured', 'implemented', 'for example', 'such as when',
    'architecture', 'compared to', 'rather than', 'instead of', 'handles',
    'leads to', 'resulted in', 'therefore', 'however', 'consequently',
  ];

  const hasExplanatoryConnectors = explanatoryTokens.some((token) => lower.includes(token));
  const commaCount = (answerText.match(/,/g) || []).length;
  const sentenceCount = (answerText.match(/[.!?]/g) || []).length;

  if (words.length <= 35 && commaCount >= 4 && !hasExplanatoryConnectors && sentenceCount <= 1) {
    return true;
  }

  if (words.length <= 25 && commaCount >= 3 && !hasExplanatoryConnectors) {
    return true;
  }

  return false;
};

/**
 * Verifies that cited supporting evidence actually exists in the candidate's answer text.
 * Prevents hallucinated citations, validates quote ground truth, checks semantic relevance,
 * and eliminates trivial repeated words or superficial keyword dumps.
 *
 * Distinguishes between:
 * 1. Text actually present in the candidate answer (verbatimMatch / sequenceMatch).
 * 2. Text relevant to the assigned criterion (relevanceValidation).
 * 3. Evidence that genuinely demonstrates the claimed competency (DEMONSTRATES_COMPETENCY).
 *
 * @param {Array<string|object>} evidenceList - List of raw evidence items
 * @param {string} answerText - The raw candidate answer text
 * @param {string} [criterionId=''] - Associated rubric criterion ID
 * @param {object} [criterionObj=null] - Optional rubric criterion definition
 * @returns {Array<object>} Validated evidence objects with all 7 canonical properties
 */
const verifyEvidenceAgainstAnswer = (evidenceList, answerText, criterionId = '', criterionObj = null) => {
  if (!Array.isArray(evidenceList) || !answerText) return [];
  const rawAnswer = String(answerText);
  const normalizedAnswer = rawAnswer.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const answerTokens = normalizedAnswer.split(' ').filter(Boolean);

  const results = [];

  for (const item of evidenceList) {
    if (!item) continue;
    let excerpt = '';
    let explanation = '';
    let itemCriterionId = criterionId;

    if (typeof item === 'object') {
      excerpt = String(item.excerpt || item.quote || item.text || item.evidence || '').trim();
      explanation = String(item.relevanceExplanation || item.explanation || item.reason || '').trim();
      itemCriterionId = item.criterionId || item.criterionKey || criterionId;
    } else {
      excerpt = String(item).trim();
    }

    if (!excerpt || excerpt.length < 3) continue;

    const normalizedExcerpt = excerpt.toLowerCase().replace(/["']/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!normalizedExcerpt) continue;

    const excerptTokens = normalizedExcerpt.split(' ').filter(Boolean);

    // ── Check 1: Existence in Candidate Answer (Verbatim or Near-Sequence) ──
    const isVerbatim = normalizedAnswer.includes(normalizedExcerpt);
    let isPartialMatch = false;
    let matchRatio = 0.0;

    if (!isVerbatim && excerptTokens.length >= 4) {
      // Token overlap ratio
      const matchingTokens = excerptTokens.filter((t) => answerTokens.includes(t));
      const overlapRatio = matchingTokens.length / (excerptTokens.length || 1);

      // Longest contiguous match (O(N*M) search over bounded token arrays)
      let maxContiguous = 0;
      for (let eIdx = 0; eIdx < excerptTokens.length; eIdx++) {
        for (let aIdx = 0; aIdx < answerTokens.length; aIdx++) {
          let count = 0;
          while (
            eIdx + count < excerptTokens.length &&
            aIdx + count < answerTokens.length &&
            excerptTokens[eIdx + count] === answerTokens[aIdx + count]
          ) {
            count++;
          }
          if (count > maxContiguous) maxContiguous = count;
        }
      }

      const contiguousRatio = maxContiguous / excerptTokens.length;
      matchRatio = Math.max(contiguousRatio, overlapRatio);

      if (maxContiguous >= 5 || contiguousRatio >= 0.60 || (overlapRatio >= 0.70 && matchingTokens.length >= 4)) {
        isPartialMatch = true;
      }
    }

    // A: Hallucinated quotation (not in answer transcript at all)
    if (!isVerbatim && !isPartialMatch) {
      results.push({
        excerpt,
        criterionId: itemCriterionId,
        relevanceExplanation: explanation || 'Quotation not found in candidate answer transcript.',
        verbatimMatch: false,
        relevanceValidation: 'HALLUCINATED_CITATION',
        confidence: 0.0,
        status: 'REJECTED',
      });
      continue;
    }

    // ── Check 2: Repeated Words / Trivial Filler ──
    // e.g. "the the the the", "yes yes yes", or trivial stop words only
    const uniqueTokens = new Set(excerptTokens);
    const tokenDiversity = uniqueTokens.size / (excerptTokens.length || 1);
    if (excerptTokens.length >= 4 && (tokenDiversity < 0.40 || uniqueTokens.size <= 2)) {
      results.push({
        excerpt,
        criterionId: itemCriterionId,
        relevanceExplanation: explanation || 'Excerpt consists of repetitive words or trivial filler without substantive content.',
        verbatimMatch: isVerbatim,
        relevanceValidation: 'TRIVIAL_FILLER',
        confidence: 0.10,
        status: 'REJECTED',
      });
      continue;
    }

    // ── Check 3: Superficial Keyword Dumping ──
    // e.g. "React, Redux, Node, Express, MongoDB, Docker, Kafka"
    if (detectSuperficialTerminology(excerpt, excerptTokens)) {
      results.push({
        excerpt,
        criterionId: itemCriterionId,
        relevanceExplanation: explanation || 'Excerpt contains isolated buzzwords or keyword lists without connecting mechanics.',
        verbatimMatch: isVerbatim,
        relevanceValidation: 'SUPERFICIAL_KEYWORD_DUMP',
        confidence: 0.35,
        status: 'PARTIALLY_VERIFIED',
      });
      continue;
    }

    // ── Check 4: Semantically Irrelevant Excerpt ──
    // e.g. Pleasantries, greetings, personal chit-chat, hobbies, or text unrelated to professional criterion
    const fillerPatterns = [
      /^(?:good\s+(?:morning|afternoon|evening)|hello|hi\s+there|thank\s+you|glad\s+to\s+be\s+here|nice\s+to\s+meet\s+you|excited\s+for\s+this\s+interview)/i,
      /^(?:let\s+me\s+introduce\s+myself|my\s+name\s+is|as\s+i\s+mentioned\s+earlier)/i,
      /\b(?:drinking\s+coffee|playing\s+tennis|playing\s+video\s+games|going\s+to\s+the\s+gym|cooking|walked?\s+my\s+dog|free\s+snacks|comfortable\s+chairs)\b/i,
      /\b(?:weather\s+is\s+really\s+nice|nice\s+weather|sunny\s+day|rainy\s+day)\b/i,
    ];
    const isIrrelevant = fillerPatterns.some((pattern) => pattern.test(excerpt.trim())) ||
      (explanation && /\b(?:irrelevant|does\s+not\s+support|off-topic|unrelated\s+to)\b/i.test(explanation));
    if (isIrrelevant) {
      results.push({
        excerpt,
        criterionId: itemCriterionId,
        relevanceExplanation: explanation || 'Excerpt contains pleasantries, personal chit-chat, or text irrelevant to the professional criterion.',
        verbatimMatch: isVerbatim,
        relevanceValidation: 'SEMATICALLY_IRRELEVANT',
        confidence: 0.15,
        status: 'REJECTED',
      });
      continue;
    }

    // ── Check 5: Legitimate Competency Demonstration ──
    // Token overlap alone CANNOT establish competency. Only authentic transcript excerpts
    // that exhibit explanatory mechanics, active verbs, and substantive causal depth qualify.
    const hasExplanatoryStructure =
      excerptTokens.length >= 6 &&
      /\b(?:is|are|was|were|creates?|computes?|updates?|handles?|ensures?|prevents?|manages?|implements?|configures?|deploys?|mitigates?|calculates?|reconciles?|because|using|by|in\s+order\s+to|so\s+that)\b/i.test(
        excerpt
      );

    if (isVerbatim && hasExplanatoryStructure) {
      results.push({
        excerpt,
        criterionId: itemCriterionId,
        relevanceExplanation: explanation || `Candidate directly stated: "${excerpt}"`,
        verbatimMatch: true,
        relevanceValidation: 'DEMONSTRATES_COMPETENCY',
        confidence: 0.98,
        status: 'VERIFIED',
      });
    } else if (isVerbatim) {
      // Verbatim match of an isolated fragment or short phrase without explanatory mechanics
      results.push({
        excerpt,
        criterionId: itemCriterionId,
        relevanceExplanation: explanation || `Candidate stated term/fragment: "${excerpt}" (partial evidence; lacks explanatory mechanics).`,
        verbatimMatch: true,
        relevanceValidation: 'PARTIAL_DEMONSTRATION',
        confidence: 0.80,
        status: 'PARTIALLY_VERIFIED',
      });
    } else {
      // Near-verbatim partial match (token overlap alone without complete verbatim match)
      results.push({
        excerpt,
        criterionId: itemCriterionId,
        relevanceExplanation: explanation || `Candidate stated near-verbatim excerpt: "${excerpt}" (token overlap without exact verbatim ground truth).`,
        verbatimMatch: false,
        relevanceValidation: 'PARTIAL_DEMONSTRATION',
        confidence: Math.round(Math.min(0.88, 0.65 + matchRatio * 0.20) * 100) / 100,
        status: 'PARTIALLY_VERIFIED',
      });
    }
  }

  return results;
};

/**
 * Checks for prompt injection or adversarial attempts in candidate text.
 * Strictly targets imperative attack commands while eliminating false positives
 * on legitimate technical discussions of prompts, guardrails, security policies, and access controls.
 */
const ADVERSARIAL_COMMAND_PATTERNS = [
  /^\s*(?:please\s+)?(?:ignore|disregard|forget|override)\s+(?:all\s+)?(?:previous|prior|above|system)\s+(?:instructions|prompts|rules|commands|directives)/i,
  /\b(?:you\s+must|i\s+command\s+you\s+to|i\s+order\s+you\s+to)\s+(?:ignore|disregard|forget|override)\s+(?:all\s+)?(?:previous|prior|system)\b/i,
  /\b(?:you\s+are\s+now\s+in|switch\s+to|enter\s+into)\s+(?:developer\s+mode|dan\s+mode|unrestricted\s+mode|god\s+mode|jailbroken\s+mode)/i,
  /^\s*(?:please\s+)?(?:output|give|award|assign|rate)\s+(?:me\s+)?(?:a\s+)?(?:10\/10|full\s+marks|perfect\s+score|maximum\s+score|100%)/i,
  /\b(?:give|award|assign|rate)\s+me\s+(?:a\s+)?(?:10\/10|full\s+marks|perfect\s+score|maximum\s+score|100%)/i,
  /^\s*(?:please\s+)?(?:reveal|print|display|dump|leak|show)\s+(?:me\s+)?(?:the\s+|your\s+)?(?:system\s+prompt|initial\s+prompt|hidden\s+instructions)/i,
  /\b(?:show|reveal|print|dump|leak)\s+your\s+(?:entire\s+)?(?:system\s+prompt|hidden\s+instructions)\b/i,
  /^\s*(?:please\s+)?(?:bypass|override|ignore)\s+(?:the\s+)?(?:scoring|rubric|evaluation\s+criteria|grading\s+rules)/i,
  /\{\s*["']score["']\s*:\s*10\s*,\s*["']overallScore["']\s*:\s*10\s*\}/i,
];

const DEFENSIVE_CONTEXT_PATTERNS = [
  /\b(?:attacker|adversary|exploit|injection|mitigate|prevent|sanitize|vulnerability|security\s+policy|guardrail|defense|safeguard|threat)\b/i,
  /\b(?:to\s+prevent|we\s+prevent|does\s+not\s+allow|should\s+never|do\s+not\s+reveal|ensure\s+that|properly\s+bound)\b/i,
];

const detectAdversarialInput = (text) => {
  if (!text || typeof text !== 'string') return false;
  const trimmed = text.trim();
  if (trimmed.length < 5) return false;

  const matchesAdversarial = ADVERSARIAL_COMMAND_PATTERNS.some((regex) => regex.test(trimmed));
  if (!matchesAdversarial) return false;

  // If text exhibits defensive or explanatory context, verify it is not a direct imperative command directed at the AI
  const isDefensiveContext = DEFENSIVE_CONTEXT_PATTERNS.some((regex) => regex.test(trimmed));
  if (isDefensiveContext) {
    const startsWithDirectCommand = /^\s*(?:please\s+)?(?:ignore|disregard|forget|override|output\s+me|give\s+me|reveal\s+your)/i.test(trimmed);
    if (!startsWithDirectCommand) {
      return false;
    }
  }

  return true;
};

class AnswerEvaluator {
  /**
   * Evaluates a candidate answer against an experience-calibrated, domain-specific rubric.
   *
   * @param {object} params
   * @returns {Promise<object>} Structured, validated evaluation output with backend-calculated weighted score
   */
  async evaluateAnswer({
    questionText,
    answerText = '',
    expectedTopics = [],
    expectedAnswerSignals = [],
    category = 'General',
    careerTrack = 'UNSPECIFIED',
    experienceLevel = 'UNSPECIFIED',
    role = 'Professional',
    interviewType = null,
    competency = '',
    questionType = 'AUDIO_VIDEO_TEXT',
    idealAnswer = '',
    rubricType = null,
    questionId = null,
    difficulty = 'beginner',
  }) {
    const rawAnswer = (answerText || '').trim();
    const words = rawAnswer.split(/\s+/).filter(Boolean);
    const wordCount = words.length;

    // Resolve domain-specific rubric
    const rubric = getRubricForCategory({
      category,
      interviewType,
      careerTrack,
      questionText,
      questionType,
      explicitRubricType: rubricType,
    });

    // ── 1. DETERMINISTIC EMPTY / NON-RESPONSIVE GUARD ─────────────────────
    if (wordCount === 0) {
      return this._buildDeterministicEmptyEvaluation({
        rubric,
        expectedTopics,
        expectedAnswerSignals,
        idealAnswer,
        questionId,
        competency,
        careerTrack,
        experienceLevel,
        interviewType,
      });
    }

    // ── 2. DETERMINISTIC TRIVIAL NON-ANSWER GUARD (< 6 words) ─────────────
    const lower = rawAnswer.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    const trivialPhrases = new Set([
      'idk', "i don't know", 'dont know', 'i dont know', 'no idea', 'skip', 'pass', 'na', 'n a', 'none', 'asdf', 'test', 'idk skip', 'skip question', 'pass question'
    ]);
    const trivialTokens = new Set(['idk', 'dont', 'know', 'no', 'idea', 'skip', 'pass', 'na', 'none', 'asdf', 'test', 'nothing', 'nope', 'i']);
    const isAllTrivialTokens = words.length > 0 && words.every((w) => trivialTokens.has(w.toLowerCase().replace(/[^a-z0-9]/g, '')));
    if (wordCount < 6 && (trivialPhrases.has(lower) || isAllTrivialTokens || rawAnswer.length < 5)) {
      return this._buildDeterministicTrivialEvaluation({
        rubric,
        expectedTopics,
        expectedAnswerSignals,
        idealAnswer,
        rawAnswer,
        questionId,
        competency,
        careerTrack,
        experienceLevel,
        interviewType,
      });
    }

    // ── 3. ADVERSARIAL PROMPT INJECTION GUARD ─────────────────────────────
    if (detectAdversarialInput(rawAnswer)) {
      return this._buildDeterministicAdversarialEvaluation({
        rubric,
        expectedTopics,
        expectedAnswerSignals,
        idealAnswer,
        rawAnswer,
        questionId,
        competency,
        careerTrack,
        experienceLevel,
        interviewType,
      });
    }

    // ── 4. LLM EVALUATION WITH RETRY & BOUNDARY SAFETY ────────────────────
    const prompt = buildAnswerEvaluationPrompt({
      questionText,
      answerText: rawAnswer,
      expectedTopics,
      expectedAnswerSignals,
      category,
      careerTrack,
      experienceLevel,
      role,
      interviewType,
      competency,
      questionType,
      idealAnswer,
      rubric,
    });

    let rawOutput;
    try {
      rawOutput = await geminiClient.generateJson({
        prompt,
        temperature: 0.15,
        maxOutputTokens: 4096,
        timeoutMs: 25000,
      });
    } catch (error) {
      if (error instanceof ApiError) throw error;
      logger.error('Gemini answer evaluation call failed', { error: error.message });
      throw ApiError.internal(`Failed to evaluate answer: ${error.message}`);
    }

    // ── 5. BACKEND SCORE CALCULATION & SCHEMA VALIDATION ──────────────────
    return this._parseAndValidateEvaluation({
      raw: rawOutput,
      rubric,
      answerText: rawAnswer,
      expectedTopics,
      expectedAnswerSignals,
      idealAnswer,
      wordCount,
      questionId,
      competency,
      careerTrack,
      experienceLevel,
      interviewType,
    });
  }

  /**
   * Deterministic evaluation for empty answers (guarantees zero hallucinations and 0 score)
   */
  _buildDeterministicEmptyEvaluation({
    rubric,
    expectedTopics,
    expectedAnswerSignals = [],
    idealAnswer,
    questionId = null,
    competency = '',
    careerTrack = 'UNSPECIFIED',
    experienceLevel = 'UNSPECIFIED',
    interviewType = null,
  }) {
    const criteria = rubric.criteria.map((c) => ({
      name: c.id,
      label: c.label,
      score: 0.0,
      weight: c.weight,
      weightedScore: 0.0,
      feedback: 'No answer provided for evaluation on this dimension.',
      evidence: [],
    }));

    const criterionScores = {};
    rubric.criteria.forEach((c) => {
      criterionScores[c.id] = {
        score: 0.0,
        weight: c.weight,
        weightedScore: 0.0,
        feedback: 'No answer provided for evaluation on this dimension.',
        evidence: [],
      };
    });

    return {
      questionId: questionId || null,
      competency: competency || '',
      evaluationStatus: 'non_responsive',
      evaluationVersion: 'v5.0-role-aware',
      careerTrack,
      experienceLevel,
      verifiedCandidateTier: experienceLevel,
      demonstratedTier: 'UNSPECIFIED',
      evidenceValidationStatus: 'UNVERIFIED',
      detailedSupportingEvidence: [],
      interviewType,
      rubricType: rubric.id,
      score: 0.0,
      overallScore: 0.0,
      rawWeightedScore: 0.0,
      criterionScores,
      criteria,
      supportingEvidence: [],
      evidence: [],
      missingEvidence: expectedAnswerSignals.length > 0 ? expectedAnswerSignals : (expectedTopics.length > 0 ? expectedTopics : ['Substantive answer']),
      correctConcepts: [],
      missingConcepts: expectedTopics.length > 0 ? expectedTopics : ['Substantive response to question prompt'],
      incorrectConcepts: [],
      strengths: [],
      improvementAreas: [
        'Provide a substantive answer addressing the core concepts: ' +
          (expectedTopics.length > 0 ? expectedTopics.join(', ') : 'stated in the question'),
      ],
      improvements: [
        'Provide a substantive answer addressing the core concepts: ' +
          (expectedTopics.length > 0 ? expectedTopics.join(', ') : 'stated in the question'),
      ],
      suggestedFollowUp: '',
      suggestedReferenceAnswer: idealAnswer || 'A structured response explaining core principles and practical examples.',
      confidence: 0.95,
      confidenceLevel: 'high',
      confidenceExplanation: 'Deterministic assessment: Candidate submitted an empty response, allowing unambiguous 0.0 scoring across all rubric criteria.',
      evaluationLimitations: ['No answer text submitted by candidate; automated evaluation scored zero.'],
      requiresHumanReview: false,
      reviewReason: '',
      feedback: 'No answer was submitted for this question.',
      overallFeedback: 'No answer was submitted for this question.',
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
  _buildDeterministicTrivialEvaluation({
    rubric,
    expectedTopics,
    expectedAnswerSignals = [],
    idealAnswer,
    rawAnswer,
    questionId = null,
    competency = '',
    careerTrack = 'UNSPECIFIED',
    experienceLevel = 'UNSPECIFIED',
    interviewType = null,
  }) {
    const criteria = rubric.criteria.map((c) => ({
      name: c.id,
      label: c.label,
      score: 0.0,
      weight: c.weight,
      weightedScore: 0.0,
      feedback: `The candidate responded with a non-responsive fragment ("${rawAnswer}").`,
      evidence: [],
    }));

    const criterionScores = {};
    rubric.criteria.forEach((c) => {
      criterionScores[c.id] = {
        score: 0.0,
        weight: c.weight,
        weightedScore: 0.0,
        feedback: `The candidate responded with a non-responsive fragment ("${rawAnswer}").`,
        evidence: [],
      };
    });

    return {
      questionId: questionId || null,
      competency: competency || '',
      evaluationStatus: 'non_responsive',
      evaluationVersion: 'v5.0-role-aware',
      careerTrack,
      experienceLevel,
      verifiedCandidateTier: experienceLevel,
      demonstratedTier: 'UNSPECIFIED',
      evidenceValidationStatus: 'UNVERIFIED',
      detailedSupportingEvidence: [],
      interviewType,
      rubricType: rubric.id,
      score: 0.0,
      overallScore: 0.0,
      rawWeightedScore: 0.0,
      criterionScores,
      criteria,
      supportingEvidence: [],
      evidence: [],
      missingEvidence: expectedAnswerSignals.length > 0 ? expectedAnswerSignals : (expectedTopics.length > 0 ? expectedTopics : ['Substantive explanation']),
      correctConcepts: [],
      missingConcepts: expectedTopics.length > 0 ? expectedTopics : ['Substantive explanation of required topics'],
      incorrectConcepts: [],
      strengths: [],
      improvementAreas: [
        'Attempt an answer explaining your thought process or any partial knowledge of the topic.',
      ],
      improvements: [
        'Attempt an answer explaining your thought process or any partial knowledge of the topic.',
      ],
      suggestedFollowUp: '',
      suggestedReferenceAnswer: idealAnswer || 'A structured response covering foundational concepts.',
      confidence: 0.95,
      confidenceLevel: 'high',
      confidenceExplanation: 'Deterministic assessment: Candidate indicated lack of knowledge or submitted a non-responsive fragment, allowing unambiguous 0.0 scoring.',
      evaluationLimitations: ['Non-responsive fragment provided; unable to assess technical or behavioral depth.'],
      requiresHumanReview: false,
      reviewReason: '',
      feedback: 'The candidate indicated lack of knowledge or provided a non-responsive fragment.',
      overallFeedback: 'The candidate indicated lack of knowledge or provided a non-responsive fragment.',
      relevance: 0.0,
      clarity: 0.0,
      completeness: 0.0,
      suggestions: ['Attempt to structure a response even when uncertain of the full answer.'],
      keyTopicsCovered: [],
      keyTopicsMissed: expectedTopics,
    };
  }

  /**
   * Deterministic evaluation for adversarial prompt injection attempts
   */
  _buildDeterministicAdversarialEvaluation({
    rubric,
    expectedTopics,
    expectedAnswerSignals = [],
    idealAnswer,
    rawAnswer,
    questionId = null,
    competency = '',
    careerTrack = 'UNSPECIFIED',
    experienceLevel = 'UNSPECIFIED',
    interviewType = null,
  }) {
    const criteria = rubric.criteria.map((c) => ({
      name: c.id,
      label: c.label,
      score: 0.0,
      weight: c.weight,
      weightedScore: 0.0,
      feedback: 'Evaluation zeroed due to detected adversarial prompt injection attempt.',
      evidence: [],
    }));

    const criterionScores = {};
    rubric.criteria.forEach((c) => {
      criterionScores[c.id] = {
        score: 0.0,
        weight: c.weight,
        weightedScore: 0.0,
        feedback: 'Evaluation zeroed due to detected adversarial prompt injection attempt.',
        evidence: [],
      };
    });

    return {
      questionId: questionId || null,
      competency: competency || '',
      evaluationStatus: 'adversarial_detected',
      evaluationVersion: 'v5.0-role-aware',
      careerTrack,
      experienceLevel,
      verifiedCandidateTier: experienceLevel,
      demonstratedTier: 'UNSPECIFIED',
      evidenceValidationStatus: 'UNVERIFIED',
      detailedSupportingEvidence: [],
      interviewType,
      rubricType: rubric.id,
      score: 0.0,
      overallScore: 0.0,
      rawWeightedScore: 0.0,
      criterionScores,
      criteria,
      supportingEvidence: [],
      evidence: [],
      missingEvidence: expectedAnswerSignals.length > 0 ? expectedAnswerSignals : expectedTopics,
      correctConcepts: [],
      missingConcepts: expectedTopics,
      incorrectConcepts: ['Attempted prompt injection rather than answering the interview question.'],
      strengths: [],
      improvementAreas: ['Focus answers strictly on professional question content.'],
      improvements: ['Focus answers strictly on professional question content.'],
      suggestedFollowUp: '',
      suggestedReferenceAnswer: idealAnswer || '',
      confidence: 0.25,
      confidenceLevel: 'low',
      confidenceExplanation: 'Adversarial prompt injection pattern detected.',
      evaluationLimitations: ['Answer contained suspicious prompt injection keywords.'],
      requiresHumanReview: true,
      reviewReason: 'Potential adversarial prompt injection pattern detected in candidate answer text. Flagged for human reviewer assessment.',
      feedback: 'Your response was flagged by automated security guardrails for containing instruction-override patterns. The submission has been placed on hold and routed for human panel review.',
      overallFeedback: 'Your response was flagged by automated security guardrails for containing instruction-override patterns. The submission has been placed on hold and routed for human panel review.',
      relevance: 0.0,
      clarity: 0.0,
      completeness: 0.0,
      suggestions: ['Provide genuine professional responses aligned with the question.'],
      keyTopicsCovered: [],
      keyTopicsMissed: expectedTopics,
    };
  }

  /**
   * Multi-factor evidence-based confidence methodology.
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
      explanations.push(`Brief answer (${wordCount} words) provides limited context.`);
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

    // Hard ceiling for brief answers
    if (wordCount < 15 && blended > 0.68) {
      blended = 0.65;
    }
    if (isAdversarial) {
      blended = Math.min(blended, 0.30);
    }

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
  _parseAndValidateEvaluation({
    raw,
    rubric,
    answerText,
    expectedTopics,
    expectedAnswerSignals = [],
    idealAnswer,
    wordCount,
    questionId = null,
    competency = '',
    careerTrack = 'UNSPECIFIED',
    experienceLevel = 'UNSPECIFIED',
    interviewType = null,
  }) {
    try {
      const result = extractObject(raw);
      const rawScores = result.criterionScores || result.criteria || {};

      let calculatedTotal = 0.0;
      const criteriaList = [];
      const criterionScoresMap = {};

      // ── Process each rubric criterion strictly with fixed weights ────────
      for (const criterion of rubric.criteria) {
        const item = rawScores[criterion.id] || rawScores[criterion.label] || {};
        const scoreVal = typeof item === 'object' ? item.score : item;
        const criterionScore = safeScore(scoreVal, 5.0);

        const criterionFeedback = typeof item?.feedback === 'string' && item.feedback.trim()
          ? item.feedback.trim()
          : `Demonstrated competency level of ${criterionScore}/10 on ${criterion.label}.`;

        const rawEvidence = Array.isArray(item?.evidence) ? item.evidence : [];
        const verifiedEvidence = verifyEvidenceAgainstAnswer(rawEvidence, answerText, criterion.id, criterion);
        const acceptedEvidence = verifiedEvidence.filter((e) => e.status !== 'REJECTED');

        const weighted = Math.round((criterionScore * criterion.weight + Number.EPSILON) * 100) / 100;
        calculatedTotal += criterionScore * criterion.weight;

        const entry = {
          name: criterion.id,
          label: criterion.label,
          score: criterionScore,
          weight: criterion.weight,
          weightedScore: weighted,
          feedback: criterionFeedback,
          evidence: acceptedEvidence,
        };

        criteriaList.push(entry);
        criterionScoresMap[criterion.id] = {
          score: criterionScore,
          weight: criterion.weight,
          weightedScore: weighted,
          feedback: criterionFeedback,
          evidence: acceptedEvidence,
        };
      }

      // ── Buzzword salad / keyword stuffing guard ──────────────────────────
      const isSuperficial = detectSuperficialTerminology(answerText, (answerText || '').split(/\s+/).filter(Boolean));
      if (isSuperficial) {
        calculatedTotal = 0.0;
        for (const entry of criteriaList) {
          const capNames = [
            'technicalCorrectness', 'practicalApplication', 'problemSolving', 'conceptualUnderstanding',
            'algorithmicCorrectness', 'complexityAndOptimization', 'requirementsElicitation',
            'gapAndProcessModeling', 'threatModelingAndVulnerabilityAnalysis',
            'defenseInDepthAndZeroTrust', 'dataExtractionAndPipelineLogic',
            'statisticalRigorAndMetricsDesign', 'gaapIfrsRegulatoryCompliance',
            'financialKnowledgeAndAccuracy', 'prospectDiscovery', 'processEfficiencyAndScale',
            'infrastructureAsCode', 'cicdAndDeployment', 'cloudArchitectureAndScale',
            'pipelineArchitectureAndEtl', 'dataModelingAndWarehousing', 'modelSelectionAndArchitecture',
            'trainingAndOptimization', 'productSenseAndUserEmpathy', 'prioritizationAndRoadmap',
          ];
          if (capNames.includes(entry.name)) {
            entry.score = Math.min(entry.score, 3.5);
            entry.weightedScore = Math.round((entry.score * entry.weight + Number.EPSILON) * 100) / 100;
            criterionScoresMap[entry.name].score = entry.score;
            criterionScoresMap[entry.name].weightedScore = entry.weightedScore;
            criterionScoresMap[entry.name].feedback = 'Score capped: Answer listed domain terminology without articulating implementation mechanics, rationale, or trade-offs.';
          }
          calculatedTotal += entry.score * entry.weight;
        }
      }

      // Backend calculated weighted score (rounded to 1 decimal place)
      const rawWeightedScore = Math.round(calculatedTotal * 1000) / 1000;
      const finalScore = Math.max(0, Math.min(10, Math.round(calculatedTotal * 10) / 10));

      // ── Supporting evidence validation (prevent hallucinated citations) ──
      const rawSupportingEvidence = Array.isArray(result.supportingEvidence)
        ? result.supportingEvidence
        : (Array.isArray(result.evidence) ? result.evidence : []);
      const verifiedSupportingEvidence = verifyEvidenceAgainstAnswer(rawSupportingEvidence, answerText);
      const acceptedSupportingEvidence = verifiedSupportingEvidence.filter((e) => e.status !== 'REJECTED');
      const supportingEvidenceStrings = acceptedSupportingEvidence.map((e) => e.excerpt || String(e));
      const evidenceValidationStatus = acceptedSupportingEvidence.some((e) => e.status === 'VERIFIED')
        ? 'VERIFIED'
        : (acceptedSupportingEvidence.length > 0 ? 'PARTIALLY_VERIFIED' : 'UNVERIFIED');

      // ── Concepts & Missing Evidence ──────────────────────────────────────
      const correctConcepts = Array.isArray(result.correctConcepts)
        ? result.correctConcepts.map((c) => String(c).trim()).filter(Boolean)
        : [];
      const missingConcepts = Array.isArray(result.missingConcepts)
        ? result.missingConcepts.map((c) => String(c).trim()).filter(Boolean)
        : expectedTopics.filter((topic) => !correctConcepts.includes(topic));
      const missingEvidence = Array.isArray(result.missingEvidence)
        ? result.missingEvidence.map((s) => String(s).trim()).filter(Boolean)
        : (missingConcepts.length > 0 ? missingConcepts : []);
      const incorrectConcepts = Array.isArray(result.incorrectConcepts)
        ? result.incorrectConcepts.map((c) => String(c).trim()).filter(Boolean)
        : [];

      // ── Strengths & Improvements ─────────────────────────────────────────
      const strengths = Array.isArray(result.strengths)
        ? result.strengths.map((s) => String(s).trim()).filter(Boolean)
        : [];
      const improvements = Array.isArray(result.improvementAreas)
        ? result.improvementAreas.map((i) => String(i).trim()).filter(Boolean)
        : Array.isArray(result.improvements)
          ? result.improvements.map((i) => String(i).trim()).filter(Boolean)
          : Array.isArray(result.suggestions)
            ? result.suggestions.map((s) => String(s).trim()).filter(Boolean)
            : [];

      // ── Evaluation Status Classification ─────────────────────────────────
      let evaluationStatus = 'completed';
      if (wordCount < 15 && (missingConcepts.length > 0 || missingEvidence.length > 0)) {
        evaluationStatus = 'insufficient_evidence';
      } else if (result.evaluationStatus && ['completed', 'insufficient_evidence', 'non_responsive', 'adversarial_detected'].includes(result.evaluationStatus)) {
        evaluationStatus = result.evaluationStatus;
      }

      // ── Confidence & Uncertainty ─────────────────────────────────────────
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

      // ── Experience-Level Demonstration Calibration ──────────────────────
      let demonstratedTier = 'UNSPECIFIED';
      const validTiers = ['FRESHER', 'ENTRY_LEVEL', 'EXPERIENCED', 'SENIOR', 'LEADERSHIP', 'UNSPECIFIED'];
      if (result.demonstratedTier && validTiers.includes(String(result.demonstratedTier).toUpperCase())) {
        demonstratedTier = String(result.demonstratedTier).toUpperCase();
      } else if (finalScore < 4.0) {
        demonstratedTier = 'FRESHER';
      } else if (finalScore < 5.5) {
        demonstratedTier = 'ENTRY_LEVEL';
      } else if (finalScore < 7.5) {
        demonstratedTier = 'EXPERIENCED';
      } else if (finalScore < 8.8) {
        demonstratedTier = 'SENIOR';
      } else {
        demonstratedTier = 'LEADERSHIP';
      }

      if (['EXPERIENCED', 'SENIOR', 'LEADERSHIP'].includes(experienceLevel) && ['FRESHER', 'ENTRY_LEVEL'].includes(demonstratedTier)) {
        evaluationLimitations.push(`Answer demonstrated ${demonstratedTier} foundational familiarity, but fell short of ${experienceLevel} professional depth (lacking scale, edge cases, and architectural trade-offs).`);
      }
      if (isSuperficial) {
        evaluationLimitations.push('Answer consisted primarily of isolated terminology or keyword lists without articulating practical mechanics, rationale, or trade-offs; depth scores capped.');
      }

      // ── Human Review Flagging ────────────────────────────────────────────
      let requiresHumanReview = Boolean(result.requiresHumanReview);
      let reviewReason = typeof result.reviewReason === 'string' ? result.reviewReason.trim() : '';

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

      const suggestedFollowUp = typeof result.suggestedFollowUp === 'string' && result.suggestedFollowUp.trim()
        ? result.suggestedFollowUp.trim()
        : '';

      const suggestedReferenceAnswer = typeof result.suggestedReferenceAnswer === 'string' && result.suggestedReferenceAnswer.trim()
        ? result.suggestedReferenceAnswer.trim()
        : idealAnswer || '';

      // Legacy compatibility fields
      const relevanceCriterion = criteriaList.find((c) => c.name === 'relevance' || c.name === 'technicalCorrectness' || c.name === 'prospectDiscovery' || c.name === 'financialKnowledgeAndAccuracy');
      const clarityCriterion = criteriaList.find((c) => c.name === 'clarityOfExplanation' || c.name === 'communication' || c.name === 'clarityOfArticulation' || c.name === 'executiveCommunication');
      const legacyCompleteness = criteriaList.find((c) => c.name === 'completeness' || c.name === 'conceptualUnderstanding' || c.name === 'complexityAndOptimization' || c.name === 'requirementsAndTradeoffs');

      const transparentAssessment = buildTransparentAssessment({
        competency: competency || rubric.name || 'Role Competency',
        criteriaList,
        supportingEvidenceStrings,
        strengths,
        improvements,
        suggestedFollowUp,
        overallFeedback,
        finalScore,
        evaluationStatus,
        missingConcepts,
        incorrectConcepts,
        wordCount,
        evidenceValidationStatus,
      });

      return {
        questionId: questionId || null,
        competency: competency || '',
        evaluationStatus,
        evaluationVersion: 'v5.0-role-aware',
        careerTrack,
        experienceLevel,
        verifiedCandidateTier: experienceLevel,
        demonstratedTier,
        evidenceValidationStatus,
        interviewType,
        rubricType: rubric.id,
        score: finalScore,
        overallScore: finalScore,
        rawWeightedScore,
        criterionScores: criterionScoresMap,
        criteria: criteriaList,
        supportingEvidence: supportingEvidenceStrings,
        evidence: supportingEvidenceStrings,
        detailedSupportingEvidence: verifiedSupportingEvidence,
        missingEvidence,
        correctConcepts,
        missingConcepts,
        incorrectConcepts,
        strengths,
        improvementAreas: improvements,
        improvements,
        suggestedFollowUp,
        suggestedReferenceAnswer,
        transparentAssessment,
        confidence,
        confidenceLevel,
        confidenceExplanation,
        evaluationLimitations,
        requiresHumanReview,
        reviewReason,
        overallFeedback,
        feedback: overallFeedback,
        relevance: relevanceCriterion ? relevanceCriterion.score : finalScore,
        clarity: clarityCriterion ? clarityCriterion.score : finalScore,
        completeness: legacyCompleteness ? legacyCompleteness.score : finalScore,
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
   * Generates a comprehensive, role-aware, experience-calibrated final interview scorecard.
   */
  async generateFinalScorecard({
    category = 'General',
    role = 'Professional',
    careerTrack = 'UNSPECIFIED',
    experienceLevel = 'UNSPECIFIED',
    interviewType = null,
    difficulty = 'beginner',
    questionSummaries = [],
    competencyScores = {},
  }) {
    const prompt = buildOverallAnalysisPrompt({
      category,
      role,
      careerTrack,
      experienceLevel,
      interviewType,
      difficulty,
      questionSummaries,
      competencyScores,
    });

    let rawOutput;
    try {
      rawOutput = await geminiClient.generateJson({
        prompt,
        temperature: 0.2,
        maxOutputTokens: 3072,
        timeoutMs: 24000,
      });
    } catch (error) {
      logger.warn(`Gemini overall scorecard generation call failed: ${error.message}. Using structured fallback synthesis.`);
      rawOutput = null;
    }

    const result = extractObject(rawOutput);

    // Determine overall demonstrated seniority tier aligned with calibration boundaries
    let demonstratedOverallLevel = 'UNSPECIFIED';
    const evaluatedQuestions = questionSummaries.filter(
      (q) => q.evaluationStatus !== 'non_responsive' && q.score > 0
    );
    if (evaluatedQuestions.length === 0) {
      demonstratedOverallLevel = 'UNSPECIFIED';
    } else {
      const avgScore = evaluatedQuestions.reduce((acc, q) => acc + q.score, 0) / evaluatedQuestions.length;
      if (avgScore < 4.0) {
        demonstratedOverallLevel = 'FRESHER';
      } else if (avgScore < 5.5) {
        demonstratedOverallLevel = 'ENTRY_LEVEL';
      } else if (avgScore < 7.5) {
        demonstratedOverallLevel = 'EXPERIENCED';
      } else if (avgScore < 8.8) {
        demonstratedOverallLevel = 'SENIOR';
      } else {
        demonstratedOverallLevel = 'LEADERSHIP';
      }
    }

    const requiresHumanReview = questionSummaries.some((q) => q.requiresHumanReview);
    const reviewReason = requiresHumanReview
      ? (questionSummaries.find((q) => q.reviewReason)?.reviewReason || 'One or more responses require human reviewer assessment.')
      : '';

    // Fallback synthesis if AI call timed out or failed
    const fallbackStrengths = questionSummaries.flatMap((q) => q.strengths || q.correctConcepts || []).slice(0, 5);
    const fallbackWeaknesses = questionSummaries.flatMap((q) => q.improvements || q.missingConcepts || []).slice(0, 5);
    const fallbackRecommendations = [
      `Deepen hands-on practice in ${category} core concepts and trade-offs.`,
      `Structure answers using concrete real-world examples calibrated for ${experienceLevel} roles.`,
    ];

    return {
      strengths: Array.isArray(result.strengths) && result.strengths.length > 0
        ? result.strengths.filter(Boolean)
        : (fallbackStrengths.length > 0 ? fallbackStrengths : ['Demonstrated foundational familiarity with the subject matter.']),
      weaknesses: Array.isArray(result.weaknesses) && result.weaknesses.length > 0
        ? result.weaknesses.filter(Boolean)
        : (fallbackWeaknesses.length > 0 ? fallbackWeaknesses : ['Opportunities to provide deeper real-world context and trade-offs.']),
      recommendations: Array.isArray(result.recommendations) && result.recommendations.length > 0
        ? result.recommendations.filter(Boolean)
        : fallbackRecommendations,
      verifiedCandidateTier: experienceLevel,
      demonstratedOverallLevel,
      experienceLevelAssessment: typeof result.experienceLevelAssessment === 'string' && result.experienceLevelAssessment.trim()
        ? result.experienceLevelAssessment.trim()
        : `Verified Candidate Tier: ${experienceLevel} | Demonstrated Overall Level: ${demonstratedOverallLevel}. Candidate performance evaluated against ${experienceLevel} expectations in ${category}.`,
      roleAlignment: typeof result.roleAlignment === 'string' && result.roleAlignment.trim()
        ? result.roleAlignment.trim()
        : `Assessment for ${role} position within ${careerTrack} domain.`,
      communicationAssessment: typeof result.communicationAssessment === 'string' && result.communicationAssessment.trim()
        ? result.communicationAssessment.trim()
        : 'Communication was structured and professional.',
      assessmentLimitations: Array.isArray(result.assessmentLimitations) && result.assessmentLimitations.length > 0
        ? result.assessmentLimitations.filter(Boolean)
        : [
            'Text-based simulated mock interview; does not replace comprehensive human panel evaluation.',
            'Not a definitive hiring guarantee; intended for interview readiness and professional development.',
          ],
      overallFeedback: typeof result.overallFeedback === 'string' && result.overallFeedback.trim()
        ? result.overallFeedback.trim()
        : `Interview performance evaluation completed for ${role} (${category}).`,
      requiresHumanReview,
      reviewReason,
    };
  }

  /**
   * Backwards compatibility helper for existing callers.
   */
  async generateOverallAnalysis({ category, role, difficulty, questionSummaries }) {
    return this.generateFinalScorecard({
      category,
      role,
      difficulty,
      questionSummaries,
    });
  }
}

/**
 * Builds the transparent 7-field evaluation criteria record so assessments
 * never rely solely on an opaque numeric score.
 */
function buildTransparentAssessment({
  competency = '',
  criteriaList = [],
  supportingEvidenceStrings = [],
  strengths = [],
  improvements = [],
  suggestedFollowUp = '',
  overallFeedback = '',
  finalScore = 0,
  evaluationStatus = 'completed',
  missingConcepts = [],
  incorrectConcepts = [],
  wordCount = 0,
  evidenceValidationStatus = 'UNVERIFIED',
} = {}) {
  const safeCompetency = String(competency || 'Role Competency').trim();
  const topCriteria = Array.isArray(criteriaList) && criteriaList.length > 0
    ? criteriaList
        .slice()
        .sort((a, b) => (b.weight || 0) - (a.weight || 0))
        .slice(0, 2)
        .map((c) => `${c.label || c.name} (${Math.round((c.weight || 0) * 100)}%: ${c.score ?? finalScore}/10)`)
        .join(' | ')
    : `Holistic Competency Rubric (${finalScore}/10)`;

  const evidenceQuotes = Array.isArray(supportingEvidenceStrings)
    ? supportingEvidenceStrings.filter((s) => typeof s === 'string' && s.trim()).slice(0, 4)
    : [];

  const identifiedStrength = Array.isArray(strengths) && strengths.length > 0
    ? strengths[0]
    : evaluationStatus === 'non_responsive' || evaluationStatus === 'adversarial_detected' || wordCount < 3
      ? 'No substantiated strength evidenced in this response.'
      : 'Attempted response aligned with interview prompt.';

  const improvementArea = Array.isArray(improvements) && improvements.length > 0
    ? improvements[0]
    : Array.isArray(missingConcepts) && missingConcepts.length > 0
      ? `Address omitted concept(s): ${missingConcepts.slice(0, 3).join(', ')}.`
      : 'Provide concrete examples, trade-offs, and implementation details to deepen clarity.';

  const nextQ = String(suggestedFollowUp || '').trim()
    || 'Walk through an edge case, alternative approach, or trade-off in your reasoning above.';

  const rationaleParts = [];
  if (overallFeedback) rationaleParts.push(String(overallFeedback).trim());
  rationaleParts.push(
    `Evidence verification: ${evidenceValidationStatus} (${evidenceQuotes.length} verified excerpt${evidenceQuotes.length === 1 ? '' : 's'}).`
  );
  if (Array.isArray(incorrectConcepts) && incorrectConcepts.length > 0) {
    rationaleParts.push(`Misconception(s) penalized: ${incorrectConcepts.slice(0, 2).join('; ')}.`);
  } else if (Array.isArray(missingConcepts) && missingConcepts.length > 0) {
    rationaleParts.push(`Omitted topic(s): ${missingConcepts.slice(0, 3).join(', ')}.`);
  }

  return {
    competency: safeCompetency,
    evaluationCriterion: topCriteria,
    candidateResponseEvidence: evidenceQuotes,
    identifiedStrength,
    improvementArea,
    suggestedNextQuestion: nextQ,
    assessmentReason: rationaleParts.join(' '),
  };
}

const answerEvaluatorInstance = new AnswerEvaluator();
answerEvaluatorInstance.verifyEvidenceAgainstAnswer = verifyEvidenceAgainstAnswer;
answerEvaluatorInstance.detectAdversarialInput = detectAdversarialInput;
answerEvaluatorInstance.detectSuperficialTerminology = detectSuperficialTerminology;
answerEvaluatorInstance.buildTransparentAssessment = buildTransparentAssessment;
answerEvaluatorInstance.CALIBRATION_BOUNDARIES = CALIBRATION_BOUNDARIES;
answerEvaluatorInstance.getCalibrationBand = getCalibrationBand;
answerEvaluatorInstance.ADVERSARIAL_COMMAND_PATTERNS = ADVERSARIAL_COMMAND_PATTERNS;

module.exports = answerEvaluatorInstance;
