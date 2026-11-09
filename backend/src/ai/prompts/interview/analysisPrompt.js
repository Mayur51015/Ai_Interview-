const { wrapInSafeBoundary } = require('../../promptSanitizer');

/**
 * Builds the comprehensive interview report synthesis prompt for Gemini AI.
 * Synthesizes overall strengths, knowledge gaps, actionable recommendations, and assessment limitations.
 * Strictly adheres to anti-hallucination rules based exclusively on candidate answers and question evaluations.
 */
const buildOverallAnalysisPrompt = ({ category, role, difficulty, questionSummaries = [] }) => {
  const formattedQuestions = questionSummaries
    .map((item, index) => {
      const isFollowUpTag = item.isFollowUp ? ` [Adaptive Follow-Up to Q${item.parentQuestionNumber}]` : '';
      return `### Question ${index + 1}${isFollowUpTag}: ${item.questionText}
- Score: ${item.score}/10
- Candidate Answer: ${wrapInSafeBoundary('answer', item.answerText || 'No answer submitted')}
- Feedback: ${item.feedback || 'Evaluated'}
- Demonstrated Concepts: ${(item.correctConcepts || item.strengths || []).join(', ') || 'None'}
- Missing / Gap Concepts: ${(item.missingConcepts || item.improvements || []).join(', ') || 'None'}`;
    })
    .join('\n\n');

  return `You are a Principal Technical Interviewer and Evaluation Engine for the MaVi AI Interview Platform.
Generate a structured, explainable final interview performance analysis report based SOLELY on the candidate's submitted responses and evaluation data below.

### INTERVIEW CONFIGURATION
- Domain / Category: ${category}
- Target Role: ${role}
- Difficulty Level: ${difficulty}
- Total Questions Evaluated: ${questionSummaries.length}

### QUESTION & ANSWER EVALUATIONS
${formattedQuestions}

### MANDATORY EVALUATION RULES
1. **Evidence-Grounded Findings:** Only highlight strengths that are substantiated by the candidate's actual answers. DO NOT invent knowledge or praise concepts the candidate did not mention.
2. **Actionable Knowledge Gaps:** Weaknesses and recommendations must target the specific missing or incorrect concepts identified in the questions above.
3. **Assessment Limitations:** Explicitly list 1-2 realistic constraints of this assessment (e.g. "Text-based response assessment without runtime execution", "Limited scope of single-session mock", etc.).
4. **Tone:** Professional, constructive, objective, encouraging.

### OUTPUT JSON SCHEMA
Return a single JSON object strictly matching this format:
{
  "strengths": ["Demonstrated competency 1 with context", "Demonstrated competency 2"],
  "weaknesses": ["Identified knowledge gap 1", "Identified knowledge gap 2"],
  "recommendations": ["Actionable study/practice recommendation 1", "Actionable study/practice recommendation 2"],
  "assessmentLimitations": ["Constraint 1 of this mock assessment"],
  "overallFeedback": "Constructive, executive-ready summary of the candidate's interview performance."
}

Do not include any text outside the JSON object.`;
};

module.exports = { buildOverallAnalysisPrompt };
