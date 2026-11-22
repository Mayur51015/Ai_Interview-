const { wrapInSafeBoundary } = require('../../promptSanitizer');

/**
 * Builds the comprehensive, role-aware, experience-calibrated final interview scorecard prompt for Gemini AI.
 * Synthesizes overall strengths, knowledge gaps, actionable recommendations, role alignment,
 * communication assessment, and assessment limitations based strictly on candidate answers and evaluations.
 */
const buildOverallAnalysisPrompt = ({
  category = 'General',
  role = 'Professional',
  careerTrack = 'UNSPECIFIED',
  experienceLevel = 'UNSPECIFIED',
  interviewType = null,
  difficulty = 'beginner',
  questionSummaries = [],
  competencyScores = {},
}) => {
  const formattedQuestions = questionSummaries
    .map((item, index) => {
      const isFollowUpTag = item.isFollowUp ? ` [Adaptive Follow-Up to Q${item.parentQuestionNumber}]` : '';
      const comp = item.competency ? ` (Competency: ${item.competency})` : '';
      return `### Question ${index + 1}${isFollowUpTag}${comp}: ${item.questionText}
- Score: ${item.score}/10
- Candidate Answer: ${wrapInSafeBoundary('answer', item.answerText || 'No answer submitted')}
- Feedback: ${item.feedback || 'Evaluated'}
- Demonstrated Concepts: ${(item.correctConcepts || item.strengths || []).join(', ') || 'None'}
- Missing / Gap Concepts: ${(item.missingConcepts || item.improvements || []).join(', ') || 'None'}`;
    })
    .join('\n\n');

  const compList = Object.entries(competencyScores).length > 0
    ? Object.entries(competencyScores).map(([comp, score]) => `- ${comp}: ${score}/10`).join('\n')
    : 'Not available';

  return `You are a Principal Interview Evaluation Engine for the MaVi AI Interview Platform.
Generate a structured, evidence-grounded final interview scorecard and performance analysis based SOLELY on the candidate's submitted responses and evaluation data below.

### INTERVIEW CONFIGURATION & CANDIDATE CONTEXT
- Target Role: ${role}
- Career Track: ${careerTrack}
- Experience Tier: ${experienceLevel}
- Modality: ${interviewType || category}
- Target Difficulty: ${difficulty}
- Total Questions Evaluated: ${questionSummaries.length}

### COMPETENCY PERFORMANCE BREAKDOWN
${compList}

### QUESTION & ANSWER EVALUATION TRANSCRIPT
${formattedQuestions}

### MANDATORY EVALUATION RULES
1. **Evidence-Grounded Findings:** Only highlight strengths and knowledge gaps that are substantiated by the candidate's actual answers. DO NOT invent knowledge or award points for concepts the candidate did not mention.
2. **Track-Appropriate Evaluation:** If the candidate is in a NON_TECHNICAL track, evaluate commercial, business, operational, behavioral, or strategic skills. DO NOT penalize non-technical candidates for lack of software code or technical architecture.
3. **Experience-Tier Calibration:** Calibrate the candidate's performance against their expected professional tier (${experienceLevel}). Evaluate whether they demonstrated the depth, trade-off awareness, and maturity expected for their level.
4. **Demonstrated Seniority vs Verified Tier:** Synthesize what overall experience tier ("demonstratedOverallLevel") the candidate substantiated across all answers (must be one of: "FRESHER", "ENTRY_LEVEL", "EXPERIENCED", "SENIOR", "LEADERSHIP", "UNSPECIFIED"). Do not fabricate seniority. If an experienced candidate failed to demonstrate edge-case awareness or architectural ownership, classify their demonstrated level objectively as "ENTRY_LEVEL" or "FRESHER".
5. **Actionable Knowledge Gaps:** Weaknesses and recommendations must target the specific missing or incorrect concepts identified in the questions above.
6. **Assessment Limitations:** Explicitly state 1-2 realistic constraints of this assessment (e.g. "Text-based response assessment without live execution or live dialogue", "Single-session evaluation snapshot", "Not a definitive employment or hiring guarantee").
7. **No Guaranteed Hiring Decision:** Phrase the scorecard as developmental intelligence and interview readiness evaluation, not an automated hiring mandate.

### OUTPUT JSON SCHEMA
Return a single JSON object strictly matching this format:
{
  "strengths": ["Demonstrated competency 1 grounded in candidate answer", "Demonstrated competency 2"],
  "weaknesses": ["Identified knowledge gap 1", "Identified knowledge gap 2"],
  "recommendations": ["Actionable study or practice recommendation 1", "Actionable recommendation 2"],
  "demonstratedOverallLevel": "EXPERIENCED",
  "experienceLevelAssessment": "Summary comparing verified candidate tier (${experienceLevel}) with the demonstrated overall level and competency depth.",
  "roleAlignment": "Assessment of candidate alignment with the target ${role} position.",
  "communicationAssessment": "Assessment of clarity, structure, and professional articulation.",
  "assessmentLimitations": [
    "Text-based simulated mock interview; does not replace comprehensive human panel evaluation.",
    "Not a definitive hiring guarantee; intended for interview readiness and professional development."
  ],
  "overallFeedback": "Constructive, executive-ready summary of the candidate's interview performance."
}

Do not include any text outside the JSON object.`;
};

module.exports = { buildOverallAnalysisPrompt };
