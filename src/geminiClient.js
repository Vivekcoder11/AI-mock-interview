'use strict';

/**
 * src/geminiClient.js
 * Lazy, serverless-safe Google Gemini client factory.
 * Avoids instantiating GoogleGenAI at module load time so missing API keys
 * do not emit startup warnings or crash unrelated routes.
 */

const { GoogleGenAI } = require('@google/genai');

class AiServiceError extends Error {
  constructor(message, { statusCode = 502, code = 'GEMINI_REQUEST_FAILED', cause = null } = {}) {
    super(message);
    this.name = 'AiServiceError';
    this.statusCode = statusCode;
    this.code = code;
    if (cause) this.cause = cause;
  }
}

const PLACEHOLDER_PATTERNS = [
  /^your[_-]/i,
  /^replace[_-]/i,
  /^<.*>$/,
  /gemini[_-]?api[_-]?key/i
];

let _cachedClient = null;
let _cachedKey = null;

function getRawApiKey() {
  return String(process.env.GEMINI_API_KEY || '').trim();
}

function isGeminiConfigured() {
  const apiKey = getRawApiKey();
  if (!apiKey) return false;
  if (PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(apiKey))) return false;
  return apiKey.length >= 20;
}

function getGeminiClient() {
  if (!isGeminiConfigured()) {
    throw new AiServiceError(
      'AI service is not configured: GEMINI_API_KEY is missing or still set to a placeholder value. Configure a valid Gemini API key in your environment variables.',
      { statusCode: 503, code: 'GEMINI_NOT_CONFIGURED' }
    );
  }

  const apiKey = getRawApiKey();
  if (!_cachedClient || _cachedKey !== apiKey) {
    _cachedClient = new GoogleGenAI({ apiKey });
    _cachedKey = apiKey;
  }

  return _cachedClient;
}

module.exports = {
  AiServiceError,
  isGeminiConfigured,
  getGeminiClient
};
