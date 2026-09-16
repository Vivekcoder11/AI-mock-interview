const { GoogleGenAI } = require('@google/genai');

let ai;
try {
  ai = new GoogleGenAI({});
} catch (e) {
  console.warn("Could not initialize GoogleGenAI. Is GEMINI_API_KEY set?");
}

async function evaluateAnswer(question, answer) {
  if (!process.env.GEMINI_API_KEY || !ai) {
    console.warn("No GEMINI_API_KEY found, returning dummy evaluation.");
    return {
      score: 50,
      verdict: 'Developing',
      breakdown: { relevanceAndDepth: 20, completeness: 10, structure: 10, clarity: 10 },
      matchedKeywords: [],
      missingKeywords: [],
      strengths: ['LLM evaluation disabled (No API key)'],
      improvements: ['Add GEMINI_API_KEY to .env to enable real evaluation'],
      tip: question.tip
    };
  }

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

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      }
    });

    const result = JSON.parse(response.text);
    result.tip = question.tip; // Add the tip back in since the UI expects it
    return result;
  } catch (error) {
    console.error('Error calling Gemini API:', error);
    return {
      score: 0,
      verdict: 'Error',
      breakdown: { relevanceAndDepth: 0, completeness: 0, structure: 0, clarity: 0 },
      matchedKeywords: [],
      missingKeywords: [],
      strengths: [],
      improvements: ['The AI evaluation service failed. Please try again later.'],
      tip: question.tip
    };
  }
}

module.exports = { evaluateAnswer };
