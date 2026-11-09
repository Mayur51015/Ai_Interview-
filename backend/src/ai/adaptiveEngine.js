const geminiClient = require('./geminiClient');
const questionParser = require('./questionParser');
const { buildFollowUpQuestionPrompt } = require('./prompts/interview/followUpPrompt');
const { DIFFICULTY_LEVELS } = require('../../utils/constants');
const logger = require('../../utils/logger');

class AdaptiveEngine {
  /**
   * Determines whether a follow-up question should be generated based on candidate evaluation and session context.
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

    // 3. Follow-up quota check (max per interview session)
    const maxFollowUps = interview.maxFollowUpsTotal ?? 3;
    const currentFollowUps = interview.followUpsGeneratedCount ?? 0;
    if (currentFollowUps >= maxFollowUps) {
      return { shouldFollowUp: false, reason: `Session follow-up quota reached (${currentFollowUps}/${maxFollowUps})` };
    }

    // 4. Session maximum question cap
    if (interview.questions.length >= 15) {
      return { shouldFollowUp: false, reason: 'Total question limit reached for this session' };
    }

    // 5. Empty or Non-responsive answer guard: Do not probe candidates who clearly passed or have zero knowledge
    const text = (candidateAnswer || '').trim();
    const wordCount = text.split(/\s+/).filter(Boolean).length;
    if (wordCount === 0 || evaluation.score === 0.0) {
      return { shouldFollowUp: false, reason: 'Candidate provided empty or non-responsive answer; advancing topic' };
    }

    // 6. Strategy & Difficulty Calibration
    const baseDifficulty = (currentQuestion.difficulty || interview.difficulty || 'beginner').toLowerCase();
    const score = evaluation.score;

    // Case A: Strong Mastery (Score >= 8.0) -> Deep Dive & Step Up Difficulty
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
        targetDifficulty,
        reason: 'Strong performance on base question; probing advanced edge cases and trade-offs.',
      };
    }

    // Case B: Struggled / Misunderstood (Score < 4.0) -> Simplify & Step Down Difficulty
    if (score < 4.0 && wordCount >= 5) {
      let targetDifficulty = baseDifficulty;
      if (baseDifficulty === DIFFICULTY_LEVELS.ADVANCED) {
        targetDifficulty = DIFFICULTY_LEVELS.INTERMEDIATE;
      } else if (baseDifficulty === DIFFICULTY_LEVELS.INTERMEDIATE) {
        targetDifficulty = DIFFICULTY_LEVELS.BEGINNER;
      }

      return {
        shouldFollowUp: true,
        strategy: 'simplify_foundation',
        targetDifficulty,
        reason: 'Candidate struggled with question; pivoting to foundational concepts.',
      };
    }

    // Case C: Missing Core Concepts (Score 4.0 - 7.5 with identified gaps)
    if (Array.isArray(evaluation.missingConcepts) && evaluation.missingConcepts.length > 0) {
      return {
        shouldFollowUp: true,
        strategy: 'probe_missing',
        targetDifficulty: baseDifficulty,
        reason: `Probing missing concepts: ${evaluation.missingConcepts.slice(0, 3).join(', ')}.`,
      };
    }

    // Case D: Brief / Ambiguous Answer (< 15 words)
    if (wordCount < 15) {
      return {
        shouldFollowUp: true,
        strategy: 'clarify_ambiguity',
        targetDifficulty: baseDifficulty,
        reason: 'Brief response provided; requesting specific implementation clarification.',
      };
    }

    // Default: Follow-up to probe practical application
    return {
      shouldFollowUp: true,
      strategy: 'deep_dive',
      targetDifficulty: baseDifficulty,
      reason: 'Probing practical engineering implementation.',
    };
  }

  /**
   * Generates a context-aware adaptive follow-up question via Gemini.
   * Includes graceful error fallback (returns null if AI fails, allowing interview to continue smoothly).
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
    targetDifficulty = 'intermediate',
    reason = '',
  }) {
    try {
      const previouslyAsked = (interview.questions || []).map((q) => q.questionText);

      const prompt = buildFollowUpQuestionPrompt({
        category: interview.category,
        role: interview.role,
        currentQuestion,
        candidateAnswer,
        evaluation,
        followUpStrategy: strategy,
        targetDifficulty,
        previouslyAskedQuestions: previouslyAsked,
      });

      const rawOutput = await geminiClient.generateJson({
        prompt,
        temperature: 0.2,
        maxOutputTokens: 2048,
      });

      const parsedQuestions = questionParser.parseAndValidateQuestions(rawOutput, {
        category: interview.category,
        role: interview.role,
        difficulty: targetDifficulty,
        count: 1,
      });

      if (!Array.isArray(parsedQuestions) || parsedQuestions.length === 0) {
        logger.warn('Follow-up generation returned no valid questions; skipping follow-up');
        return null;
      }

      const q = parsedQuestions[0];
      return {
        questionNumber: currentQuestion.questionNumber + 1, // Will be re-indexed upon insertion
        questionText: q.questionText,
        expectedTopics: q.expectedTopics || [],
        idealAnswer: q.idealAnswer || '',
        difficulty: (q.difficulty || targetDifficulty).toLowerCase(),
        isFollowUp: true,
        parentQuestionNumber: currentQuestion.questionNumber,
        parentQuestionId: currentQuestion._id,
        followUpReason: reason || q.followUpReason || 'Contextual adaptive assessment',
        followUpType: strategy,
      };
    } catch (error) {
      // Graceful degradation: Never fail candidate submission because follow-up generation failed
      logger.warn('Adaptive follow-up generation failed; proceeding with pre-planned interview sequence', {
        error: error.message,
      });
      return null;
    }
  }
}

module.exports = new AdaptiveEngine();
