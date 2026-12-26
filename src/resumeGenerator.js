'use strict';

/**
 * src/resumeGenerator.js
 * Analyzes resume content and generates tailored technical and behavioral questions
 * using Google Gemini 2.5 Flash.
 */

const { getGeminiClient, AiServiceError } = require('./geminiClient');

/**
 * Analyze resume text and generate custom interview questions.
 * @param {string} resumeText
 * @param {number} count (e.g. 3, 5, or 8)
 * @returns {Promise<{ profile: { skills: string[], projects: string[], summary: string }, questions: Array }>}
 */
async function generateResumeInterview(resumeText, count = 5) {
  const ai = getGeminiClient();
  const trimmedResume = String(resumeText || '').slice(0, 10000);

  const prompt = `
You are a Staff Technical Recruiter and Senior Engineering Interviewer.
Analyze the following candidate's resume and generate tailored, high-caliber interview questions specifically interrogating their claimed projects, tools, and technical decisions.

Candidate Resume Text:
"""
${trimmedResume}
"""

Instructions:
1. Extract a concise profile summary, top 6-8 technical skills, and top 2-3 project names.
2. Generate exactly ${count} realistic, challenging interview questions that specifically test:
   - Deep dive into their actual projects (e.g. why they chose specific tools, database trade-offs, how they solved latency, scale, or race conditions).
   - Core technical fundamentals related to the technologies listed on their resume.
   - 1-2 insightful behavioral/ownership questions tied to challenges in their projects.
3. For each question, provide a category ("technical" or "behavioral"), an interviewer coach note ("tip"), and 5-8 expected keywords/concepts the candidate must articulate.

Return a valid JSON object matching EXACTLY this schema:
{
  "profile": {
    "summary": "<1-2 sentence executive summary of candidate>",
    "skills": ["<skill1>", "<skill2>", "<skill3>"],
    "projects": ["<project1>", "<project2>"]
  },
  "questions": [
    {
      "id": "rq_1",
      "category": "technical",
      "question": "<Specific question referencing their project or tech stack>",
      "tip": "<Interviewer advice for answering this question>",
      "expectedKeywords": ["keyword1", "keyword2", "keyword3"]
    }
  ]
}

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
    console.error('Gemini API resume generation failed:', error.message);
    throw new AiServiceError(
      'AI question generation failed. Verify GEMINI_API_KEY and quota, then try again.',
      { statusCode: 502, code: 'GEMINI_REQUEST_FAILED', cause: error }
    );
  }

  let parsed;
  try {
    parsed = JSON.parse(responseText || '');
  } catch (error) {
    console.error('Invalid JSON returned by Gemini resume generator:', error.message);
    throw new AiServiceError(
      'AI question generator returned an invalid response format. Please try again.',
      { statusCode: 502, code: 'GEMINI_INVALID_RESPONSE', cause: error }
    );
  }

  if (!parsed || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
    throw new AiServiceError(
      'AI question generator returned no questions. Please try again with a more detailed resume.',
      { statusCode: 502, code: 'GEMINI_INVALID_RESPONSE' }
    );
  }

  return {
    profile: {
      summary: String(parsed.profile?.summary || '').trim(),
      skills: Array.isArray(parsed.profile?.skills)
        ? parsed.profile.skills.map((s) => String(s || '').trim()).filter(Boolean).slice(0, 8)
        : [],
      projects: Array.isArray(parsed.profile?.projects)
        ? parsed.profile.projects.map((p) => String(p || '').trim()).filter(Boolean).slice(0, 4)
        : []
    },
    questions: parsed.questions.slice(0, count).map((q, idx) => ({
      id: String(q.id || `res_q_${idx + 1}`),
      category: q.category === 'behavioral' ? 'behavioral' : 'technical',
      question: String(q.question || '').trim(),
      tip: String(q.tip || '').trim(),
      expectedKeywords: Array.isArray(q.expectedKeywords)
        ? q.expectedKeywords.map((k) => String(k || '').trim()).filter(Boolean).slice(0, 8)
        : []
    })).filter((q) => q.question.length > 0)
  };
}

module.exports = { generateResumeInterview };
