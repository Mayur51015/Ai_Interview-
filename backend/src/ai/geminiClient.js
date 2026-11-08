const { GoogleGenerativeAI } = require('@google/generative-ai');
const env = require('../../config/env');
const ApiError = require('../../utils/apiError');
const logger = require('../../utils/logger');

// Updated to Google's current GenAI models with resilient fallback hierarchy
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.8-flash'];
const DEEP_MODEL = 'gemini-3.5-flash';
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

  /**
   * Generates strictly validated JSON from Gemini using native responseMimeType
   */
  async generateJson({ model = DEFAULT_MODEL, prompt, temperature = 0.2, maxOutputTokens = 2048, retryCount = 0 }) {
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
      const rawOutput = typeof result?.text === 'function'
        ? result.text()
        : result?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';

      if (!rawOutput) {
        throw new Error('Empty response from Gemini');
      }

      // Safe JSON parsing with markdown block removal if present
      let cleanJson = rawOutput.trim();
      if (cleanJson.startsWith('```json')) {
        cleanJson = cleanJson.replace(/^```json\s*/, '').replace(/```\s*$/, '').trim();
      } else if (cleanJson.startsWith('```')) {
        cleanJson = cleanJson.replace(/^```\s*/, '').replace(/```\s*$/, '').trim();
      }

      return JSON.parse(cleanJson);
    } catch (error) {
      const statusCode = error.code || error.status || 500;
      const isRetryable = retryCount < MAX_RETRIES && (statusCode === 429 || statusCode >= 500 || error.message?.includes('fetch failed'));
      if (isRetryable) {
        const delayMs = (retryCount + 1) * 800 + Math.floor(Math.random() * 400);
        logger.warn(`Gemini JSON retry ${retryCount + 1} (model: ${effectiveModel}) after ${delayMs}ms: ${error.message}`);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        return this.generateJson({ model, prompt, temperature, maxOutputTokens, retryCount: retryCount + 1 });
      }

      logger.error(`Gemini JSON generation failed: ${error.message}`);
      throw ApiError.internal(`AI service could not process request: ${error.message}`);
    }
  }
}

module.exports = new GeminiClient();
