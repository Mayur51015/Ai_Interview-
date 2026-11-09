const geminiClient = require('./geminiClient');
const questionParser = require('./questionParser');
const { buildInterviewQuestionPrompt } = require('./prompts/interview/questionPrompt');
const ApiError = require('../../utils/apiError');
const logger = require('../../utils/logger');

class QuestionGenerator {
  /**
   * Generates interview questions using Gemini with resilient parsing & normalization.
   *
   * @param {object} params - { category, role, difficulty, count }
   * @returns {Promise<Array<object>>} - List of validated, schema-compliant question objects
   */
  async generateInterviewQuestions({ category = 'General', role = 'Software Engineer', difficulty = 'beginner', count = 5 }) {
    const prompt = buildInterviewQuestionPrompt({ category, role, difficulty, count });

    let rawOutput;
    try {
      rawOutput = await geminiClient.generateJson({
        prompt,
        temperature: 0.2,
        maxOutputTokens: 4096,
      });
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      logger.error('Gemini question generation call failed', { error: error.message });
      throw ApiError.internal(`Failed to generate interview questions: ${error.message}`);
    }

    return questionParser.parseAndValidateQuestions(rawOutput, { category, role, difficulty, count });
  }
}

module.exports = new QuestionGenerator();
