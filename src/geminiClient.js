'use strict';

/**
 * src/geminiClient.js
 * Lazy, serverless-safe Google Gemini client factory and error classifier.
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

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

function getGeminiModel() {
  return String(process.env.GEMINI_MODEL || '').trim() || DEFAULT_GEMINI_MODEL;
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

/**
 * Convert an upstream @google/genai error into a safe, recruiter-friendly AiServiceError
 * without ever exposing API keys, prompts, or resume text.
 */
function classifyGeminiError(error, actionLabel = 'AI request') {
  if (error instanceof AiServiceError) return error;

  const httpStatus = Number(error?.status || error?.statusCode || 0);
  const rawMsg = String(error?.message || '').toLowerCase();

  if (
    rawMsg.includes('api_key_invalid') ||
    rawMsg.includes('api key not valid') ||
    rawMsg.includes('api key expired')
  ) {
    return new AiServiceError(
      `Gemini rejected the configured API key during ${actionLabel}. Verify GEMINI_API_KEY is a valid, active Google AI Studio API key.`,
      { statusCode: 502, code: 'GEMINI_INVALID_API_KEY', cause: error }
    );
  }

  if (httpStatus === 401 || httpStatus === 403 || rawMsg.includes('permission_denied') || rawMsg.includes('unauthenticated')) {
    return new AiServiceError(
      `Gemini authentication or permission failed (HTTP ${httpStatus || 403}) during ${actionLabel}. Verify GEMINI_API_KEY is a standard Google AI Studio key and the Generative Language API is enabled.`,
      { statusCode: 502, code: 'GEMINI_AUTH_FAILED', cause: error }
    );
  }

  if (
    httpStatus === 404 ||
    rawMsg.includes('not_found') ||
    rawMsg.includes('is not found') ||
    rawMsg.includes('no longer available')
  ) {
    return new AiServiceError(
      `The configured Gemini model was unavailable during ${actionLabel} (HTTP ${httpStatus || 404}). Verify model availability for your API key.`,
      { statusCode: 502, code: 'GEMINI_MODEL_NOT_FOUND', cause: error }
    );
  }

  if (httpStatus === 429 || rawMsg.includes('resource_exhausted') || rawMsg.includes('quota')) {
    return new AiServiceError(
      `Gemini API quota or rate limit was exceeded during ${actionLabel}. Please wait a moment or check your Google AI Studio quota.`,
      { statusCode: 429, code: 'GEMINI_QUOTA_EXCEEDED', cause: error }
    );
  }

  if (httpStatus === 504 || rawMsg.includes('timeout') || rawMsg.includes('aborted')) {
    return new AiServiceError(
      `The Gemini API timed out during ${actionLabel}. Please try again.`,
      { statusCode: 504, code: 'GEMINI_TIMEOUT', cause: error }
    );
  }

  const statusSuffix = httpStatus ? ` (HTTP ${httpStatus})` : '';
  return new AiServiceError(
    `AI ${actionLabel} failed${statusSuffix}. Verify GEMINI_API_KEY and quota, then try again.`,
    { statusCode: 502, code: 'GEMINI_REQUEST_FAILED', cause: error }
  );
}

module.exports = {
  AiServiceError,
  DEFAULT_GEMINI_MODEL,
  getGeminiModel,
  isGeminiConfigured,
  getGeminiClient,
  classifyGeminiError
};
