'use strict';

/**
 * src/resumeGenerator.js
 * Analyzes resume content and generates tailored technical and behavioral questions
 * using Google Gemini 2.5 Flash, with intelligent heuristic fallback.
 */

const { GoogleGenAI } = require('@google/genai');

let ai;
try {
  ai = new GoogleGenAI({});
} catch (e) {
  console.warn('Could not initialize GoogleGenAI in resumeGenerator.');
}

/**
 * Heuristic fallback question generator when Gemini API key is not configured or unavailable.
 */
function generateFallbackQuestions(resumeText, count = 5) {
  const commonTech = [
    'React', 'Node.js', 'Express', 'JavaScript', 'TypeScript', 'Python', 'Java',
    'MongoDB', 'PostgreSQL', 'MySQL', 'Redis', 'Docker', 'Kubernetes', 'AWS',
    'GraphQL', 'Next.js', 'Tailwind', 'Git', 'REST API', 'System Design'
  ];

  const detectedSkills = commonTech.filter(tech =>
    new RegExp(`\\b${tech.replace('.', '\\.')}\\b`, 'i').test(resumeText)
  );

  const finalSkills = detectedSkills.length >= 3
    ? detectedSkills
    : ['Full Stack Development', 'RESTful APIs', 'Database Architecture', 'System Design'];

  const candidateProjects = [];
  const lines = resumeText.split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (/project|application|platform|system|portal/i.test(trimmed) && trimmed.length > 10 && trimmed.length < 60) {
      candidateProjects.push(trimmed.replace(/^[-•*#\d.]+\s*/, ''));
      if (candidateProjects.length >= 2) break;
    }
  }
  if (candidateProjects.length === 0) {
    candidateProjects.push('Primary Full Stack Application', 'Scalable Backend API');
  }

  const baseQuestions = [
    {
      id: 'res_q_1',
      category: 'technical',
      question: `In your project "${candidateProjects[0]}", can you walk me through your end-to-end architecture, specifically how data moves from client request to database persistence?`,
      tip: 'Highlight controllers, middleware, data validation, database indexing, and error handling.',
      expectedKeywords: ['architecture', 'middleware', 'database', 'schema', 'indexing', 'state management']
    },
    {
      id: 'res_q_2',
      category: 'technical',
      question: `You list ${finalSkills.slice(0, 3).join(' and ')} on your resume. What was the most challenging technical bug or bottleneck you encountered while building your projects, and how did you resolve it?`,
      tip: 'Use the STAR framework: Situation, Task, Action taken, and measurable Result.',
      expectedKeywords: ['debugging', 'profiling', 'latency', 'root cause', 'optimization', 'trade-offs']
    },
    {
      id: 'res_q_3',
      category: 'technical',
      question: `How did you approach database modeling and query performance in ${candidateProjects[0]}? Did you consider indexing strategies or caching?`,
      tip: 'Discuss relational vs NoSQL trade-offs, query indexing, and caching layers like Redis.',
      expectedKeywords: ['indexing', 'schema design', 'transactions', 'caching', 'NoSQL', 'ACID']
    },
    {
      id: 'res_q_4',
      category: 'behavioral',
      question: 'Describe a situation during your projects where you had to make a difficult architectural trade-off or adopt a new framework under tight deadlines.',
      tip: 'Explain how you evaluated alternatives, read documentation, and delivered with code quality.',
      expectedKeywords: ['trade-off', 'prioritization', 'documentation', 'ownership', 'prototyping']
    },
    {
      id: 'res_q_5',
      category: 'technical',
      question: `If ${candidateProjects[0]} experienced a sudden 100x traffic spike tomorrow, what would be the first point of failure, and how would you scale it?`,
      tip: 'Address horizontal scaling, connection pooling, caching, rate limiting, and database read replicas.',
      expectedKeywords: ['load balancing', 'horizontal scaling', 'caching', 'Redis', 'connection pooling', 'rate limiting']
    }
  ];

  return {
    profile: {
      summary: `Candidate with demonstrated experience in ${finalSkills.slice(0, 4).join(', ')}.`,
      skills: finalSkills.slice(0, 8),
      projects: candidateProjects
    },
    questions: baseQuestions.slice(0, count)
  };
}

/**
 * Analyze resume text and generate custom interview questions.
 * @param {string} resumeText
 * @param {number} count (e.g. 3, 5, or 8)
 * @returns {Promise<{ profile: { skills: string[], projects: string[], summary: string }, questions: Array }>}
 */
async function generateResumeInterview(resumeText, count = 5) {
  const trimmedResume = resumeText.slice(0, 10000);

  const hasValidKey = process.env.GEMINI_API_KEY &&
                      process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here' &&
                      process.env.GEMINI_API_KEY.length > 20;

  if (!hasValidKey || !ai) {
    console.log('Using tailored heuristic resume generator (no Gemini API key set).');
    return generateFallbackQuestions(trimmedResume, count);
  }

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

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json'
      }
    });

    const parsed = JSON.parse(response.text);
    parsed.questions = (parsed.questions || []).map((q, idx) => ({
      ...q,
      id: q.id || `res_q_${idx + 1}`
    }));

    return parsed;
  } catch (error) {
    console.warn('Gemini API call failed, using intelligent heuristic fallback:', error.message);
    return generateFallbackQuestions(trimmedResume, count);
  }
}

module.exports = { generateResumeInterview };
