const { GoogleGenerativeAI } = require('@google/generative-ai');
const env = require('../../config/env');
const ApiError = require('../../utils/apiError');
const logger = require('../../utils/logger');
const { sanitizeString } = require('../../utils/sensitiveDataSanitizer');

// Active Gemini models available on the configured GenAI endpoint
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_MODELS = ['gemini-3.1-flash-lite', 'gemini-3-flash-preview', 'gemini-3.5-flash'];
const DEEP_MODEL = 'gemini-3.5-flash';
const MAX_RETRIES = 3;
const DEFAULT_REQUEST_TIMEOUT_MS = Number(process.env.GEMINI_REQUEST_TIMEOUT_MS) || 16000;

/**
 * GeminiClient — centralized Gemini API wrapper.
 * Handles structured text requests, native JSON generation, retries, and error normalization.
 */
class GeminiClient {
  constructor() {
    if (!env.GEMINI_API_KEY) {
      logger.warn('GEMINI_API_KEY not set — AI features will be unavailable in production');
    }

    this.client = new GoogleGenerativeAI(env.GEMINI_API_KEY);
    // Explicitly target v1beta to ensure support for current Gemini models
    this.requestOptions = { apiVersion: 'v1beta' };

    if (env.GEMINI_API_URL && !env.GEMINI_API_URL.includes('api.generativeai.googleapis.com')) {
      try {
        const parsedUrl = new URL(env.GEMINI_API_URL);
        const pathname = parsedUrl.pathname.replace(/\/+$/, '');
        const versionMatch = pathname.match(/^\/(v\d+\w*)$/);

        if (versionMatch) {
          this.requestOptions.baseUrl = `${parsedUrl.protocol}//${parsedUrl.host}`;
          this.requestOptions.apiVersion = versionMatch[1];
        } else {
          this.requestOptions.baseUrl = env.GEMINI_API_URL;
        }
      } catch (err) {
        logger.warn('Invalid GEMINI_API_URL, falling back to SDK default:', env.GEMINI_API_URL);
      }
    }
  }

