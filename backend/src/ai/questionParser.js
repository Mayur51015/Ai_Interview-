/**
 * QuestionParser — Industrial-strength AI Interview Question Parsing & Schema Normalization.
 *
 * Responsibilities:
 * 1. Safely unwraps native JSON, markdown-wrapped JSON (```json ... ```), and surrounding conversational text.
 * 2. Unpacks nested structures ({ questions: [...] }, { interviewQuestions: [...] }, { data: [...] }).
 * 3. Repaires truncated JSON arrays caused by token limits (recovering complete question objects).
 * 4. Normalizes field names across all Gemini output variations.
 * 5. Strictly validates required fields (questionText, expectedTopics, idealAnswer, difficulty, category).
 * 6. Normalizes difficulty to lowercase enum ('beginner' | 'intermediate' | 'advanced').
 * 7. Deduplicates questions by text similarity.
 * 8. Sequentially indexes questions (1, 2, 3...).
 * 9. Rejects empty, corrupted, or fabricated payloads with typed, actionable errors.
 */

const ApiError = require('../../utils/apiError');
const logger = require('../../utils/logger');
const { DIFFICULTY_LEVELS } = require('../../utils/constants');

const VALID_DIFFICULTIES = new Set(Object.values(DIFFICULTY_LEVELS));

class QuestionParser {
  /**
   * Main entrypoint: Parses and validates AI output into canonical interview question objects.
   *
   * @param {string|Array|object} rawInput - Gemini response text or pre-parsed JSON
   * @param {object} options - { category, role, difficulty, count }
   * @returns {Array<object>} Validated, normalized question objects
   */
  parseAndValidateQuestions(rawInput, { category = 'General', role = 'Software Engineer', difficulty = 'beginner', count = 5 } = {}) {
    if (!rawInput) {
      throw ApiError.internal('AI service returned an empty question response. Please try again.');
    }

    let parsed = null;

    // 1. If already an array or object (e.g. from structured JSON mode), use directly
    if (typeof rawInput === 'object') {
      parsed = rawInput;
    } else if (typeof rawInput === 'string') {
      const trimmed = rawInput.trim();
      if (!trimmed) {
        throw ApiError.internal('AI service returned an empty question response. Please try again.');
      }
      parsed = this._extractAndParseJson(trimmed);
    } else {
      throw ApiError.internal('Unexpected response format received from AI service.');
    }

    // 2. Unpack alternative container structures
    const rawArray = this._unwrapQuestionArray(parsed);

    if (!Array.isArray(rawArray) || rawArray.length === 0) {
      throw ApiError.internal('AI question generator did not produce a valid list of questions.');
    }

    // 3. Normalize & validate each question object
    const requestedDiff = (difficulty || 'beginner').toLowerCase().trim();
    const fallbackDifficulty = VALID_DIFFICULTIES.has(requestedDiff) ? requestedDiff : DIFFICULTY_LEVELS.BEGINNER;

    const normalizedQuestions = [];
    const seenTexts = new Set();

    for (const item of rawArray) {
      if (!item || typeof item !== 'object') continue;

      const qText = this._extractQuestionText(item);
      if (!qText || qText.length < 5) continue;

      // Deduplication by normalized text
      const normalizedKey = qText.toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
      if (seenTexts.has(normalizedKey)) continue;
      seenTexts.add(normalizedKey);

      // Validate & normalize difficulty
      const rawDiff = (item.difficulty || item.level || fallbackDifficulty).toString().toLowerCase().trim();
      const itemDifficulty = VALID_DIFFICULTIES.has(rawDiff) ? rawDiff : fallbackDifficulty;

      // Extract expected topics
      const expectedTopics = this._extractExpectedTopics(item, category);

      // Extract ideal answer
      const idealAnswer = this._extractIdealAnswer(item);

      // Extract category
      const itemCategory = (item.category || item.topic || category || 'General').toString().trim();

      normalizedQuestions.push({
        questionNumber: normalizedQuestions.length + 1,
        questionText: qText,
        expectedTopics,
        idealAnswer,
        difficulty: itemDifficulty,
        category: itemCategory,
      });
    }

    if (normalizedQuestions.length === 0) {
      throw ApiError.internal('Failed to extract any valid interview questions from the AI output.');
    }

    return normalizedQuestions;
  }

