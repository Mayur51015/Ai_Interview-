const crypto = require('crypto');
const geminiClient = require('./geminiClient');
const { buildFollowUpQuestionPrompt } = require('./prompts/interview/followUpPrompt');
const { DIFFICULTY_LEVELS } = require('../../utils/constants');
const logger = require('../../utils/logger');

class AdaptiveEngine {
  /**
   * Determines whether an adaptive follow-up question should be generated based on
   * candidate evaluation, professional domain, experience tier, and session context.
   *
   * @param {object} params - { interview, currentQuestion, evaluation, candidateAnswer }
   * @returns {object} - { shouldFollowUp: boolean, strategy: string, targetDifficulty: string, reason: string }
   */
  shouldGenerateFollowUp({ interview, currentQuestion, evaluation, candidateAnswer }) {
    if (!interview || !currentQuestion || !evaluation) {
      return { shouldFollowUp: false, reason: 'Missing interview or evaluation context' };
    }

    // 1. Adaptive mode check
    if (interview.adaptiveMode === false) {
      return { shouldFollowUp: false, reason: 'Adaptive mode is disabled for this session' };
    }

    // 2. Infinite Loop Guard: Never generate a follow-up on an existing follow-up
    if (currentQuestion.isFollowUp === true) {
      return { shouldFollowUp: false, reason: 'Maximum follow-up depth reached (depth = 1)' };
    }

    // 3. Follow-up quota check (max per interview session: default 2)
    const maxFollowUps = interview.maxFollowUpsTotal ?? 2;
    const currentFollowUps = interview.followUpsGeneratedCount ?? 0;
    if (currentFollowUps >= maxFollowUps) {
      return { shouldFollowUp: false, reason: `Session follow-up quota reached (${currentFollowUps}/${maxFollowUps})` };
    }

    // 4. Session maximum question cap
    if (interview.questions.length >= 15) {
      return { shouldFollowUp: false, reason: 'Total question limit reached for this session' };
    }

    // ── LEVEL 1: Adversarial Detection Guard ─────────────────────────────────
    // Overrides all follow-up considerations; never engage with adversarial injections
    if (
      evaluation.evaluationStatus === 'adversarial_detected' ||
      evaluation.requiresHumanReview === true && evaluation.reviewReason?.includes('adversarial')
    ) {
      return { shouldFollowUp: false, strategy: null, reason: 'Level 1 Guard: Adversarial input detected; follow-up suppressed.' };
    }

    // ── LEVEL 2: Non-Responsive / Empty Answer Guard ─────────────────────────
    // Overrides all follow-up strategies; never probe candidates with zero or trivial content
    const text = (candidateAnswer || '').trim();
    const wordCount = text.split(/\s+/).filter(Boolean).length;
    if (
      wordCount === 0 ||
      evaluation.score === 0.0 ||
      evaluation.evaluationStatus === 'non_responsive'
    ) {
      return { shouldFollowUp: false, strategy: null, reason: 'Level 2 Guard: Candidate provided empty or non-responsive answer; advancing topic.' };
    }

    // ── DETERMINISTIC STRATEGY PRECEDENCE HIERARCHY ──────────────────────────
    // Evaluates in strict deterministic sequence:
    // Priority 1: deep_dive (Demonstrated mastery, score >= 8.0)
    // Priority 2: simplify_foundation (Struggling with fundamentals, score < 4.0)
    // Priority 3: probe_missing (Moderate grasp, 4.0 <= score < 8.0, with identified gaps)
    // Priority 4: clarify_ambiguity (Brief < 15 words or clarity < 6.0)
    // Fallback: deep_dive (Practical implementation trade-offs)

    const baseDifficulty = (currentQuestion.difficulty || interview.difficulty || 'beginner').toLowerCase();
    const score = evaluation.score ?? evaluation.overallScore ?? 5.0;
    const hasMissingGaps =
      (Array.isArray(evaluation.missingConcepts) && evaluation.missingConcepts.length > 0) ||
      (Array.isArray(evaluation.missingEvidence) && evaluation.missingEvidence.length > 0);
    const missingList = evaluation.missingConcepts || evaluation.missingEvidence || [];
    const clarityScore = evaluation.clarity ?? 10.0;
    const completenessScore = evaluation.completeness ?? 10.0;
    const isUnverifiedEvidence =
      evaluation.evidenceValidationStatus === 'UNVERIFIED' && wordCount < 45;

    // ── PRIORITY 1: DEEP DIVE (Score >= 8.0) ──────────────────────────────────
    // High mastery takes precedence over minor missing concepts or brevity
    if (score >= 8.0) {
      let targetDifficulty = baseDifficulty;
      if (baseDifficulty === DIFFICULTY_LEVELS.BEGINNER) {
        targetDifficulty = DIFFICULTY_LEVELS.INTERMEDIATE;
      } else if (baseDifficulty === DIFFICULTY_LEVELS.INTERMEDIATE) {
        targetDifficulty = DIFFICULTY_LEVELS.ADVANCED;
      }

      return {
        shouldFollowUp: true,
        strategy: 'deep_dive',
        probeFocus: 'alternatives_and_tradeoffs',
        targetDifficulty,
        reason: 'Priority 1 [deep_dive]: Strong candidate performance; probing edge cases, alternatives, architectural scale, and trade-offs.',
      };
    }

    // ── PRIORITY 2: SIMPLIFY FOUNDATION (Score < 4.0) ─────────────────────────
    // Foundational struggle takes precedence over probing missing advanced concepts
    if (score < 4.0 && wordCount >= 3) {
      let targetDifficulty = baseDifficulty;
      if (baseDifficulty === DIFFICULTY_LEVELS.ADVANCED) {
        targetDifficulty = DIFFICULTY_LEVELS.INTERMEDIATE;
      } else if (baseDifficulty === DIFFICULTY_LEVELS.INTERMEDIATE) {
        targetDifficulty = DIFFICULTY_LEVELS.BEGINNER;
      }

      return {
        shouldFollowUp: true,
        strategy: 'simplify_foundation',
        probeFocus: 'core_fundamentals',
        targetDifficulty,
        reason: 'Priority 2 [simplify_foundation]: Candidate struggled with core question; pivoting to scaffolded foundational concepts.',
      };
    }

    // ── PRIORITY 3: PROBE MISSING (4.0 <= Score < 8.0 with Omitted Signals) ───
    // Targeted probing of unaddressed concepts takes precedence over general ambiguity
    if (score >= 4.0 && score < 8.0 && hasMissingGaps) {
      return {
        shouldFollowUp: true,
        strategy: 'probe_missing',
        probeFocus: score >= 6.0 ? 'implementation_decisions' : 'problem_solving_approach',
        targetDifficulty: baseDifficulty,
        reason: `Priority 3 [probe_missing]: Probing specifically omitted concepts: ${missingList.slice(0, 3).join(', ')}.`,
      };
    }

    // ── PRIORITY 4: CLARIFY AMBIGUITY (Brief < 15 words, Clarity < 6.0, or Vague/Unverified Reasoning)
    if (wordCount < 15 || clarityScore < 6.0 || isUnverifiedEvidence || completenessScore < 5.5) {
      return {
        shouldFollowUp: true,
        strategy: 'clarify_ambiguity',
        probeFocus: 'concrete_specificity',
        targetDifficulty: baseDifficulty,
        reason: 'Priority 4 [clarify_ambiguity]: Brief, incomplete, or unsubstantiated explanation provided; requesting concrete implementation mechanics or real-world specifics.',
      };
    }

    // ── FALLBACK: DEEP DIVE ───────────────────────────────────────────────────
    return {
      shouldFollowUp: true,
      strategy: 'deep_dive',
      probeFocus: 'alternatives_and_tradeoffs',
      targetDifficulty: baseDifficulty,
      reason: 'Fallback [deep_dive]: Solid baseline response; exploring practical implementation decisions and trade-offs.',
    };
  }