  async _withTimeout(promise, timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS) {
    const effectiveTimeout = Number(timeoutMs) > 0 ? Number(timeoutMs) : DEFAULT_REQUEST_TIMEOUT_MS;
    let timer = null;
    try {
      return await Promise.race([
        promise,
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            const timeoutErr = new Error(`Gemini request timed out after ${effectiveTimeout}ms`);
            timeoutErr.name = 'AbortError';
            timeoutErr.code = 'ETIMEDOUT';
            reject(timeoutErr);
          }, effectiveTimeout);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  _classifyGeminiError(error) {
    const statusCode = Number(error?.code || error?.status || error?.statusCode || 500);
    const errMsg = sanitizeString(error?.message || '');
    const lower = errMsg.toLowerCase();
    const isRateLimit =
      statusCode === 429 ||
      lower.includes('429') ||
      lower.includes('quota') ||
      lower.includes('resource_exhausted') ||
      lower.includes('too many requests');
    const isTimeout =
      error?.name === 'AbortError' ||
      error?.code === 'ETIMEDOUT' ||
      statusCode === 504 ||
      lower.includes('timeout') ||
      lower.includes('timed out') ||
      lower.includes('etimedout') ||
      lower.includes('esockettimedout');
    const isTransient =
      isRateLimit ||
      isTimeout ||
      statusCode >= 500 ||
      lower.includes('fetch failed') ||
      lower.includes('econnreset') ||
      lower.includes('eai_again');

    return { statusCode, errMsg, isRateLimit, isTimeout, isTransient };
  }

  _throwNormalizedError(classified, label = 'Gemini request') {
    if (classified.isRateLimit) {
      throw ApiError.tooManyRequests('AI service rate limit reached. Please wait a moment and try again.');
    }
    if (classified.isTimeout) {
      throw ApiError.gatewayTimeout('AI service request timed out. Please try again.');
    }
    logger.error(`${label} failed: ${classified.errMsg}`);
    throw ApiError.serviceUnavailable('AI service is temporarily unavailable. Please try again.');
  }

  _selectModelForAttempt(primaryModel, retryCount) {
    if (retryCount <= 0) return primaryModel;
    const candidates = FALLBACK_MODELS.filter((candidate) => candidate !== primaryModel);
    if (candidates.length === 0) return primaryModel;
    return candidates[(retryCount - 1) % candidates.length];
  }

  async generateText({
    model = DEFAULT_MODEL,
    prompt,
    temperature = 0.3,
    maxOutputTokens = 2048,
    retryCount = 0,
    timeoutCount = 0,
    timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
    maxRetries = MAX_RETRIES,
    onTelemetry = null,
  }) {
    if (!prompt || typeof prompt !== 'string') {
      throw ApiError.badRequest('AI prompt must be a non-empty string');
    }

    const effectiveModel = this._selectModelForAttempt(model, retryCount);
    const attemptStartedAt = Date.now();

    try {
      const modelClient = this.client.getGenerativeModel({ model: effectiveModel }, this.requestOptions);
      const request = {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature,
          maxOutputTokens,
        },
      };
      const response = await this._withTimeout(modelClient.generateContent(request), timeoutMs);
      const result = response?.response ?? response;
      const candidate = result?.candidates?.[0];

      if (candidate?.finishReason === 'SAFETY') {
        throw ApiError.badRequest('The requested prompt triggered AI safety filters. Please refine the role or category.');
      }

      const output = typeof result?.text === 'function'
        ? result.text()
        : candidate?.content?.parts?.map((part) => part.text).join('') || '';

      if (!output || typeof output !== 'string') {
        throw new Error('Malformed Gemini response');
      }

      if (typeof onTelemetry === 'function') {
        onTelemetry({
          modelUsed: effectiveModel,
          requestedModel: model,
          fallbackUsed: effectiveModel !== model,
          attempt: retryCount + 1,
          latencyMs: Date.now() - attemptStartedAt,
        });
      }

      return output;
    } catch (error) {
      if (error instanceof ApiError) throw error;

      const classified = this._classifyGeminiError(error);
      const effectiveMaxRetries = Number.isInteger(maxRetries) ? maxRetries : MAX_RETRIES;

      if (this._canRetryTransient(retryCount, effectiveMaxRetries, classified, timeoutCount)) {
        const delayMs = (retryCount + 1) * 800 + Math.floor(Math.random() * 400);
        logger.warn(`Gemini retry ${retryCount + 1} (model: ${effectiveModel}) after ${delayMs}ms: ${classified.errMsg}`);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        return this.generateText({
          model,
          prompt,
          temperature,
          maxOutputTokens,
          retryCount: retryCount + 1,
          timeoutCount: classified.isTimeout ? timeoutCount + 1 : timeoutCount,
          timeoutMs,
          maxRetries: effectiveMaxRetries,
          onTelemetry,
        });
      }

      this._throwNormalizedError(classified, 'Gemini text generation');
    }
  }

  _canRetryTransient(retryCount, effectiveMaxRetries, classified, timeoutCount = 0) {
    if (!classified?.isTransient) return false;
    if (retryCount >= effectiveMaxRetries) return false;
    // Allow at most 1 retry after a stalled socket timeout regardless of prior fast 503 retries
    if (classified.isTimeout && timeoutCount >= 1) return false;
    return true;
  }

  async generateProText({ prompt, temperature = 0.2, maxOutputTokens = 4096 }) {
    return this.generateText({ model: DEEP_MODEL, prompt, temperature, maxOutputTokens });
  }

  /**
   * Generates strictly validated JSON from Gemini using native responseMimeType
   */
  async generateJson({
    model = DEFAULT_MODEL,
    prompt,
    temperature = 0.2,
    maxOutputTokens = 4096,
    retryCount = 0,
    timeoutCount = 0,
    timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
    maxRetries = 2,
    strictJson = false,
    onTelemetry = null,
    attemptsHistory = [],
  }) {
    if (!prompt || typeof prompt !== 'string') {
      throw ApiError.badRequest('AI prompt must be a non-empty string');
    }

    // Cycle through fallback models if previous model failed
    const effectiveModel = this._selectModelForAttempt(model, retryCount);
    const attemptStartedAt = Date.now();
    const currentAttempts = Array.isArray(attemptsHistory) ? [...attemptsHistory] : [];

    try {
      const modelClient = this.client.getGenerativeModel({ model: effectiveModel }, this.requestOptions);
      const request = {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature,
          maxOutputTokens,
          responseMimeType: 'application/json',
        },
      };

      const response = await this._withTimeout(modelClient.generateContent(request), timeoutMs);
      const result = response?.response ?? response;
      const candidate = result?.candidates?.[0];

      if (candidate?.finishReason === 'SAFETY') {
        throw ApiError.badRequest('The requested prompt triggered AI safety filters. Please refine the role or category.');
      }

      if (candidate?.finishReason === 'MAX_TOKENS') {
        logger.warn('Gemini output reached maxOutputTokens (possible truncation)');
      }

      const rawOutput = typeof result?.text === 'function'
        ? result.text()
        : candidate?.content?.parts?.map((p) => p.text).join('') || '';

      if (!rawOutput || !rawOutput.trim()) {
        throw new Error('Empty response from Gemini');
      }

      // Safe JSON parsing with markdown block removal if present
      let cleanJson = rawOutput.trim();
      if (cleanJson.startsWith('```json')) {
        cleanJson = cleanJson.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
      } else if (cleanJson.startsWith('```')) {
        cleanJson = cleanJson.replace(/^```\s*/, '').replace(/```\s*$/, '').trim();
      }

      currentAttempts.push({
        model: effectiveModel,
        attempt: retryCount + 1,
        latencyMs: Date.now() - attemptStartedAt,
        status: 'SUCCESS',
      });

      const emitTelemetry = () => {
        if (typeof onTelemetry === 'function') {
          onTelemetry({
            modelUsed: effectiveModel,
            requestedModel: model,
            fallbackUsed: effectiveModel !== model,
            attempt: retryCount + 1,
            latencyMs: Date.now() - attemptStartedAt,
            attempts: currentAttempts,
          });
        }
      };

      try {
        const parsed = JSON.parse(cleanJson);
        emitTelemetry();
        return parsed;
      } catch (parseErr) {
        // Attempt truncation repair on the string
        const repaired = this._attemptJsonRepair(cleanJson);
        if (repaired !== null) {
          logger.warn('Successfully repaired truncated JSON from Gemini');
          emitTelemetry();
          return repaired;
        }
        if (strictJson) {
          throw ApiError.badGateway('AI model returned malformed JSON output');
        }
        // Return cleanJson so downstream specialized parsers can inspect it
        emitTelemetry();
        return cleanJson;
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;

      const classified = this._classifyGeminiError(error);
      currentAttempts.push({
        model: effectiveModel,
        attempt: retryCount + 1,
        latencyMs: Date.now() - attemptStartedAt,
        status: 'FAILED',
        error: classified.errMsg,
      });

      const effectiveMaxRetries = Number.isInteger(maxRetries) ? maxRetries : 2;

      if (this._canRetryTransient(retryCount, effectiveMaxRetries, classified, timeoutCount)) {
        const delayMs = Math.min(3000, (retryCount + 1) * 750 + Math.floor(Math.random() * 300));
        logger.warn(`Gemini JSON retry ${retryCount + 1} (model: ${effectiveModel}) after ${delayMs}ms: ${classified.errMsg}`);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        return this.generateJson({
          model,
          prompt,
          temperature,
          maxOutputTokens,
          retryCount: retryCount + 1,
          timeoutCount: classified.isTimeout ? timeoutCount + 1 : timeoutCount,
          timeoutMs,
          maxRetries: effectiveMaxRetries,
          strictJson,
          onTelemetry,
          attemptsHistory: currentAttempts,
        });
      }

      this._throwNormalizedError(classified, 'Gemini JSON generation');
    }
  }

  /**
   * Internal helper to attempt repair of truncated JSON (arrays or objects)
   */
  _attemptJsonRepair(text) {
    if (!text || typeof text !== 'string') return null;
    const trimmed = text.trim();

    // Array repair
    const arrayStart = trimmed.indexOf('[');
    if (arrayStart !== -1) {
      let searchIndex = trimmed.lastIndexOf('}');
      while (searchIndex > arrayStart) {
        const candidate = trimmed.substring(arrayStart, searchIndex + 1).trim() + ']';
        try {
          const parsed = JSON.parse(candidate);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        } catch (e) {
          searchIndex = trimmed.lastIndexOf('}', searchIndex - 1);
        }
      }
    }

    // Object repair
    const objStart = trimmed.indexOf('{');
    if (objStart !== -1) {
      let searchIndex = trimmed.lastIndexOf('}');
      while (searchIndex > objStart) {
        const candidate = trimmed.substring(objStart, searchIndex + 1).trim();
        try {
          const parsed = JSON.parse(candidate);
          if (parsed && typeof parsed === 'object') return parsed;
        } catch (e) {
          searchIndex = trimmed.lastIndexOf('}', searchIndex - 1);
        }
      }
    }

    return null;
  }
}

module.exports = new GeminiClient();
