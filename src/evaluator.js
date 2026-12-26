'use strict';

const { getGeminiClient, AiServiceError } = require('./geminiClient');

const ALLOWED_VERDICTS = ['Strong answer', 'Good foundation', 'Developing', 'Needs work'];

function clampScore(value, max) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.max(0, Math.min(max, Math.round(num)));
}

function deriveVerdict(score) {
  if (score >= 80) return 'Strong answer';
  if (score >= 65) return 'Good foundation';
  if (score >= 50) return 'Developing';
  return 'Needs work';
}

function normalizeStringArray(value, limit) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => String(item || '').trim())
    .filter(Boolean)
    .slice(0, limit);
}

async function evaluateAnswer(question, answer) {
  const ai = getGeminiClient();

  const prompt = `
You are an expert technical interviewer evaluating a candidate's answer.
Question: "${question.question}"
Category: "${question.category}"
Expected Keywords/Concepts: ${question.expectedKeywords ? question.expectedKeywords.join(', ') : 'None'}
Candidate's Answer: "${answer}"

Please evaluate this answer and return a JSON object with EXACTLY this structure:
{
  "score": <Number 0-100>,
  "verdict": "<String: 'Strong answer', 'Good foundation', 'Developing', or 'Needs work'>",
  "breakdown": {
    "relevanceAndDepth": <Number 0-45>,
    "completeness": <Number 0-25>,
    "structure": <Number 0-15>,
    "clarity": <Number 0-15>
  },
  "matchedKeywords": [<Array of strings from expected keywords that the candidate actually used or implied>],
  "missingKeywords": [<Array of up to 5 strings from expected keywords that the candidate missed>],
  "strengths": [<Array of up to 2 string sentences praising what was good>],
  "improvements": [<Array of up to 3 string sentences suggesting how to improve>]
}

Make sure the "score" is exactly the sum of the breakdown numbers.
Ensure the response is valid JSON and nothing else.
`;

  let responseText;
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json'
      }
    });
    responseText = response?.text;
  } catch (error) {
    console.error('Gemini API evaluation request failed:', error.message);
    throw new AiServiceError(
      'AI evaluation service failed to process your answer. Verify GEMINI_API_KEY and quota, then try again.',
      { statusCode: 502, code: 'GEMINI_REQUEST_FAILED', cause: error }
    );
  }

  let parsed;
  try {
    parsed = JSON.parse(responseText || '');
  } catch (error) {
    console.error('Invalid JSON returned by Gemini evaluation:', error.message);
    throw new AiServiceError(
      'AI evaluation returned an invalid response format. Please try submitting your answer again.',
      { statusCode: 502, code: 'GEMINI_INVALID_RESPONSE', cause: error }
    );
  }

  if (!parsed || typeof parsed !== 'object' || !parsed.breakdown || typeof parsed.breakdown !== 'object') {
    throw new AiServiceError(
      'AI evaluation returned an incomplete rubric response. Please try again.',
      { statusCode: 502, code: 'GEMINI_INVALID_RESPONSE' }
    );
  }

  const breakdown = {
    relevanceAndDepth: clampScore(parsed.breakdown.relevanceAndDepth, 45),
    completeness: clampScore(parsed.breakdown.completeness, 25),
    structure: clampScore(parsed.breakdown.structure, 15),
    clarity: clampScore(parsed.breakdown.clarity, 15)
  };
  const score =
    breakdown.relevanceAndDepth +
    breakdown.completeness +
    breakdown.structure +
    breakdown.clarity;

  const verdict = ALLOWED_VERDICTS.includes(parsed.verdict)
    ? parsed.verdict
    : deriveVerdict(score);

  return {
    score,
    verdict,
    breakdown,
    matchedKeywords: normalizeStringArray(parsed.matchedKeywords, 15),
    missingKeywords: normalizeStringArray(parsed.missingKeywords, 5),
    strengths: normalizeStringArray(parsed.strengths, 2),
    improvements: normalizeStringArray(parsed.improvements, 3),
    tip: question.tip
  };
}

module.exports = { evaluateAnswer };