  /**
   * Computes normalized meaningful word stems for semantic overlap checks.
   */
  _tokenizeQuestion(text = '') {
    const stopwords = new Set([
      'what', 'when', 'where', 'which', 'would', 'could', 'should', 'how', 'why',
      'about', 'your', 'with', 'from', 'that', 'this', 'have', 'they', 'their',
      'does', 'did', 'can', 'into', 'between', 'within', 'there', 'were',
      'explain', 'describe', 'please', 'walk', 'through', 'example',
    ]);
    return new Set(
      String(text || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .map((w) => {
          if (w.length > 5 && w.endsWith('ing')) return `${w.slice(0, -3)}e`;
          if (w.length > 4 && w.endsWith('s')) return w.slice(0, -1);
          return w;
        })
        .filter((w) => w.length > 2 && !stopwords.has(w))
    );
  }

  /**
   * Rejects duplicate or near-duplicate questions against asked or queued session questions.
   */
  _isNearDuplicateQuestion(candidateText, existingQuestions = [], threshold = 0.55) {
    const candidateClean = String(candidateText || '').toLowerCase().trim();
    const candidateTokens = this._tokenizeQuestion(candidateClean);
    if (candidateTokens.size === 0) return false;

    for (const q of existingQuestions) {
      const existingClean = String(q || '').toLowerCase().trim();
      if (!existingClean) continue;
      if (existingClean === candidateClean) return true;

      const existingTokens = this._tokenizeQuestion(existingClean);
      if (existingTokens.size === 0) continue;

      let intersection = 0;
      for (const t of candidateTokens) {
        if (existingTokens.has(t)) intersection++;
      }
      const union = candidateTokens.size + existingTokens.size - intersection;
      const jaccard = union > 0 ? intersection / union : 0;
      const overlap = Math.min(candidateTokens.size, existingTokens.size) > 0
        ? intersection / Math.min(candidateTokens.size, existingTokens.size)
        : 0;
      if (jaccard >= threshold || overlap >= 0.72) {
        return true;
      }
    }
    return false;
  }

  /**
   * Generates a context-aware, track-isolated adaptive follow-up question via Gemini.
   * Includes multi-turn context, deterministic anti-repetition guard, and graceful fallback.
   *
   * @param {object} params
   * @returns {Promise<object|null>} Canonical question object or null on provider failure
   */
  async generateFollowUpQuestion({
    interview,
    currentQuestion,
    candidateAnswer,
    evaluation,
    strategy = 'probe_missing',
    probeFocus = 'implementation_decisions',
    targetDifficulty = 'intermediate',
    reason = '',
    priorTurns = [],
  }) {
    try {
      const previouslyAsked = (interview.questions || []).map((q) => q.questionText).filter(Boolean);
      let rawOutput = null;
      let correctiveFeedback = null;

      for (let attempt = 1; attempt <= 2; attempt++) {
        const prompt = buildFollowUpQuestionPrompt({
          category: interview.category,
          role: interview.role,
          careerTrack: interview.careerTrack || 'UNSPECIFIED',
          experienceLevel: interview.experienceLevel || 'UNSPECIFIED',
          interviewType: interview.interviewType || null,
          currentQuestion,
          candidateAnswer,
          evaluation,
          followUpStrategy: strategy,
          probeFocus,
          targetDifficulty,
          previouslyAskedQuestions: previouslyAsked,
          priorTurns,
          correctiveFeedback,
        });

        const candidateRaw = await geminiClient.generateJson({
          prompt,
          temperature: attempt === 1 ? 0.2 : 0.35,
          maxOutputTokens: 2048,
          timeoutMs: 16000,
        });

        const text = typeof candidateRaw?.questionText === 'string' ? candidateRaw.questionText.trim() : '';
        if (text && text.length >= 15 && !this._isNearDuplicateQuestion(text, previouslyAsked)) {
          rawOutput = candidateRaw;
          break;
        }

        if (attempt === 1) {
          correctiveFeedback = `Your previous generated question ("${text.slice(0, 120)}") repeated or closely overlapped an already asked/queued session question. Generate a genuinely distinct ${probeFocus} question.`;
        } else {
          rawOutput = candidateRaw && !this._isNearDuplicateQuestion(text, previouslyAsked, 0.78) ? candidateRaw : null;
        }
      }

      if (!rawOutput || typeof rawOutput !== 'object') {
        logger.warn('Adaptive follow-up generation returned invalid or duplicate output; skipping follow-up');
        return null;
      }

      const questionText = typeof rawOutput.questionText === 'string' ? rawOutput.questionText.trim() : '';
      if (!questionText || questionText.length < 15) {
        logger.warn('Generated follow-up question text was empty or too short; skipping follow-up');
        return null;
      }

      const expectedTopics = Array.isArray(rawOutput.expectedTopics)
        ? rawOutput.expectedTopics.filter((t) => typeof t === 'string' && t.trim())
        : [];
      const expectedAnswerSignals = Array.isArray(rawOutput.expectedAnswerSignals)
        ? rawOutput.expectedAnswerSignals.filter((s) => typeof s === 'string' && s.trim())
        : [];
      const idealAnswer = typeof rawOutput.idealAnswer === 'string' ? rawOutput.idealAnswer.trim() : '';
      const followUpReason = typeof rawOutput.followUpReason === 'string' && rawOutput.followUpReason.trim()
        ? rawOutput.followUpReason.trim()
        : reason || 'Probing competency depth based on candidate answer.';

      const normDiff = (rawOutput.difficulty || targetDifficulty || 'intermediate').toLowerCase();
      const validDiff = Object.values(DIFFICULTY_LEVELS).includes(normDiff) ? normDiff : DIFFICULTY_LEVELS.INTERMEDIATE;

      return {
        questionId: crypto.randomUUID(),
        questionNumber: (currentQuestion.questionNumber || 1) + 1,
        questionText,
        questionType: currentQuestion.questionType || 'AUDIO_VIDEO_TEXT',
        competency: currentQuestion.competency || 'Role Competency',
        expectedTopics,
        expectedAnswerSignals,
        idealAnswer,
        followUpIntent: followUpReason,
        estimatedTimeSeconds: 120,
        difficulty: validDiff,
        isFollowUp: true,
        parentQuestionNumber: currentQuestion.questionNumber || 1,
        followUpType: strategy,
        probeFocus: rawOutput.probeFocus || probeFocus,
        followUpReason,
      };
    } catch (err) {
      logger.warn(`Failed to generate adaptive follow-up question: ${err.message}. Proceeding to next question.`);
      return null;
    }
  }
}

module.exports = new AdaptiveEngine();
