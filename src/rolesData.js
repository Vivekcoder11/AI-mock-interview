/**
 * Roles Data Registry
 * Professional metadata for all technical and behavioral tracks
 * supported by the AI Mock Interview Platform.
 */

const roles = [
  {
    id: 'fullstack',
    title: 'Full Stack Engineer',
    shortTitle: 'Full Stack',
    category: 'Web & Full Stack',
    categoryId: 'web',
    icon: '🌐',
    badge: 'End-to-End',
    color: '#2563eb',
    accentBg: 'rgba(37, 99, 235, 0.08)',
    borderColor: 'rgba(37, 99, 235, 0.25)',
    description: 'Master full request-response lifecycles, frontend client performance, secure RESTful APIs, and database transactions.',
    skills: ['React / Frontend', 'Node.js APIs', 'SQL / NoSQL', 'System Flow', 'Auth & Security'],
    aiFocus: 'Evaluates architectural clarity, security boundaries (CORS/auth), and client-to-server data handling.',
    levels: ['Fresher', 'Intermediate'],
    questionCount: 6,
    featured: true
  },
  {
    id: 'frontend',
    title: 'Frontend Engineer',
    shortTitle: 'Frontend Dev',
    category: 'Web & Full Stack',
    categoryId: 'web',
    icon: '🎨',
    badge: 'UI & Performance',
    color: '#0ea5e9',
    accentBg: 'rgba(14, 165, 233, 0.08)',
    borderColor: 'rgba(14, 165, 233, 0.25)',
    description: 'Deep dive into DOM manipulation, browser rendering pipeline, CSS specificity, client storage, and perceived performance.',
    skills: ['DOM & Events', 'CSS Architecture', 'Browser Storage', 'Perceived Perf', 'Event Delegation'],
    aiFocus: 'Tests browser mechanics, client-side lifecycle, accessibility considerations, and UI responsiveness.',
    levels: ['Fresher', 'Intermediate'],
    questionCount: 5,
    featured: false
  },
  {
    id: 'react',
    title: 'React Specialist',
    shortTitle: 'React Dev',
    category: 'Web & Full Stack',
    categoryId: 'web',
    icon: '⚛️',
    badge: 'Component State',
    color: '#06b6d4',
    accentBg: 'rgba(6, 182, 212, 0.08)',
    borderColor: 'rgba(6, 182, 212, 0.25)',
    description: 'Evaluate React component lifecycles, custom hooks, Virtual DOM diffing, reconciliation, and modern state management.',
    skills: ['Custom Hooks', 'Virtual DOM', 'State Management', 'useMemo / useCallback', 'Context API'],
    aiFocus: 'Grades understanding of render lifecycles, immutability, closure traps in hooks, and component modularity.',
    levels: ['Fresher', 'Intermediate'],
    questionCount: 6,
    featured: true
  },
  {
    id: 'backend',
    title: 'Backend Systems Engineer',
    shortTitle: 'Backend Dev',
    category: 'Backend & APIs',
    categoryId: 'backend',
    icon: '🗄️',
    badge: 'APIs & Data',
    color: '#10b981',
    accentBg: 'rgba(16, 185, 129, 0.08)',
    borderColor: 'rgba(16, 185, 129, 0.25)',
    description: 'Robust API contract design, relational vs document storage, ACID transactions, race condition prevention, and caching.',
    skills: ['RESTful Standards', 'Database Indexing', 'Concurrency & Locking', 'Caching Invalidation', 'HTTP Semantics'],
    aiFocus: 'Evaluates correctness in handling latency, consistency vs availability trade-offs, and failure states.',
    levels: ['Fresher', 'Intermediate'],
    questionCount: 6,
    featured: false
  },
  {
    id: 'node',
    title: 'Node.js Core Engineer',
    shortTitle: 'Node.js Dev',
    category: 'Backend & APIs',
    categoryId: 'backend',
    icon: '⬢',
    badge: 'Async & Runtime',
    color: '#16a34a',
    accentBg: 'rgba(22, 163, 74, 0.08)',
    borderColor: 'rgba(22, 163, 74, 0.25)',
    description: 'V8 runtime internals, event loop phases, non-blocking I/O, Express middleware architectures, and process stability.',
    skills: ['Event Loop Phases', 'Streams & Buffers', 'Express Middleware', 'Async/Await vs Promises', 'PM2 & Clustering'],
    aiFocus: 'Assesses depth on libuv thread pools, non-blocking asynchronous flow, and production process crash resilience.',
    levels: ['Fresher', 'Intermediate'],
    questionCount: 7,
    featured: true
  },
  {
    id: 'python',
    title: 'Python Backend Engineer',
    shortTitle: 'Python Dev',
    category: 'Backend & APIs',
    categoryId: 'backend',
    icon: '🐍',
    badge: 'Core & Ecosystem',
    color: '#f59e0b',
    accentBg: 'rgba(245, 158, 11, 0.08)',
    borderColor: 'rgba(245, 158, 11, 0.25)',
    description: 'Python language fundamentals, memory model, decorators, generators, asynchronous concurrency (asyncio), and web frameworks.',
    skills: ['Decorators & Generators', 'GIL & Concurrency', 'FastAPI / Django', 'Data Structures', 'Memory References'],
    aiFocus: 'Focuses on Pythonic idioms, iterator protocols, GIL performance implications, and clean API design.',
    levels: ['Fresher', 'Intermediate'],
    questionCount: 5,
    featured: false
  },
  {
    id: 'java',
    title: 'Enterprise Java Developer',
    shortTitle: 'Java Dev',
    category: 'Backend & APIs',
    categoryId: 'backend',
    icon: '☕',
    badge: 'JVM & Enterprise',
    color: '#ea580c',
    accentBg: 'rgba(234, 88, 12, 0.08)',
    borderColor: 'rgba(234, 88, 12, 0.25)',
    description: 'Object-oriented patterns, JVM memory model & Garbage Collection, multithreading synchronization, and Spring Boot ecosystems.',
    skills: ['JVM & GC Internals', 'OOP & Design Patterns', 'Multithreading & Locks', 'Spring Boot DI', 'Microservice APIs'],
    aiFocus: 'Analyzes enterprise architecture, thread safety principles, memory leaks diagnostics, and framework conventions.',
    levels: ['Fresher', 'Intermediate'],
    questionCount: 5,
    featured: false
  },
  {
    id: 'devops',
    title: 'DevOps & Cloud Engineer',
    shortTitle: 'DevOps & SRE',
    category: 'Cloud & Infrastructure',
    categoryId: 'cloud',
    icon: '🚀',
    badge: 'CI/CD & Cloud',
    color: '#8b5cf6',
    accentBg: 'rgba(139, 92, 246, 0.08)',
    borderColor: 'rgba(139, 92, 246, 0.25)',
    description: 'Container orchestration, CI/CD pipelines, Kubernetes primitives, Infrastructure as Code, and observability monitoring.',
    skills: ['Docker & Containerization', 'Kubernetes Architecture', 'CI/CD Automation', 'Zero-Downtime Deploys', 'Observability (Prometheus/Grafana)'],
    aiFocus: 'Judges reliability engineering, rolling updates vs blue-green strategies, container lifecycle, and secret management.',
    levels: ['Fresher', 'Intermediate'],
    questionCount: 5,
    featured: true
  },
  {
    id: 'datascience',
    title: 'Data Science & ML Engineer',
    shortTitle: 'Data Science / ML',
    category: 'Data Science & AI',
    categoryId: 'data',
    icon: '🧠',
    badge: 'ML & Analytics',
    color: '#ec4899',
    accentBg: 'rgba(236, 72, 153, 0.08)',
    borderColor: 'rgba(236, 72, 153, 0.25)',
    description: 'Model evaluation metrics, bias-variance tradeoff, feature engineering, data pipelines with Pandas, and ML deployment.',
    skills: ['Precision / Recall / F1', 'Overfitting Mitigation', 'Feature Engineering', 'Data Pipelines', 'Model Serving'],
    aiFocus: 'Evaluates statistical rigor, metric selection for imbalanced data, and real-world inference considerations.',
    levels: ['Fresher', 'Intermediate'],
    questionCount: 5,
    featured: false
  },
  {
    id: 'systemdesign',
    title: 'System Design Architect',
    shortTitle: 'System Design',
    category: 'Architecture & DSA',
    categoryId: 'systems',
    icon: '🏗️',
    badge: 'High Scale & Arch',
    color: '#d97706',
    accentBg: 'rgba(217, 119, 6, 0.08)',
    borderColor: 'rgba(217, 119, 6, 0.25)',
    description: 'High-availability distributed architectures, horizontal scaling, message brokers, distributed caching, and CAP theorem trade-offs.',
    skills: ['Load Balancing', 'Distributed Caching', 'Database Sharding', 'Message Queues (Kafka)', 'Consistency Models'],
    aiFocus: 'Assesses end-to-end system framing, bottleneck identification, reliability patterns, and trade-off justification.',
    levels: ['Fresher', 'Intermediate'],
    questionCount: 5,
    featured: true
  },
  {
    id: 'dsa',
    title: 'Data Structures & Algorithms',
    shortTitle: 'Algorithms (DSA)',
    category: 'Architecture & DSA',
    categoryId: 'systems',
    icon: '🔢',
    badge: 'Problem Solving',
    color: '#4f46e5',
    accentBg: 'rgba(79, 70, 229, 0.08)',
    borderColor: 'rgba(79, 70, 229, 0.25)',
    description: 'Asymptotic complexity analysis, hash tables, graph traversals, dynamic programming, and binary search applications.',
    skills: ['Big-O Time & Space', 'Trees & Graphs', 'Dynamic Programming', 'Sliding Window', 'Hash Collisions'],
    aiFocus: 'Checks algorithmic intuition, edge case thoroughness, space-time trade-off articulation, and optimal path reasoning.',
    levels: ['Fresher', 'Intermediate'],
    questionCount: 5,
    featured: true
  }
];

