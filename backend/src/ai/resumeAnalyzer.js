const geminiClient = require('./geminiClient');
const { buildResumeAnalysisPrompt } = require('./prompts/resume/resumePrompt');
const ApiError = require('../../utils/apiError');

const parseAnalysis = (text) => {
  try {
    const jsonStart = text.indexOf('{');
    const jsonEnd = text.lastIndexOf('}') + 1;
    const payload = jsonStart !== -1 && jsonEnd !== -1 ? text.substring(jsonStart, jsonEnd) : text;
    const result = JSON.parse(payload);

    return {
      skillSummary: result.skillSummary || '',
      skillsDetected: Array.isArray(result.skillsDetected) ? result.skillsDetected : [],
      missingSkills: Array.isArray(result.missingSkills) ? result.missingSkills : [],
      resumeScore: typeof result.resumeScore === 'number' ? result.resumeScore : 0,
      reports: Array.isArray(result.reports) ? result.reports : [],
      recommendations: Array.isArray(result.recommendations) ? result.recommendations : [],
    };
  } catch (error) {
    throw ApiError.internal('Failed to parse AI resume analysis');
  }
};

class ResumeAnalyzer {
  async analyzeResume({ resumeText, targetRole }) {
    const prompt = buildResumeAnalysisPrompt({ resumeText, targetRole });
    const responseText = await geminiClient.generateProText({ prompt, temperature: 0.2, maxOutputTokens: 900 });
    return parseAnalysis(responseText);
  }
}

module.exports = new ResumeAnalyzer();
