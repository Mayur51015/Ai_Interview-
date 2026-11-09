const buildInterviewQuestionPrompt = ({ category, role, difficulty = 'beginner', count = 5 }) => {
  const normDifficulty = (difficulty || 'beginner').toLowerCase().trim();
  return `You are a professional technical and behavioral interviewer evaluating candidates for ${role} positions in ${category}.
Generate exactly ${count} relevant interview questions suitable for ${normDifficulty} level difficulty.

Return a valid JSON array only, where each question object strictly follows this schema:
[
  {
    "questionText": "The exact interview question prompt",
    "expectedTopics": ["topic1", "topic2", "topic3"],
    "idealAnswer": "A concise model answer explaining what a high-scoring candidate response should cover.",
    "difficulty": "${normDifficulty}",
    "category": "${category}"
  }
]

Constraints:
- "difficulty" MUST be one of: "beginner", "intermediate", "advanced" in lowercase.
- "expectedTopics" must be an array of key concepts or terms.
- "idealAnswer" must be a concise summary of the ideal response.
- Do NOT wrap with markdown, and do NOT include any introductory or concluding text outside the JSON array.`;
};

module.exports = { buildInterviewQuestionPrompt };
