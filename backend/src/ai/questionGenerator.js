const interviewQuestionGenerationService = require('../../services/interviewQuestionGeneration.service');

class QuestionGenerator {
  /**
   * Generates interview questions using Gemini via the unified Phase 4 role-aware engine.
   *
   * @param {object} params - { category, role, difficulty, count, totalQuestions, validatedConfig, candidateProfile }
   * @returns {Promise<Array<object>>} - List of validated, schema-compliant question objects
   */
  async generateInterviewQuestions({
    category = 'General',
    role = 'Software Engineer',
    difficulty = 'beginner',
    count = 5,
    totalQuestions = null,
    validatedConfig = null,
    candidateProfile = null,
  }) {
    const result = await interviewQuestionGenerationService.generateQuestionsForInterview({
      validatedConfig,
      candidateProfile,
      requestParams: {
        category,
        role,
        difficulty,
        totalQuestions: totalQuestions || count || 5,
        count: totalQuestions || count || 5,
      },
    });
    return result.questions;
  }
}

module.exports = new QuestionGenerator();
