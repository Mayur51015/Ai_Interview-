const geminiClient = require('./geminiClient');
const { buildInterviewQuestionPrompt } = require('./prompts/interview/questionPrompt');
const ApiError = require('../../utils/apiError');

const parseQuestions = (text) => {
  try {
    const jsonStart = text.indexOf('[');
    const jsonEnd = text.lastIndexOf(']') + 1;
    const payload = jsonStart !== -1 && jsonEnd !== -1 ? text.substring(jsonStart, jsonEnd) : text;
    const questions = JSON.parse(payload);

    if (!Array.isArray(questions)) {
      throw new Error('Parsed questions are not an array');
    }

    return questions.map((item, index) => ({
      questionText: item.questionText || item.prompt || 'No question generated',
      expectedTopics: item.expectedTopics || [],
      idealAnswer: item.idealAnswer || '',
      difficulty: item.difficulty || 'beginner',
      category: item.category || 'General',
      questionNumber: index + 1,
    }));
  } catch (error) {
    throw ApiError.internal('Failed to parse AI-generated interview questions');
  }
};

class QuestionGenerator {
  async generateInterviewQuestions({ category, role, difficulty = 'beginner', count = 5 }) {
    const prompt = buildInterviewQuestionPrompt({ category, role, difficulty, count });
    const responseText = await geminiClient.generateProText({ prompt, temperature: 0.2, maxOutputTokens: 900 });
    return parseQuestions(responseText);
  }
}

module.exports = new QuestionGenerator();
