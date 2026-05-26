const buildInterviewQuestionPrompt = ({ category, role, difficulty, count }) => {
  return `You are a professional interview coach for freshers preparing for ${role} positions in ${category}.
Generate exactly ${count} interview questions suitable for ${difficulty} difficulty.
Return a valid JSON array only, with objects containing:\n
- questionText\n- expectedTopics\n- idealAnswer\n- difficulty\n- category\n
Ensure expectedTopics are concise topic keywords and idealAnswer is a short model response summary.
Do not include any additional text outside the JSON array.`;
};

module.exports = { buildInterviewQuestionPrompt };
