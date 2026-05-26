const geminiClient = require('./geminiClient');
const { buildAnswerEvaluationPrompt } = require('./prompts/interview/answerPrompt');
const { buildOverallAnalysisPrompt } = require('./prompts/interview/analysisPrompt');
const ApiError = require('../../utils/apiError');

const safeNumber = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, Math.min(10, parsed)) : 0;
};

const parseEvaluation = (text) => {
  try {
    const jsonStart = text.indexOf('{');
    const jsonEnd = text.lastIndexOf('}') + 1;
    const payload = jsonStart !== -1 && jsonEnd !== -1 ? text.substring(jsonStart, jsonEnd) : text;
    const result = JSON.parse(payload);

    return {
      score: safeNumber(result.score),
      relevance: safeNumber(result.relevance),
      clarity: safeNumber(result.clarity),
      completeness: safeNumber(result.completeness),
      feedback: result.feedback || '',
      suggestions: Array.isArray(result.suggestions) ? result.suggestions : [],
      keyTopicsCovered: Array.isArray(result.keyTopicsCovered) ? result.keyTopicsCovered : [],
      keyTopicsMissed: Array.isArray(result.keyTopicsMissed) ? result.keyTopicsMissed : [],
    };
  } catch (error) {
    throw ApiError.internal('Failed to parse AI answer evaluation');
  }
};

class AnswerEvaluator {
  async evaluateAnswer({ questionText, answerText, expectedTopics = [], category, idealAnswer = '' }) {
    const prompt = buildAnswerEvaluationPrompt({ questionText, answerText, expectedTopics, category, idealAnswer });
    const responseText = await geminiClient.generateProText({ prompt, temperature: 0.2, maxOutputTokens: 700 });
    return parseEvaluation(responseText);
  }

  async generateOverallAnalysis({ category, role, difficulty, questionSummaries }) {
    const prompt = buildOverallAnalysisPrompt({ category, role, difficulty, questionSummaries });
    const responseText = await geminiClient.generateProText({ prompt, temperature: 0.2, maxOutputTokens: 800 });
    try {
      const jsonStart = responseText.indexOf('{');
      const jsonEnd = responseText.lastIndexOf('}') + 1;
      const payload = jsonStart !== -1 && jsonEnd !== -1 ? responseText.substring(jsonStart, jsonEnd) : responseText;
      const result = JSON.parse(payload);

      return {
        strengths: Array.isArray(result.strengths) ? result.strengths : [],
        weaknesses: Array.isArray(result.weaknesses) ? result.weaknesses : [],
        recommendations: Array.isArray(result.recommendations) ? result.recommendations : [],
        overallFeedback: result.overallFeedback || '',
      };
    } catch (error) {
      throw ApiError.internal('Failed to parse AI overall interview analysis');
    }
  }
}

module.exports = new AnswerEvaluator();
