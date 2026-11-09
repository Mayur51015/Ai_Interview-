const { GoogleGenerativeAI } = require('@google/generative-ai');
const env = require('../../config/env');
const ApiError = require('../../utils/apiError');
const logger = require('../../utils/logger');

// Updated to Google's current active GenAI models
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_MODELS = ['gemini-3.5-flash-lite'];
const DEEP_MODEL = 'gemini-3.5-flash-lite';
const MAX_RETRIES = 3;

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

  async generateText({ model = DEFAULT_MODEL, prompt, temperature = 0.3, maxOutputTokens = 2048, retryCount = 0 }) {
    if (!prompt || typeof prompt !== 'string') {
      throw ApiError.badRequest('AI prompt must be a non-empty string');
    }

    const effectiveModel = retryCount > 0 && FALLBACK_MODELS[retryCount % FALLBACK_MODELS.length]
      ? FALLBACK_MODELS[retryCount % FALLBACK_MODELS.length]
      : model;

    try {
      const modelClient = this.client.getGenerativeModel({ model: effectiveModel }, this.requestOptions);
      const request = {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature,
          maxOutputTokens,
        },
      };
      const response = await modelClient.generateContent(request);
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

      return output;
    } catch (error) {
      if (error instanceof ApiError) throw error;

      const statusCode = error.code || error.status || 500;
      const errMsg = error.message || '';
      const isRateLimit = statusCode === 429 || errMsg.includes('429') || errMsg.includes('quota') || errMsg.includes('RESOURCE_EXHAUSTED');
      const isTimeout = error.name === 'AbortError' || errMsg.includes('timeout') || errMsg.includes('ETIMEDOUT') || errMsg.includes('ESOCKETTIMEDOUT');
      const isRetryable = retryCount < MAX_RETRIES && (isRateLimit || statusCode >= 500 || errMsg.includes('fetch failed'));

      if (isRetryable) {
        const delayMs = (retryCount + 1) * 800 + Math.floor(Math.random() * 400);
        logger.warn(`Gemini retry ${retryCount + 1} (model: ${effectiveModel}) after ${delayMs}ms: ${error.message}`);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        return this.generateText({ model, prompt, temperature, maxOutputTokens, retryCount: retryCount + 1 });
      }

      if (isRateLimit) {
        throw ApiError.tooManyRequests('AI service rate limit reached. Please wait a moment and try again.');
      }

      if (isTimeout) {
        throw ApiError.gatewayTimeout('AI service request timed out. Please try again.');
      }

      logger.error(`Gemini request failed: ${error.message}`);
      throw ApiError.internal('AI service is temporarily unavailable. Please try again later.');
    }
  }

  async generateProText({ prompt, temperature = 0.2, maxOutputTokens = 4096 }) {
    return this.generateText({ model: DEEP_MODEL, prompt, temperature, maxOutputTokens });
  }

  /**
   * Generates strictly validated JSON from Gemini using native responseMimeType
   */
  async generateJson({ model = DEFAULT_MODEL, prompt, temperature = 0.2, maxOutputTokens = 4096, retryCount = 0 }) {
    if (!prompt || typeof prompt !== 'string') {
      throw ApiError.badRequest('AI prompt must be a non-empty string');
    }

    // Cycle through fallback models if previous model failed
    const effectiveModel = retryCount > 0 && FALLBACK_MODELS[retryCount % FALLBACK_MODELS.length]
      ? FALLBACK_MODELS[retryCount % FALLBACK_MODELS.length]
      : model;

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

      const response = await modelClient.generateContent(request);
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

      try {
        return JSON.parse(cleanJson);
      } catch (parseErr) {
        // Attempt truncation repair on the string
        const repaired = this._attemptJsonRepair(cleanJson);
        if (repaired !== null) {
          logger.warn('Successfully repaired truncated JSON from Gemini');
          return repaired;
        }
        // If repair wasn't possible here, return cleanJson so downstream specialized parsers can inspect it
        return cleanJson;
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;

      const statusCode = error.code || error.status || 500;
      const errMsg = error.message || '';
      const isRateLimit = statusCode === 429 || errMsg.includes('429') || errMsg.includes('quota') || errMsg.includes('RESOURCE_EXHAUSTED');
      const isTimeout = error.name === 'AbortError' || errMsg.includes('timeout') || errMsg.includes('ETIMEDOUT') || errMsg.includes('ESOCKETTIMEDOUT');
      const isRetryable = retryCount < MAX_RETRIES && (isRateLimit || statusCode >= 500 || errMsg.includes('fetch failed'));

      if (isRetryable) {
        const delayMs = (retryCount + 1) * 800 + Math.floor(Math.random() * 400);
        logger.warn(`Gemini JSON retry ${retryCount + 1} (model: ${effectiveModel}) after ${delayMs}ms: ${error.message}`);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        return this.generateJson({ model, prompt, temperature, maxOutputTokens, retryCount: retryCount + 1 });
      }

      if (isRateLimit) {
        throw ApiError.tooManyRequests('AI service rate limit reached. Please wait a moment and try again.');
      }

      if (isTimeout) {
        throw ApiError.gatewayTimeout('AI service request timed out. Please try again.');
      }

      logger.error(`Gemini JSON generation failed: ${error.message}`);
      throw ApiError.internal(`AI service could not process request: ${error.message}`);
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
