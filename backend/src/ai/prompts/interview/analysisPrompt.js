const buildOverallAnalysisPrompt = ({ category, role, difficulty, questionSummaries }) => {
  return `You are an AI evaluator generating a comprehensive interview report for a fresher.
The interview category is ${category}, the target role is ${role}, and the difficulty is ${difficulty}.
The candidate answered the following questions:\n${questionSummaries
    .map(
      (item, index) =>
        `${index + 1}. Question: ${item.questionText}\n   Score: ${item.score}\n   Feedback: ${item.feedback}\n   Strengths: ${item.strengths.join(', ')}\n   Improvements: ${item.improvements.join(', ')}`
    )
    .join('\n\n')}

Return a JSON object with fields:\n- strengths\n- weaknesses\n- recommendations\n- overallFeedback\n
Limit output to valid JSON only.`;
};

module.exports = { buildOverallAnalysisPrompt };