const categories = [
  { id: 'all', label: 'All Tracks', count: roles.length },
  { id: 'web', label: 'Web & Full Stack', count: roles.filter(r => r.categoryId === 'web').length },
  { id: 'backend', label: 'Backend & APIs', count: roles.filter(r => r.categoryId === 'backend').length },
  { id: 'cloud', label: 'Cloud & Infrastructure', count: roles.filter(r => r.categoryId === 'cloud').length },
  { id: 'data', label: 'Data Science & AI', count: roles.filter(r => r.categoryId === 'data').length },
  { id: 'systems', label: 'Architecture & DSA', count: roles.filter(r => r.categoryId === 'systems').length }
];

function getAllRoles() {
  return roles;
}

function getRoleById(roleId) {
  if (!roleId) return roles[0];
  const found = roles.find(r => r.id.toLowerCase() === String(roleId).toLowerCase());
  return found || {
    id: roleId,
    title: roleId.charAt(0).toUpperCase() + roleId.slice(1),
    shortTitle: roleId,
    category: 'Engineering',
    categoryId: 'web',
    icon: '💼',
    badge: 'Interview Track',
    color: '#2f5d50',
    accentBg: 'rgba(47, 93, 80, 0.08)',
    borderColor: 'rgba(47, 93, 80, 0.25)',
    description: 'Comprehensive technical interview practice.',
    skills: ['Core Concepts', 'Problem Solving', 'Architecture'],
    aiFocus: 'Evaluates technical depth and structured thinking.',
    levels: ['Fresher', 'Intermediate'],
    questionCount: 5,
    featured: false
  };
}

function getRoleCategories() {
  return categories;
}

module.exports = {
  roles,
  categories,
  getAllRoles,
  getRoleById,
  getRoleCategories
};
