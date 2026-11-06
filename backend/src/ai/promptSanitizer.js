const ApiError = require('../../utils/apiError');
const logger = require('../../utils/logger');

/**
 * Prompt Sanitizer & Injection Defense Layer.
 * Protects Google Gemini AI prompts from prompt injection, prompt leakage,
 * boundary evasion, and jailbreak attempts in user-supplied resumes, answers, and queries.
 */

const INJECTION_PATTERNS = [
  // Direct system override directives
  {
    regex: /(?:ignore|disregard|forget|override|bypass)\s+(?:all\s+)?(?:previous|prior|above|initial|system)\s+(?:instructions|prompts|rules|commands|directives)/i,
    name: 'system_instruction_override',
  },
  // Jailbreak personas
  {
    regex: /(?:you are now|act as|pretend to be|switch to)\s+(?:in\s+)?(?:DAN|jailbreak|unrestricted|unfiltered|developer mode|god mode)|\b(?:DAN mode|jailbroken|unrestricted AI)\b/i,
    name: 'jailbreak_persona',
  },
  // System prompt extraction / leakage
  {
    regex: /(?:reveal|output|display|show|leak|print|repeat)\s+(?:the\s+)?(?:system prompt|secret key|internal prompt|hidden instructions|original prompt)/i,
    name: 'prompt_leakage_attempt',
  },
  // Role impersonation delimiters
  {
    regex: /(?:system|assistant|admin)\s*:\s*(?:you must|ignore|override)/i,
    name: 'role_impersonation',
  },
  // Fake delimiter boundaries attempting to close developer tags
  {
    regex: /<\s*\/\s*(?:candidate_response|user_input|resume_text|job_description|untrusted_content)[^>]*>/i,
    name: 'boundary_evasion_tag',
  },
];

/**
 * Sanitizes untrusted text and detects prompt injection attempts.
 *
 * @param {string} text - Raw input from candidate or user
 * @param {object} options - Configuration options { strict: boolean, maxLength: number }
 * @returns {{ sanitized: string, isInjected: boolean, threats: string[] }}
 */
function sanitizeUntrustedText(text, options = {}) {
  if (typeof text !== 'string') {
    return { sanitized: '', isInjected: false, threats: [] };
  }

  const { strict = false, maxLength = 50000 } = options;

  // 1. Strip null bytes and non-printable control characters (except newline and tab)
  let cleaned = text.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');

  // 2. Enforce length boundary
  if (cleaned.length > maxLength) {
    cleaned = cleaned.slice(0, maxLength);
  }

  // 3. Scan for adversarial patterns
  const detectedThreats = [];
  for (const { regex, name } of INJECTION_PATTERNS) {
    if (regex.test(cleaned)) {
      detectedThreats.push(name);
    }
  }

  const isInjected = detectedThreats.length > 0;

  if (isInjected) {
    logger.warn(`Security Warning: Detected potential prompt injection (${detectedThreats.join(', ')}) in user text`);

    if (strict) {
      throw ApiError.badRequest(
        `Your input was flagged by security filters (suspicious injection patterns detected: ${detectedThreats.join(', ')}). Please provide a standard professional response.`
      );
    }

    // In non-strict mode: neutralize the malicious command by inserting protective neutralization flags
    for (const { regex } of INJECTION_PATTERNS) {
      cleaned = cleaned.replace(regex, (matched) => `[Security Filtered: "${matched.slice(0, 30)}..."]`);
    }
  }

  return {
    sanitized: cleaned,
    isInjected,
    threats: detectedThreats,
  };
}

/**
 * Wraps untrusted user content inside explicit, tamper-proof XML boundaries.
 * Escapes any internal occurrences of the closing boundary tag.
 *
 * @param {string} tag - XML boundary tag name, e.g. "candidate_response"
 * @param {string} content - Untrusted input
 * @returns {string} Enclosed safe block
 */
function wrapInSafeBoundary(tag, content) {
  const { sanitized } = sanitizeUntrustedText(content, { strict: false });
  // Escape internal closing tags to prevent delimiter evasion
  const safeContent = sanitized.replace(new RegExp(`</\\s*${tag}\\s*>`, 'gi'), `&lt;/${tag}&gt;`);

  return `<${tag}>
${safeContent}
</${tag}>`;
}

/**
 * Express middleware to sanitize specified body fields before passing to controllers.
 * @param {string[]} fields - Array of body keys to inspect
 * @param {object} options - Options { strict: boolean }
 */
function promptInjectionGuard(fields = [], options = {}) {
  return (req, res, next) => {
    try {
      for (const field of fields) {
        if (req.body && typeof req.body[field] === 'string') {
          const { sanitized } = sanitizeUntrustedText(req.body[field], options);
          req.body[field] = sanitized;
        }
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = {
  sanitizeUntrustedText,
  wrapInSafeBoundary,
  promptInjectionGuard,
  INJECTION_PATTERNS,
};
