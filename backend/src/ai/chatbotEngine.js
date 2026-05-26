const geminiClient = require('./geminiClient');
const { buildDoubtSolverPrompt } = require('./prompts/chatbot/doubtPrompt');
const ApiError = require('../../utils/apiError');

const parseResponse = (text) => {
  return text.trim();
};

class ChatbotEngine {
  async solveDoubt({ question, context = '' }) {
    const prompt = buildDoubtSolverPrompt({ question, context });
    const responseText = await geminiClient.generateText({ prompt, temperature: 0.5, maxOutputTokens: 600 });
    return {
      answer: parseResponse(responseText),
    };
  }
}

module.exports = new ChatbotEngine();
