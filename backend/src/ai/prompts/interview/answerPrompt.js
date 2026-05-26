const buildAnswerEvaluationPrompt = ({ questionText, answerText, expectedTopics, category, idealAnswer }) => {
  return `You are an AI evaluation engine for fresher interview practice.
Evaluate the candidate's answer to the following question in the ${category} domain.

Question:\n${questionText}\n\nModel ideal answer:\n${idealAnswer || 'No ideal answer provided.'}\n\nCandidate answer:\n${answerText}\n\nExpected topics:\n${expectedTopics.join(', ') || 'None'}\n
Return a single JSON object with fields:\n- score (0-10)\n- relevance\n- clarity\n- completeness\n- feedback\n- suggestions\n- keyTopicsCovered\n- keyTopicsMissed\n
Do not return any extra explanation.`;
};

module.exports = { buildAnswerEvaluationPrompt };
