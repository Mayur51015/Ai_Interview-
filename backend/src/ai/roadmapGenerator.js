const geminiClient = require('./geminiClient');
const { buildRoadmapPrompt } = require('./prompts/roadmap/roadmapPrompt');
const ApiError = require('../../utils/apiError');

const parseRoadmap = (text) => {
  try {
    const jsonStart = text.indexOf('{');
    const jsonEnd = text.lastIndexOf('}') + 1;
    const payload = jsonStart !== -1 && jsonEnd !== -1 ? text.substring(jsonStart, jsonEnd) : text;
    return JSON.parse(payload);
  } catch (error) {
    throw ApiError.internal('Failed to parse AI-generated roadmap');
  }
};

class RoadmapGenerator {
  async createRoadmap({ desiredRole, currentSkills = [], focusAreas = [] }) {
    const prompt = buildRoadmapPrompt({ desiredRole, currentSkills, focusAreas });
    const responseText = await geminiClient.generateProText({ prompt, temperature: 0.3, maxOutputTokens: 900 });
    return parseRoadmap(responseText);
  }
}

module.exports = new RoadmapGenerator();
