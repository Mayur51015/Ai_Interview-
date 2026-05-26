const buildRoadmapPrompt = ({ desiredRole, currentSkills, focusAreas }) => {
  return `You are an AI career roadmap assistant for freshers.
The candidate wants to become a ${desiredRole}.
Current skills: ${Array.isArray(currentSkills) ? currentSkills.join(', ') : currentSkills}.
Focus areas: ${Array.isArray(focusAreas) ? focusAreas.join(', ') : focusAreas}.
Produce a JSON object with:\n- desiredRole\n- timelineWeeks\n- milestones\n- skillsToLearn\n- practiceGoals\n- interviewPreparationTips\n
Each milestone should contain week, focus, and actions.
Return valid JSON only.`;
};

module.exports = { buildRoadmapPrompt };
