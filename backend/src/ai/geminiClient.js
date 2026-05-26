const { GoogleGenerativeAI } = require('@google/generative-ai');
const env = require('../../config/env');
const ApiError = require('../../utils/apiError');
const logger = require('../../utils/logger');

const DEFAULT_MODEL = 'gemini-1.5-flash';
const DEEP_MODEL = 'gemini-1.5-pro';
const MAX_RETRIES = 2;

/**
 * GeminiClient — centralized Gemini API wrapper.
 * Handles structured text requests, retries, and error normalization.
 */
class GeminiClient {
  constructor() {
    if (!env.GEMINI_API_KEY) {
      logger.warn('GEMINI_API_KEY not set — AI features will be unavailable in production');
    }

    this.client = new GoogleGenerativeAI(env.GEMINI_API_KEY);
    this.requestOptions = {};

    if (env.GEMINI_API_URL) {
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

  async generateText({ model = DEFAULT_MODEL, prompt, temperature = 0.3, maxOutputTokens = 512, retryCount = 0 }) {
    if (!prompt || typeof prompt !== 'string') {
      throw ApiError.badRequest('AI prompt must be a non-empty string');
    }

    try {
      const modelClient = this.client.getGenerativeModel({ model }, this.requestOptions);
      const request = {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature,
          maxOutputTokens,
        },
      };
      const response = await modelClient.generateContent(request);
      const result = response?.response ?? response;

      const output = typeof result?.text === 'function'
        ? result.text()
        : result?.candidates?.[0]?.content?.parts?.map((part) => part.text).join('') || '';

      if (!output || typeof output !== 'string') {
        throw new Error('Malformed Gemini response');
      }

      return output;
    } catch (error) {
      const statusCode = error.code || error.status || 500;
      const isRetryable = retryCount < MAX_RETRIES && (statusCode === 429 || statusCode >= 500);
      if (isRetryable) {
        logger.warn(`Gemini retry ${retryCount + 1}: ${error.message}`);
        return this.generateText({ model, prompt, temperature, maxOutputTokens, retryCount: retryCount + 1 });
      }

      logger.error(`Gemini request failed: ${error.message}`);
      throw ApiError.internal('AI service is temporarily unavailable. Please try again later.');
    }
  }

  async generateProText({ prompt, temperature = 0.2, maxOutputTokens = 768 }) {
    return this.generateText({ model: DEEP_MODEL, prompt, temperature, maxOutputTokens });
  }
}

module.exports = new GeminiClient();
