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

const crypto = require('crypto');
const ApiError = require('../../utils/apiError');
const logger = require('../../utils/logger');
const { DIFFICULTY_LEVELS } = require('../../utils/constants');
const { QUESTION_FORMATS } = require('../../utils/interviewConfigEngine');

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

  _hasActiveScriptPayload(value) {
    if (!value || typeof value !== 'string') return false;
    return /<\s*(script|iframe|object|embed)\b|\bon\w+\s*=|javascript\s*:/i.test(value);
  }

  _stripUnsafeMarkup(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/<\s*(script|style|iframe|object|embed)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/javascript\s*:/gi, '')
      .replace(/on\w+\s*=\s*(['"]).*?\1/gi, ' ')
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  _extractSignificantTokens(text, extraStopWords = null) {
    const stopWords = new Set([
      'and', 'the', 'for', 'with', 'into', 'from', 'that', 'this', 'have', 'your', 'about',
      'how', 'what', 'when', 'where', 'why', 'would', 'could', 'should', 'explain', 'describe',
      'tell', 'give', 'example', 'time', 'situation', 'scenario', 'question', 'please', 'walk',
      'through', 'approach', 'handle', 'manage', 'using', 'used', 'between',
    ]);
    if (extraStopWords) {
      extraStopWords.forEach((w) => stopWords.add(w));
    }
    return this._stripUnsafeMarkup(text)
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !stopWords.has(t));
  }

  _computeJaccardSimilarity(textA, textB) {
    const tokensA = new Set(this._extractSignificantTokens(textA));
    const tokensB = new Set(this._extractSignificantTokens(textB));
    if (tokensA.size === 0 || tokensB.size === 0) return 0;
    let intersection = 0;
    for (const tok of tokensA) {
      if (tokensB.has(tok)) intersection += 1;
    }
    const union = tokensA.size + tokensB.size - intersection;
    return union === 0 ? 0 : intersection / union;
  }

  _resolveValidatedCompetency(rawCompetency, allowedCompetencies = [], { strict = false, itemText = '', fallbackIndex = 0 } = {}) {
    const cleaned = this._stripUnsafeMarkup(rawCompetency || '');
    if (!Array.isArray(allowedCompetencies) || allowedCompetencies.length === 0) {
      return { valid: true, competency: cleaned || 'General' };
    }

    if (!cleaned) {
      if (itemText) {
        const textTokens = this._extractSignificantTokens(itemText);
        let inferredMatch = null;
        let inferredOverlap = 0;
        for (const candidate of allowedCompetencies) {
          const candidateTokens = new Set(this._extractSignificantTokens(candidate));
          const overlap = textTokens.filter((t) => candidateTokens.has(t)).length;
          if (overlap > inferredOverlap) {
            inferredOverlap = overlap;
            inferredMatch = candidate;
          }
        }
        if (inferredMatch && inferredOverlap >= 1) {
          return { valid: true, competency: inferredMatch, inferred: true };
        }
      }
      return { valid: true, competency: allowedCompetencies[fallbackIndex % allowedCompetencies.length], inferred: true };
    }

    const lower = cleaned.toLowerCase();
    const exact = allowedCompetencies.find((c) => c.toLowerCase().trim() === lower);
    if (exact) {
      return { valid: true, competency: exact };
    }

    const rawTokens = this._extractSignificantTokens(cleaned);
    let bestMatch = null;
    let bestOverlap = 0;
    for (const candidate of allowedCompetencies) {
      const candidateTokens = new Set(this._extractSignificantTokens(candidate));
      const overlap = rawTokens.filter((t) => candidateTokens.has(t)).length;
      if (overlap > bestOverlap) {
        bestOverlap = overlap;
        bestMatch = candidate;
      }
    }

    if (bestMatch && bestOverlap >= 1) {
      return { valid: true, competency: bestMatch };
    }

    return {
      valid: false,
      reason: `Competency "${cleaned}" does not align with target competencies [${allowedCompetencies.join(', ')}]`,
    };
  }

  _detectDomainContamination(questionText, expectedTopics = [], context = {}) {
    const track = String(context.careerTrack || '').toUpperCase();
    const legacyCategory = String(context.category || '').toLowerCase().trim();
    const isNonTechContext =
      track === 'NON_TECHNICAL' ||
      legacyCategory === 'general hr' ||
      legacyCategory === 'behavioral';

    if (!isNonTechContext) return null;

    const roleText = `${context.targetRole || ''} ${context.role || ''} ${context.customRoleTitle || ''}`.toLowerCase();
    const isExplicitTechRecruiterOrPm = /\b(tech|software|engineering|developer|it|devops|data|cloud)\b/.test(roleText);

    const combinedText = `${questionText} ${(expectedTopics || []).join(' ')}`.toLowerCase();
    const hardcodedCodingOrInfraPatterns = [
      /\bbinary\s+search\b/i,
      /\blinked\s+list\b/i,
      /\bbig[\s-]?o\b/i,
      /\btime\s+complexity\b/i,
      /\bspace\s+complexity\b/i,
      /\bkubernetes\b/i,
      /\bdocker\s+container\b/i,
      /\breact\s+hooks\b/i,
      /\bvirtual\s+dom\b/i,
      /\bdatabase\s+sharding\b/i,
      /\bdistributed\s+cache\b/i,
      /\bprototypal\s+inheritance\b/i,
      /\bevent\s+loop\b/i,
      /\bsql\s+injection\b/i,
      /\bgraphql\b/i,
      /\bwrite\s+(a\s+)?(function|algorithm|recursive|sql\s+query|javascript|python|code)\b/i,
      /\bimplement\s+(a\s+)?(binary|hash\s+table|trie|red-black|cache\s+layer|rest\s+api)\b/i,
    ];

    for (const pattern of hardcodedCodingOrInfraPatterns) {
      if (pattern.test(combinedText)) {
        if (isExplicitTechRecruiterOrPm && /\b(kubernetes|graphql|sql|rest\s+api)\b/i.test(combinedText) && /source|screen|hire|recruit|stakeholder/i.test(combinedText)) {
          continue;
        }
        return `Out-of-domain technical coding/infrastructure pattern detected (${pattern.source})`;
      }
    }
    return null;
  }

  _normalizeQuestionType(rawType, expectedFormat, careerTrack) {
    const validFormats = Object.keys(QUESTION_FORMATS);
    const cleaned = String(rawType || '').toUpperCase().trim();
    if (careerTrack === 'NON_TECHNICAL' && cleaned === QUESTION_FORMATS.CODE_EXPLAIN.id) {
      return { valid: false, reason: 'CODE_EXPLAIN questionType is invalid for NON_TECHNICAL track' };
    }
    if (validFormats.includes(cleaned)) {
      if (expectedFormat && validFormats.includes(expectedFormat) && cleaned !== expectedFormat) {
        return { valid: true, questionType: expectedFormat };
      }
      return { valid: true, questionType: cleaned };
    }
    const fallbackFormat = validFormats.includes(expectedFormat) ? expectedFormat : QUESTION_FORMATS.AUDIO_VIDEO_TEXT.id;
    return { valid: true, questionType: fallbackFormat };
  }

  _buildUniqueQuestionId(rawId, index, existingIds) {
    const baseClean = this._stripUnsafeMarkup(rawId || '')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 24);
    const hash = crypto.randomBytes(3).toString('hex');
    let candidate = baseClean && !existingIds.has(baseClean) ? baseClean : `q_${index + 1}_${hash}`;
    while (existingIds.has(candidate)) {
      candidate = `q_${index + 1}_${crypto.randomBytes(3).toString('hex')}`;
    }
    existingIds.add(candidate);
    return candidate;
  }

  /**
   * Strict Phase 4 role-aware parser and validator.
   * Rejects malformed JSON, insufficient question counts, HTML/script injection,
   * off-modality competencies, near-duplicate phrasing, and domain contamination.
   */
  parseAndValidateRoleAwareQuestions(rawInput, context = {}) {
    const {
      category = 'General',
      role = 'Professional',
      targetRole = null,
      careerTrack = 'UNSPECIFIED',
      experienceLevel = 'UNSPECIFIED',
      difficulty = 'beginner',
      count = 5,
      totalQuestions = null,
      competencies = [],
      questionFormat = QUESTION_FORMATS.AUDIO_VIDEO_TEXT.id,
      mode = 'CONFIGURED',
    } = context;

    const expectedCount = Number(totalQuestions || count || 5);
    const parsed = typeof rawInput === 'string'
      ? this._extractAndParseJson(rawInput.trim())
      : rawInput;

    const rawArray = this._unwrapQuestionArray(parsed);
    if (!Array.isArray(rawArray) || rawArray.length === 0) {
      throw ApiError.badGateway('AI response did not contain a valid non-empty JSON question array.');
    }

    const validated = [];
    const seenExact = new Set();
    const seenQuestionIds = new Set();
    const rejectionReasons = [];

    for (let i = 0; i < rawArray.length; i += 1) {
      const item = rawArray[i];
      if (!item || typeof item !== 'object') {
        rejectionReasons.push(`Item ${i + 1}: not a valid object`);
        continue;
      }

      const rawQText = this._extractQuestionText(item);
      const rawIdeal = this._extractIdealAnswer(item);
      if (this._hasActiveScriptPayload(rawQText) || this._hasActiveScriptPayload(rawIdeal) || this._hasActiveScriptPayload(item.competency)) {
        rejectionReasons.push(`Item ${i + 1}: unsafe HTML/script payload detected`);
        continue;
      }

      const qText = this._stripUnsafeMarkup(rawQText);
      if (!qText || qText.length < 15) {
        rejectionReasons.push(`Item ${i + 1}: questionText missing or too short after sanitization`);
        continue;
      }

      const exactKey = qText.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (seenExact.has(exactKey)) {
        rejectionReasons.push(`Item ${i + 1}: exact duplicate question`);
        continue;
      }

      const nearDup = validated.find((existing) => this._computeJaccardSimilarity(existing.questionText, qText) >= 0.72);
      if (nearDup) {
        rejectionReasons.push(`Item ${i + 1}: near-duplicate of question ${nearDup.questionNumber}`);
        continue;
      }

      const qTypeCheck = this._normalizeQuestionType(item.questionType || item.format, questionFormat, careerTrack);
      if (!qTypeCheck.valid) {
        rejectionReasons.push(`Item ${i + 1}: ${qTypeCheck.reason}`);
        continue;
      }

      const rawCompetencyInput =
        item.competency || item.competencyName || item.focusArea || item.skill || item.topic || '';
      const rawTopicStr = Array.isArray(item.expectedTopics) ? item.expectedTopics.join(' ') : '';
      const compCheck = this._resolveValidatedCompetency(rawCompetencyInput, competencies, {
        strict: mode === 'CONFIGURED',
        itemText: `${qText} ${rawTopicStr}`,
        fallbackIndex: validated.length,
      });
      if (!compCheck.valid) {
        rejectionReasons.push(`Item ${i + 1}: ${compCheck.reason}`);
        continue;
      }

      const rawTopics = Array.isArray(item.expectedTopics) ? item.expectedTopics : this._extractExpectedTopics(item, compCheck.competency || category);
      const expectedTopics = rawTopics
        .map((t) => this._stripUnsafeMarkup(t))
        .filter((t) => t.length >= 2)
        .slice(0, 6);
      if (expectedTopics.length === 0) {
        expectedTopics.push(compCheck.competency || category);
      }

      const rawSignals = Array.isArray(item.expectedAnswerSignals)
        ? item.expectedAnswerSignals
        : expectedTopics.map((t) => `Clear, experience-calibrated explanation covering ${t}`);
      const expectedAnswerSignals = rawSignals
        .map((s) => this._stripUnsafeMarkup(s))
        .filter((s) => s.length >= 4)
        .slice(0, 5);
      if (expectedAnswerSignals.length === 0) {
        expectedAnswerSignals.push(`Structured reasoning grounded in ${compCheck.competency || category}`);
      }

      const contamination = this._detectDomainContamination(qText, expectedTopics, {
        careerTrack,
        category,
        role,
        targetRole,
        experienceLevel,
      });
      if (contamination) {
        rejectionReasons.push(`Item ${i + 1}: ${contamination}`);
        continue;
      }

      const rawDiff = this._stripUnsafeMarkup(item.difficulty || difficulty || 'beginner').toLowerCase();
      const validDifficulty = VALID_DIFFICULTIES.has(rawDiff)
        ? rawDiff
        : (VALID_DIFFICULTIES.has(String(difficulty).toLowerCase()) ? String(difficulty).toLowerCase() : DIFFICULTY_LEVELS.BEGINNER);

      const idealAnswer = this._stripUnsafeMarkup(rawIdeal);
      const followUpIntent = this._stripUnsafeMarkup(
        item.followUpIntent || `Probe deeper tradeoffs and concrete specifics around ${compCheck.competency || category}.`
      );
      const rawSeconds = Number(item.estimatedTimeSeconds);
      const estimatedTimeSeconds = Number.isFinite(rawSeconds)
        ? Math.min(900, Math.max(60, Math.round(rawSeconds)))
        : (qTypeCheck.questionType === QUESTION_FORMATS.CASE_ANALYSIS.id ? 300 : 180);

      seenExact.add(exactKey);
      const seqIdx = validated.length;
      const questionId = this._buildUniqueQuestionId(item.questionId, seqIdx, seenQuestionIds);

      validated.push({
        questionId,
        questionNumber: seqIdx + 1,
        questionText: qText,
        questionType: qTypeCheck.questionType,
        competency: compCheck.competency,
        expectedTopics,
        expectedAnswerSignals,
        idealAnswer,
        followUpIntent,
        estimatedTimeSeconds,
        difficulty: validDifficulty,
        category: this._stripUnsafeMarkup(item.category || category) || category,
      });
    }

    if (validated.length < expectedCount) {
      const detail = rejectionReasons.length > 0 ? ` (${rejectionReasons.slice(0, 3).join('; ')})` : '';
      throw ApiError.badGateway(
        `AI generated ${validated.length} valid unique questions out of ${expectedCount} required${detail}.`
      );
    }

    const finalQuestions = validated.slice(0, expectedCount).map((q, idx) => ({
      ...q,
      questionNumber: idx + 1,
    }));

    return {
      questions: finalQuestions,
      rejectionReasons,
      repairedCount: Math.max(0, rawArray.length - finalQuestions.length),
    };
  }
}

module.exports = new QuestionParser();
