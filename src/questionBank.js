const questions = [
  {
    id: 'fs-1', role: 'fullstack', category: 'technical', level: 'fresher',
    question: 'Walk me through what happens from the moment a user enters a URL in the browser until a page is displayed.',
    expectedKeywords: ['DNS', 'HTTP', 'server', 'request', 'response', 'browser', 'HTML'],
    tip: 'Explain it as a flow: DNS lookup, connection, HTTP request, server response, browser rendering.'
  },
  {
    id: 'fs-2', role: 'fullstack', category: 'technical', level: 'fresher',
    question: 'What is the difference between frontend validation and backend validation? Why do we need both?',
    expectedKeywords: ['frontend', 'backend', 'security', 'user experience', 'validation', 'request'],
    tip: 'Mention that frontend validation improves UX, but backend validation is the security boundary.'
  },
  {
    id: 'fs-3', role: 'fullstack', category: 'technical', level: 'intermediate',
    question: 'How would you design authentication for a full-stack application?',
    expectedKeywords: ['password', 'hash', 'session', 'JWT', 'cookie', 'authorization', 'HTTPS'],
    tip: 'Cover password hashing, login verification, session/JWT storage, protected routes and secure cookies.'
  },
  {
    id: 'fs-4', role: 'fullstack', category: 'technical', level: 'intermediate',
    question: 'Your application feels slow after deployment. How would you find the bottleneck?',
    expectedKeywords: ['network', 'database', 'logs', 'profiling', 'cache', 'API', 'query'],
    tip: 'Separate frontend, network, API and database latency before optimizing anything.'
  },

  {
    id: 'node-1', role: 'node', category: 'technical', level: 'fresher',
    question: 'What is Node.js, and why is it useful for backend development?',
    expectedKeywords: ['JavaScript', 'runtime', 'V8', 'server', 'non-blocking', 'event loop'],
    tip: 'Explain Node.js as a JavaScript runtime and mention its event-driven, non-blocking I/O model.'
  },
  {
    id: 'node-2', role: 'node', category: 'technical', level: 'fresher',
    question: 'Explain the Node.js event loop in simple terms.',
    expectedKeywords: ['event loop', 'call stack', 'callback', 'queue', 'asynchronous', 'non-blocking'],
    tip: 'Use a simple I/O example and explain why Node can handle many waiting operations efficiently.'
  },
  {
    id: 'node-3', role: 'node', category: 'technical', level: 'intermediate',
    question: 'What is middleware in Express, and where have you used it?',
    expectedKeywords: ['request', 'response', 'next', 'authentication', 'logging', 'Express'],
    tip: 'Define the req-res-next flow and give practical examples such as auth, validation and logging.'
  },
  {
    id: 'node-4', role: 'node', category: 'technical', level: 'intermediate',
    question: 'How would you handle errors consistently in an Express application?',
    expectedKeywords: ['error middleware', 'status code', 'try', 'async', 'logging', 'response'],
    tip: 'Discuss centralized error middleware, correct status codes, logging and safe client messages.'
  },
  {
    id: 'node-5', role: 'node', category: 'technical', level: 'intermediate',
    question: 'When would you use async/await instead of Promise chaining?',
    expectedKeywords: ['Promise', 'async', 'await', 'readability', 'error handling', 'try'],
    tip: 'Compare readability and error handling; remember that async/await is built on Promises.'
  },

  {
    id: 'be-1', role: 'backend', category: 'technical', level: 'fresher',
    question: 'What makes an API RESTful?',
    expectedKeywords: ['resource', 'HTTP', 'GET', 'POST', 'status code', 'stateless'],
    tip: 'Talk about resources, HTTP methods, stateless requests, URLs and status codes.'
  },
  {
    id: 'be-2', role: 'backend', category: 'technical', level: 'fresher',
    question: 'What is the difference between SQL and NoSQL databases?',
    expectedKeywords: ['schema', 'relational', 'table', 'document', 'scaling', 'query'],
    tip: 'Explain differences in data model and consistency, then give cases where each is appropriate.'
  },
  {
    id: 'be-3', role: 'backend', category: 'technical', level: 'intermediate',
    question: 'How would you prevent duplicate data when two requests arrive at nearly the same time?',
    expectedKeywords: ['unique constraint', 'transaction', 'database', 'race condition', 'idempotency'],
    tip: 'Prefer database guarantees such as unique constraints and transactions over only checking in application code.'
  },
  {
    id: 'be-4', role: 'backend', category: 'technical', level: 'intermediate',
    question: 'Explain caching and one situation where caching could create incorrect behavior.',
    expectedKeywords: ['cache', 'latency', 'database', 'TTL', 'invalidation', 'stale'],
    tip: 'Mention latency benefits, TTL/invalidation, and the risk of stale data.'
  },

  {
    id: 'fe-1', role: 'frontend', category: 'technical', level: 'fresher',
    question: 'What is the DOM, and how does JavaScript interact with it?',
    expectedKeywords: ['DOM', 'HTML', 'document', 'element', 'event', 'JavaScript'],
    tip: 'Describe the DOM as the browser representation of the document that JavaScript can read and modify.'
  },
  {
    id: 'fe-2', role: 'frontend', category: 'technical', level: 'fresher',
    question: 'What is the difference between localStorage, sessionStorage and cookies?',
    expectedKeywords: ['browser', 'storage', 'cookie', 'session', 'expiry', 'request'],
    tip: 'Compare lifetime, size/use case, and whether the browser sends the data with HTTP requests.'
  },
  {
    id: 'fe-3', role: 'frontend', category: 'technical', level: 'intermediate',
    question: 'How would you make a page feel faster even if the backend API takes time?',
    expectedKeywords: ['loading', 'skeleton', 'cache', 'optimistic', 'lazy', 'pagination'],
    tip: 'Think about perceived performance: skeletons, caching, lazy loading, pagination and optimistic UI.'
  },

  {
    id: 'py-1', role: 'python', category: 'technical', level: 'fresher',
    question: 'What is the difference between a list and a tuple in Python?',
    expectedKeywords: ['list', 'tuple', 'mutable', 'immutable', 'syntax'],
    tip: 'Mention mutability, syntax and a practical reason to choose one over the other.'
  },
  {
    id: 'py-2', role: 'python', category: 'technical', level: 'intermediate',
    question: 'What is a Python decorator, and when would you use one?',
    expectedKeywords: ['function', 'wrapper', 'decorator', 'authentication', 'logging', 'reuse'],
    tip: 'Explain that decorators wrap behavior around a function and give a concrete use case.'
  },

  {
    id: 'hr-1', role: 'any', category: 'behavioral', level: 'all',
    question: 'Tell me about yourself in a way that is relevant to this role.',
    expectedKeywords: ['skills', 'project', 'experience', 'role', 'learning'],
    tip: 'Use present → past → future. Keep the answer role-focused instead of giving your life story.'
  },
  {
    id: 'hr-2', role: 'any', category: 'behavioral', level: 'all',
    question: 'Tell me about a project you are proud of. What exactly did you contribute?',
    expectedKeywords: ['problem', 'contribution', 'technology', 'challenge', 'result'],
    tip: 'Use problem → your responsibility → technical decisions → challenge → result.'
  },
  {
    id: 'hr-3', role: 'any', category: 'behavioral', level: 'all',
    question: 'Describe a time when something you built did not work as expected. What did you do next?',
    expectedKeywords: ['problem', 'debug', 'cause', 'solution', 'learned'],
    tip: 'Show ownership. Explain how you diagnosed the problem, fixed it and what you changed afterward.'
  },
  {
    id: 'hr-4', role: 'any', category: 'behavioral', level: 'all',
    question: 'How do you approach learning a technology you have never used before?',
    expectedKeywords: ['documentation', 'practice', 'project', 'fundamentals', 'feedback'],
    tip: 'Give a repeatable learning process and a real example if possible.'
  },
  {
    id: 'hr-5', role: 'any', category: 'behavioral', level: 'all',
    question: 'Why should we hire you for this role as a fresher?',
    expectedKeywords: ['skills', 'learn', 'project', 'contribute', 'role'],
    tip: 'Avoid generic enthusiasm. Connect your skills, evidence and learning speed to the role.'
  },
  {
    id: 'hr-6', role: 'any', category: 'behavioral', level: 'all',
    question: 'Tell me about a disagreement in a team and how you handled it.',
    expectedKeywords: ['team', 'listen', 'communication', 'decision', 'result'],
    tip: 'Focus on how you handled the disagreement professionally, not on proving the other person wrong.'
  },
  {
    id: 'hr-7', role: 'any', category: 'behavioral', level: 'all',
    question: 'What is one technical skill you are actively improving right now, and how are you improving it?',
    expectedKeywords: ['skill', 'practice', 'project', 'learning', 'progress'],
    tip: 'Choose a real skill and show the concrete routine or project you are using to improve it.'
  },
  {
    id: 'hr-8', role: 'any', category: 'behavioral', level: 'all',
    question: 'You are given a task with unclear requirements. What would you do before starting development?',
    expectedKeywords: ['requirements', 'questions', 'clarify', 'scope', 'confirm'],
    tip: 'Show that you clarify the goal, constraints, expected output and edge cases before writing code.'
  }
];

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getQuestions({ role, level, interviewType, count }) {
  const technical = questions.filter((q) => {
    const roleMatch = q.role === role || q.role === 'fullstack';
    const levelMatch = q.level === level || q.level === 'all' || level === 'intermediate' && q.level === 'fresher';
    return roleMatch && levelMatch && q.category === 'technical';
  });

  const behavioral = questions.filter((q) => q.category === 'behavioral');

  let pool = [];
  if (interviewType === 'technical') pool = technical;
  if (interviewType === 'behavioral') pool = behavioral;
  if (interviewType === 'mixed') {
    const techCount = Math.ceil(count * 0.65);
    pool = [...shuffle(technical).slice(0, techCount), ...shuffle(behavioral).slice(0, count - techCount)];
  }

  if (pool.length < count) {
    const desiredCategory = interviewType === 'behavioral' ? 'behavioral' : 'technical';
    const extras = questions.filter(
      (q) => q.category === desiredCategory && !pool.some((item) => item.id === q.id)
    );
    pool = [...pool, ...shuffle(extras)];
  }

  return shuffle(pool).slice(0, count);
}

module.exports = { getQuestions };