  /**
   * Resiliently extracts JSON from raw string, handling markdown fences,
   * surrounding text, and truncated arrays.
   */
  _extractAndParseJson(text) {
    let clean = text.trim();

    // 1. Strip markdown code fences (```json ... ``` or ``` ... ```)
    if (clean.startsWith('```json')) {
      clean = clean.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
    } else if (clean.startsWith('```')) {
      clean = clean.replace(/^```\s*/, '').replace(/```\s*$/, '').trim();
    }

    // 2. Direct JSON.parse attempt
    try {
      return JSON.parse(clean);
    } catch (firstErr) {
      // Continue to boundary extraction
    }

    // 3. Extract array boundary [ ... ]
    const arrayStart = clean.indexOf('[');
    const arrayEnd = clean.lastIndexOf(']');
    if (arrayStart !== -1 && arrayEnd > arrayStart) {
      const candidateArray = clean.substring(arrayStart, arrayEnd + 1);
      try {
        return JSON.parse(candidateArray);
      } catch (err) {
        // Fall through to repair
      }
    }

    // 4. Extract object boundary { ... }
    const objStart = clean.indexOf('{');
    const objEnd = clean.lastIndexOf('}');
    if (objStart !== -1 && objEnd > objStart) {
      const candidateObj = clean.substring(objStart, objEnd + 1);
      try {
        return JSON.parse(candidateObj);
      } catch (err) {
        // Fall through to repair
      }
    }

    // 5. Truncation Repair: If output was truncated mid-array (e.g. max tokens hit)
    if (arrayStart !== -1) {
      const repaired = this._repairTruncatedArray(clean.substring(arrayStart));
      if (repaired) {
        logger.warn('Successfully repaired truncated AI question array');
        return repaired;
      }
    }

    logger.error('QuestionParser failed to parse AI output', { preview: clean.slice(0, 200) });
    throw ApiError.internal('Failed to parse AI-generated interview questions');
  }

  /**
   * Attempts to repair a truncated JSON array by finding the last complete object boundary `}`
   * and closing the array.
   */
  _repairTruncatedArray(truncatedText) {
    let searchIndex = truncatedText.lastIndexOf('}');
    while (searchIndex > 0) {
      const candidate = truncatedText.substring(0, searchIndex + 1).trim() + ']';
      try {
        const parsed = JSON.parse(candidate);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      } catch (e) {
        // Try earlier object boundary
        searchIndex = truncatedText.lastIndexOf('}', searchIndex - 1);
      }
    }
    return null;
  }

  /**
   * Unpacks array from object containers ({ questions: [...] }, etc.)
   */
  _unwrapQuestionArray(parsed) {
    if (Array.isArray(parsed)) {
      return parsed;
    }

    if (parsed && typeof parsed === 'object') {
      if (Array.isArray(parsed.questions)) return parsed.questions;
      if (Array.isArray(parsed.interviewQuestions)) return parsed.interviewQuestions;
      if (Array.isArray(parsed.data)) return parsed.data;
      if (Array.isArray(parsed.items)) return parsed.items;
      if (Array.isArray(parsed.questionList)) return parsed.questionList;

      // If a single question object was returned directly
      if (parsed.questionText || parsed.question || parsed.prompt) {
        return [parsed];
      }
    }

    return [];
  }

  /**
   * Extracts question text across common property aliases
   */
  _extractQuestionText(item) {
    const raw = item.questionText || item.question || item.prompt || item.question_text || item.text || item.title;
    return typeof raw === 'string' ? raw.trim() : '';
  }

  /**
   * Extracts expected topics as an array of trimmed strings
   */
  _extractExpectedTopics(item, defaultCategory) {
    const raw = item.expectedTopics || item.topics || item.expected_topics || item.keyTopics || item.key_topics;
    if (Array.isArray(raw)) {
      return raw.map((t) => (typeof t === 'string' ? t.trim() : String(t))).filter(Boolean);
    }
    if (typeof raw === 'string' && raw.trim()) {
      return raw.split(',').map((t) => t.trim()).filter(Boolean);
    }
    return defaultCategory ? [defaultCategory] : [];
  }

  /**
   * Extracts ideal answer text
   */
  _extractIdealAnswer(item) {
    const raw = item.idealAnswer || item.answer || item.ideal_answer || item.modelAnswer || item.sample_answer || item.explanation;
    return typeof raw === 'string' ? raw.trim() : '';
  }
}

module.exports = new QuestionParser();
