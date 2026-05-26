const OpenAI = require('openai');
const env = require('../config/env');
const logger = require('../utils/logger');
const ApiError = require('../utils/apiError');

/**
 * OpenAI Service — shared wrapper for all OpenAI API interactions.
 * Centralizes prompt engineering, error handling, and response parsing.
 *
 * Used by InterviewService for:
 *  - Generating interview questions
 *  - Evaluating candidate answers
 *  - Generating overall interview analysis
 */
class OpenAIService {
  constructor() {
    if (!env.OPENAI_API_KEY) {
      logger.warn('OPENAI_API_KEY not set — AI features will use fallback mock responses');
      this.client = null;
    } else {
      this.client = new OpenAI({ apiKey: env.OPENAI_API_KEY });
    }
    this.model = 'gpt-3.5-turbo'; // Default model; override with gpt-4 if desired
  }

  /**
   * Generate interview questions based on category, role, and difficulty.
   *
   * @param {object} params
   * @param {string} params.category - e.g., "JavaScript", "React", "System Design"
   * @param {string} params.role - e.g., "Frontend Developer", "Backend Developer"
   * @param {string} params.difficulty - "beginner" | "intermediate" | "advanced"
   * @param {number} params.count - Number of questions to generate
   * @returns {Array<{ questionText: string, expectedTopics: string[], difficulty: string }>}
   */
  async generateQuestions({ category, role, difficulty, count }) {
    const systemPrompt = `You are an expert technical interviewer conducting a ${difficulty}-level interview for a ${role} position, focusing on ${category}.

Generate exactly ${count} interview questions. Each question should:
- Be clear, specific, and appropriately challenging for ${difficulty} level
- Test practical knowledge, not just textbook definitions
- Progress from foundational to more complex concepts
- Be suitable for a fresher/junior candidate

For each question, also provide 3-5 key topics that a good answer should cover.

RESPOND ONLY WITH VALID JSON in this exact format:
{
  "questions": [
    {
      "questionText": "Your question here",
      "expectedTopics": ["topic1", "topic2", "topic3"],
      "difficulty": "${difficulty}"
    }
  ]
}`;

    try {
      if (!this.client) {
        return this._mockQuestions(category, role, difficulty, count);
      }

      const completion = await this.client.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `Generate ${count} ${difficulty} ${category} interview questions for a ${role} position.` },
        ],
        temperature: 0.7,
        max_tokens: 2000,
        response_format: { type: 'json_object' },
      });

      const content = completion.choices[0].message.content;
      const parsed = JSON.parse(content);

      if (!parsed.questions || !Array.isArray(parsed.questions)) {
        throw new Error('Invalid response structure from OpenAI');
      }

      logger.info(`Generated ${parsed.questions.length} questions for ${category}/${role}/${difficulty}`);
      return parsed.questions;
    } catch (error) {
      logger.error(`OpenAI question generation failed: ${error.message}`);
      if (error instanceof ApiError) throw error;

      // Fallback to mock questions if API fails
      logger.warn('Falling back to mock questions');
      return this._mockQuestions(category, role, difficulty, count);
    }
  }

  /**
   * Evaluate a candidate's answer to an interview question.
   *
   * @param {object} params
   * @param {string} params.questionText - The interview question
   * @param {string} params.answerText - The candidate's answer
   * @param {string[]} params.expectedTopics - Topics the answer should cover
   * @param {string} params.category - Interview category for context
   * @returns {object} Evaluation result with scores and feedback
   */
  async evaluateAnswer({ questionText, answerText, expectedTopics, category }) {
    const systemPrompt = `You are an expert technical interviewer evaluating a candidate's answer. Be fair, constructive, and thorough.

Evaluate the answer on these dimensions (score each 0-10):
1. **score** - Overall quality of the answer
2. **relevance** - How relevant the answer is to the question
3. **clarity** - How clearly the answer is communicated
4. **completeness** - How comprehensively the question is answered

Also provide:
- **feedback** - 2-3 sentences of constructive feedback
- **suggestions** - 2-3 specific improvement suggestions
- **keyTopicsCovered** - Which of the expected topics were addressed
- **keyTopicsMissed** - Which expected topics were NOT addressed

RESPOND ONLY WITH VALID JSON:
{
  "score": 7,
  "relevance": 8,
  "clarity": 6,
  "completeness": 7,
  "feedback": "Your detailed feedback here",
  "suggestions": ["suggestion1", "suggestion2"],
  "keyTopicsCovered": ["topic1"],
  "keyTopicsMissed": ["topic2"]
}`;

    try {
      if (!this.client) {
        return this._mockEvaluation(answerText, expectedTopics);
      }

      const completion = await this.client.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: `Question: ${questionText}\n\nExpected Topics: ${expectedTopics.join(', ')}\n\nCandidate's Answer: ${answerText}\n\nCategory: ${category}`,
          },
        ],
        temperature: 0.3,
        max_tokens: 800,
        response_format: { type: 'json_object' },
      });

      const content = completion.choices[0].message.content;
      const parsed = JSON.parse(content);

      // Validate and clamp scores
      const evaluation = {
        score: this._clamp(parsed.score, 0, 10),
        relevance: this._clamp(parsed.relevance, 0, 10),
        clarity: this._clamp(parsed.clarity, 0, 10),
        completeness: this._clamp(parsed.completeness, 0, 10),
        feedback: parsed.feedback || 'No feedback provided.',
        suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : [],
        keyTopicsCovered: Array.isArray(parsed.keyTopicsCovered) ? parsed.keyTopicsCovered : [],
        keyTopicsMissed: Array.isArray(parsed.keyTopicsMissed) ? parsed.keyTopicsMissed : [],
      };

      return evaluation;
    } catch (error) {
      logger.error(`OpenAI evaluation failed: ${error.message}`);
      return this._mockEvaluation(answerText, expectedTopics);
    }
  }

  /**
   * Generate an overall interview analysis after all questions are answered.
   *
   * @param {object} params
   * @param {string} params.category
   * @param {string} params.role
   * @param {string} params.difficulty
   * @param {Array} params.questionSummaries - Per-question score/feedback data
   * @returns {object} Overall analysis with strengths, weaknesses, recommendations
   */
  async generateOverallAnalysis({ category, role, difficulty, questionSummaries }) {
    const systemPrompt = `You are an expert interviewer providing overall feedback on a completed interview. Analyze the per-question results and provide a holistic assessment.

RESPOND ONLY WITH VALID JSON:
{
  "overallFeedback": "2-3 paragraph overall assessment",
  "strengths": ["strength1", "strength2", "strength3"],
  "weaknesses": ["weakness1", "weakness2"],
  "recommendations": ["recommendation1", "recommendation2", "recommendation3"]
}`;

    try {
      if (!this.client) {
        return this._mockOverallAnalysis(questionSummaries);
      }

      const summaryText = questionSummaries
        .map(
          (q, i) =>
            `Q${i + 1} (Score: ${q.score}/10): ${q.questionText}\nFeedback: ${q.feedback}`
        )
        .join('\n\n');

      const completion = await this.client.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: `Interview: ${category} for ${role} (${difficulty} level)\n\nResults:\n${summaryText}`,
          },
        ],
        temperature: 0.5,
        max_tokens: 1000,
        response_format: { type: 'json_object' },
      });

      const content = completion.choices[0].message.content;
      return JSON.parse(content);
    } catch (error) {
      logger.error(`OpenAI overall analysis failed: ${error.message}`);
      return this._mockOverallAnalysis(questionSummaries);
    }
  }

  // ─── Mock / Fallback Methods ──────────────────────────

  /**
   * Mock question generator for when OpenAI is unavailable.
   * Provides realistic placeholder questions per category.
   */
  _mockQuestions(category, role, difficulty, count) {
    const questionBank = {
      JavaScript: [
        { q: 'Explain the difference between var, let, and const in JavaScript.', t: ['hoisting', 'block scope', 'reassignment', 'temporal dead zone'] },
        { q: 'What is the event loop in JavaScript and how does it work?', t: ['call stack', 'callback queue', 'microtasks', 'non-blocking I/O'] },
        { q: 'Explain closures in JavaScript with an example.', t: ['lexical scope', 'function scope', 'data privacy', 'memory'] },
        { q: 'What are Promises and how do they differ from callbacks?', t: ['async handling', 'chaining', 'error handling', 'callback hell'] },
        { q: 'Explain prototypal inheritance in JavaScript.', t: ['prototype chain', '__proto__', 'Object.create', 'constructor functions'] },
      ],
      React: [
        { q: 'What is the Virtual DOM and how does React use it?', t: ['diffing algorithm', 'reconciliation', 'performance', 'batch updates'] },
        { q: 'Explain the difference between useState and useReducer.', t: ['state management', 'complex state', 'dispatch', 'reducer function'] },
        { q: 'What are React hooks and why were they introduced?', t: ['functional components', 'side effects', 'reusability', 'class components'] },
        { q: 'How does useEffect work and what are its cleanup patterns?', t: ['side effects', 'dependency array', 'cleanup function', 'lifecycle'] },
        { q: 'Explain the Context API and when you would use it.', t: ['prop drilling', 'global state', 'Provider/Consumer', 'performance considerations'] },
      ],
      'Node.js': [
        { q: 'How does the Node.js event-driven architecture work?', t: ['event loop', 'non-blocking I/O', 'libuv', 'single-threaded'] },
        { q: 'Explain the difference between process.nextTick() and setImmediate().', t: ['microtasks', 'event loop phases', 'scheduling', 'priority'] },
        { q: 'What are streams in Node.js and when would you use them?', t: ['readable', 'writable', 'transform', 'piping', 'memory efficiency'] },
        { q: 'How do you handle errors in Express.js middleware?', t: ['error middleware', 'next(err)', 'try-catch', 'global handler'] },
        { q: 'Explain the module system in Node.js (CommonJS vs ESM).', t: ['require', 'import/export', 'module.exports', 'tree shaking'] },
      ],
    };

    // Use category-specific questions if available, else generate generic ones
    const bank = questionBank[category] || [
      { q: `Explain a core concept in ${category}.`, t: ['fundamentals', 'best practices', 'use cases'] },
      { q: `What are common design patterns used in ${category}?`, t: ['patterns', 'architecture', 'scalability'] },
      { q: `How would you debug a complex issue in ${category}?`, t: ['debugging', 'tools', 'methodology'] },
      { q: `Describe a real-world application of ${category}.`, t: ['practical usage', 'implementation', 'trade-offs'] },
      { q: `What are the latest trends or updates in ${category}?`, t: ['latest features', 'ecosystem', 'community'] },
    ];

    const questions = [];
    for (let i = 0; i < count; i++) {
      const item = bank[i % bank.length];
      questions.push({
        questionText: item.q,
        expectedTopics: item.t,
        difficulty,
      });
    }

    logger.info(`[MOCK] Generated ${count} mock questions for ${category}`);
    return questions;
  }

  /**
   * Mock answer evaluator for when OpenAI is unavailable.
   */
  _mockEvaluation(answerText, expectedTopics) {
    // Simple heuristic: longer, more detailed answers score higher
    const wordCount = answerText.trim().split(/\s+/).length;
    let baseScore;
    if (wordCount < 10) baseScore = 3;
    else if (wordCount < 30) baseScore = 5;
    else if (wordCount < 80) baseScore = 7;
    else baseScore = 8;

    // Check how many expected topics are mentioned
    const lowerAnswer = answerText.toLowerCase();
    const covered = expectedTopics.filter((t) => lowerAnswer.includes(t.toLowerCase()));
    const missed = expectedTopics.filter((t) => !lowerAnswer.includes(t.toLowerCase()));

    // Adjust score based on topic coverage
    const coverageBonus = expectedTopics.length > 0
      ? (covered.length / expectedTopics.length) * 2
      : 0;

    const score = Math.min(10, Math.round(baseScore + coverageBonus));

    return {
      score,
      relevance: Math.min(10, score + 1),
      clarity: Math.max(1, score - 1),
      completeness: Math.min(10, Math.round((covered.length / Math.max(1, expectedTopics.length)) * 10)),
      feedback: `Your answer covered ${covered.length} of ${expectedTopics.length} expected topics. ${wordCount < 30 ? 'Consider providing more detail in your responses.' : 'Good level of detail.'}`,
      suggestions: [
        'Try to structure your answer with examples',
        'Cover all key aspects of the topic',
        ...missed.slice(0, 2).map((t) => `Discuss "${t}" in more depth`),
      ].slice(0, 3),
      keyTopicsCovered: covered,
      keyTopicsMissed: missed,
    };
  }

  /**
   * Mock overall analysis for when OpenAI is unavailable.
   */
  _mockOverallAnalysis(questionSummaries) {
    const avgScore =
      questionSummaries.reduce((sum, q) => sum + q.score, 0) / questionSummaries.length;

    const strengths = [];
    const weaknesses = [];
    const highScoreQs = questionSummaries.filter((q) => q.score >= 7);
    const lowScoreQs = questionSummaries.filter((q) => q.score < 5);

    if (highScoreQs.length > 0) strengths.push('Strong performance on core concept questions');
    if (avgScore >= 7) strengths.push('Consistent quality across answers');
    if (questionSummaries.length >= 5) strengths.push('Completed all questions — shows determination');
    if (strengths.length === 0) strengths.push('Willingness to attempt all questions');

    if (lowScoreQs.length > 0) weaknesses.push('Some fundamental concepts need reinforcement');
    if (avgScore < 5) weaknesses.push('Overall knowledge depth needs improvement');
    if (weaknesses.length === 0) weaknesses.push('Minor areas for improvement noted');

    return {
      overallFeedback: `You completed the interview with an average score of ${avgScore.toFixed(1)}/10. ${avgScore >= 7 ? 'Great performance overall!' : avgScore >= 5 ? 'Decent performance with room for improvement.' : 'There are several areas that need focused study.'} You answered ${questionSummaries.length} questions, demonstrating ${highScoreQs.length > lowScoreQs.length ? 'a solid foundation' : 'areas that need attention'}.`,
      strengths,
      weaknesses,
      recommendations: [
        'Review the topics marked as missed in individual question feedback',
        'Practice explaining concepts with real-world examples',
        'Focus on clarity and structure when answering questions',
      ],
    };
  }

  // ─── Utility ──────────────────────────────────────────

  _clamp(value, min, max) {
    const num = Number(value);
    if (isNaN(num)) return min;
    return Math.min(max, Math.max(min, num));
  }
}

module.exports = new OpenAIService();
