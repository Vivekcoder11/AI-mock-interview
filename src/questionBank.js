const questions = [
  // ─── FULL STACK ───────────────────────────────────────────────────────────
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
    id: 'fs-5', role: 'fullstack', category: 'technical', level: 'fresher',
    question: 'What is the difference between GET and POST HTTP methods?',
    expectedKeywords: ['GET', 'POST', 'body', 'URL', 'idempotent', 'data', 'server'],
    tip: 'GET fetches data and is safe/idempotent; POST sends data and creates side effects.'
  },
  {
    id: 'fs-6', role: 'fullstack', category: 'technical', level: 'intermediate',
    question: 'Explain the concept of CORS and when you would configure it.',
    expectedKeywords: ['CORS', 'cross-origin', 'browser', 'headers', 'preflight', 'policy'],
    tip: 'CORS is enforced by browsers to prevent malicious cross-site requests. Configure it on the server with appropriate headers.'
  },

  // ─── NODE.JS ──────────────────────────────────────────────────────────────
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
    id: 'node-6', role: 'node', category: 'technical', level: 'fresher',
    question: 'What is the difference between require() and ES module import in Node.js?',
    expectedKeywords: ['CommonJS', 'require', 'import', 'module', 'synchronous', 'ESM'],
    tip: 'CommonJS (require) is synchronous, while ESM (import) is asynchronous and natively supports tree-shaking.'
  },
  {
    id: 'node-7', role: 'node', category: 'technical', level: 'intermediate',
    question: 'How do you prevent your Node.js app from crashing when an unhandled error occurs?',
    expectedKeywords: ['uncaughtException', 'unhandledRejection', 'process', 'error', 'cluster', 'PM2'],
    tip: 'Use process event listeners for uncaughtException and unhandledRejection. In production, use a process manager like PM2.'
  },

  // ─── BACKEND ──────────────────────────────────────────────────────────────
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
    id: 'be-5', role: 'backend', category: 'technical', level: 'fresher',
    question: 'What HTTP status codes do you use in a REST API and what does each mean?',
    expectedKeywords: ['200', '201', '400', '401', '403', '404', '500', 'status'],
    tip: 'Cover the major classes: 2xx success, 4xx client error, 5xx server error. Give concrete examples.'
  },
  {
    id: 'be-6', role: 'backend', category: 'technical', level: 'intermediate',
    question: 'What is database indexing and when should you use it?',
    expectedKeywords: ['index', 'query', 'performance', 'read', 'write', 'column', 'B-tree'],
    tip: 'Indexes speed up reads but slow down writes. Use on frequently queried columns, especially foreign keys.'
  },

  // ─── FRONTEND ─────────────────────────────────────────────────────────────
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
    id: 'fe-4', role: 'frontend', category: 'technical', level: 'fresher',
    question: 'What is CSS specificity and how does it affect your styles?',
    expectedKeywords: ['specificity', 'selector', 'class', 'id', 'inline', 'cascade', 'override'],
    tip: 'IDs > Classes > Elements. Explain how browsers resolve conflicting rules and why !important is a last resort.'
  },
  {
    id: 'fe-5', role: 'frontend', category: 'technical', level: 'intermediate',
    question: 'Explain event bubbling and event delegation in JavaScript.',
    expectedKeywords: ['bubbling', 'capture', 'event', 'parent', 'delegation', 'listener', 'target'],
    tip: 'Bubbling goes from child to parent. Event delegation uses one listener on a parent to handle all children efficiently.'
  },

  // ─── PYTHON ───────────────────────────────────────────────────────────────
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
    id: 'py-3', role: 'python', category: 'technical', level: 'fresher',
    question: 'What is the difference between is and == in Python?',
    expectedKeywords: ['identity', 'equality', 'object', 'memory', 'reference', 'value'],
    tip: '== compares values, is compares object identity (same memory address). Common pitfall with strings and integers.'
  },
  {
    id: 'py-4', role: 'python', category: 'technical', level: 'intermediate',
    question: 'How does Python manage memory and what is garbage collection?',
    expectedKeywords: ['reference counting', 'garbage collection', 'memory', 'object', 'cycle', 'gc'],
    tip: 'Python uses reference counting as the primary mechanism, with a cyclic garbage collector for circular references.'
  },
  {
    id: 'py-5', role: 'python', category: 'technical', level: 'intermediate',
    question: 'What are Python generators and how are they different from regular functions?',
    expectedKeywords: ['generator', 'yield', 'iterator', 'lazy', 'memory', 'next'],
    tip: 'Generators use yield instead of return and produce values lazily, one at a time, saving memory for large sequences.'
  },

  // ─── REACT ────────────────────────────────────────────────────────────────
  {
    id: 'react-1', role: 'react', category: 'technical', level: 'fresher',
    question: 'What is the virtual DOM in React and why does it exist?',
    expectedKeywords: ['virtual DOM', 'reconciliation', 'diffing', 'performance', 'real DOM', 'update'],
    tip: 'React keeps a virtual copy of the DOM and diffs it to minimize expensive real DOM operations.'
  },
  {
    id: 'react-2', role: 'react', category: 'technical', level: 'fresher',
    question: 'Explain the difference between useState and useEffect hooks.',
    expectedKeywords: ['useState', 'useEffect', 'state', 'side effect', 're-render', 'dependency'],
    tip: 'useState manages component data that triggers re-renders; useEffect runs side effects after render.'
  },
  {
    id: 'react-3', role: 'react', category: 'technical', level: 'intermediate',
    question: 'What is prop drilling and how do you avoid it?',
    expectedKeywords: ['props', 'drilling', 'context', 'state management', 'Redux', 'Zustand', 'children'],
    tip: 'Prop drilling is passing data through many intermediate components. Context API or state managers like Zustand solve this.'
  },
  {
    id: 'react-4', role: 'react', category: 'technical', level: 'intermediate',
    question: 'How do you optimize a React component that re-renders too often?',
    expectedKeywords: ['useMemo', 'useCallback', 'React.memo', 're-render', 'dependency', 'reference'],
    tip: 'Use React.memo to memoize components, useMemo for computed values, and useCallback for function references passed as props.'
  },
  {
    id: 'react-5', role: 'react', category: 'technical', level: 'intermediate',
    question: 'What is the difference between controlled and uncontrolled components in React?',
    expectedKeywords: ['controlled', 'uncontrolled', 'state', 'ref', 'form', 'value', 'onChange'],
    tip: 'Controlled components store form state in React state via onChange; uncontrolled use refs to read DOM values directly.'
  },
  {
    id: 'react-6', role: 'react', category: 'technical', level: 'fresher',
    question: 'What is the purpose of the key prop in React lists?',
    expectedKeywords: ['key', 'reconciliation', 'list', 'unique', 'identity', 'performance'],
    tip: 'Keys help React identify which items changed in a list during reconciliation, preventing unnecessary re-renders.'
  },

  // ─── DEVOPS ───────────────────────────────────────────────────────────────
  {
    id: 'devops-1', role: 'devops', category: 'technical', level: 'fresher',
    question: 'What is a Docker container and how is it different from a virtual machine?',
    expectedKeywords: ['Docker', 'container', 'image', 'VM', 'kernel', 'lightweight', 'isolation'],
    tip: 'Containers share the host OS kernel and are lightweight. VMs have a full guest OS. Both provide isolation.'
  },
  {
    id: 'devops-2', role: 'devops', category: 'technical', level: 'fresher',
    question: 'Explain what a CI/CD pipeline is and why teams use it.',
    expectedKeywords: ['CI', 'CD', 'build', 'test', 'deploy', 'automation', 'pipeline', 'integration'],
    tip: 'CI automatically builds and tests on each commit; CD automatically deploys passing builds to staging or production.'
  },
  {
    id: 'devops-3', role: 'devops', category: 'technical', level: 'intermediate',
    question: 'What is Kubernetes and what problem does it solve?',
    expectedKeywords: ['Kubernetes', 'orchestration', 'container', 'scaling', 'pod', 'deployment', 'cluster'],
    tip: 'Kubernetes orchestrates containers at scale: scheduling, auto-scaling, self-healing, and rolling deployments.'
  },
  {
    id: 'devops-4', role: 'devops', category: 'technical', level: 'intermediate',
    question: 'How would you handle secrets and credentials in a production environment?',
    expectedKeywords: ['secrets', 'environment variable', 'vault', 'KMS', 'rotation', 'encryption', 'IAM'],
    tip: 'Never commit secrets to code. Use environment variables, secret managers (HashiCorp Vault, AWS Secrets Manager), and rotate regularly.'
  },
  {
    id: 'devops-5', role: 'devops', category: 'technical', level: 'intermediate',
    question: 'What is infrastructure as code and what tools are used for it?',
    expectedKeywords: ['IaC', 'Terraform', 'CloudFormation', 'reproducible', 'version control', 'automation'],
    tip: 'IaC manages infrastructure through config files checked into version control. Terraform is the most popular tool.'
  },

  // ─── DATA SCIENCE / ML ────────────────────────────────────────────────────
  {
    id: 'ml-1', role: 'datascience', category: 'technical', level: 'fresher',
    question: 'What is the difference between supervised and unsupervised learning?',
    expectedKeywords: ['supervised', 'unsupervised', 'label', 'classification', 'clustering', 'training'],
    tip: 'Supervised learning trains on labeled data; unsupervised finds patterns in unlabeled data like clustering.'
  },
  {
    id: 'ml-2', role: 'datascience', category: 'technical', level: 'fresher',
    question: 'What is overfitting and how do you prevent it?',
    expectedKeywords: ['overfitting', 'generalization', 'regularization', 'dropout', 'validation', 'train', 'test'],
    tip: 'A model overfits when it memorizes training data. Use regularization, dropout, cross-validation, and more data.'
  },
  {
    id: 'ml-3', role: 'datascience', category: 'technical', level: 'intermediate',
    question: 'How would you handle missing values in a dataset?',
    expectedKeywords: ['missing', 'imputation', 'mean', 'median', 'drop', 'KNN', 'model'],
    tip: 'Options include dropping rows/columns, imputing with mean/median, or using model-based imputation like KNN.'
  },
  {
    id: 'ml-4', role: 'datascience', category: 'technical', level: 'intermediate',
    question: 'What is the difference between precision and recall, and when does each matter more?',
    expectedKeywords: ['precision', 'recall', 'false positive', 'false negative', 'F1', 'trade-off'],
    tip: 'Precision matters when false positives are costly (spam). Recall matters when false negatives are costly (cancer detection).'
  },
  {
    id: 'ml-5', role: 'datascience', category: 'technical', level: 'intermediate',
    question: 'How does a gradient descent algorithm work?',
    expectedKeywords: ['gradient', 'descent', 'loss', 'learning rate', 'optimize', 'minimize', 'weights'],
    tip: 'Gradient descent iteratively adjusts model weights in the direction that minimizes the loss function using the gradient.'
  },

  // ─── JAVA ─────────────────────────────────────────────────────────────────
  {
    id: 'java-1', role: 'java', category: 'technical', level: 'fresher',
    question: 'What are the four pillars of Object-Oriented Programming?',
    expectedKeywords: ['encapsulation', 'inheritance', 'polymorphism', 'abstraction', 'OOP', 'class'],
    tip: 'Encapsulation (data hiding), Inheritance (reuse), Polymorphism (many forms), Abstraction (hiding complexity).'
  },
  {
    id: 'java-2', role: 'java', category: 'technical', level: 'fresher',
    question: 'What is the difference between an interface and an abstract class in Java?',
    expectedKeywords: ['interface', 'abstract', 'implement', 'extend', 'multiple', 'method', 'contract'],
    tip: 'Interfaces define contracts (all methods abstract by default). Abstract classes can have state and partial implementations.'
  },
  {
    id: 'java-3', role: 'java', category: 'technical', level: 'intermediate',
    question: 'How does the Java garbage collector work?',
    expectedKeywords: ['garbage collector', 'heap', 'young generation', 'old generation', 'GC', 'object', 'reference'],
    tip: 'JVM allocates objects in heap memory. GC identifies unreachable objects and frees memory. Generational GC splits heap by object age.'
  },
  {
    id: 'java-4', role: 'java', category: 'technical', level: 'intermediate',
    question: 'What is thread safety and how do you achieve it in Java?',
    expectedKeywords: ['thread', 'synchronized', 'volatile', 'race condition', 'lock', 'concurrent', 'atomic'],
    tip: 'Use synchronized blocks/methods, volatile for visibility, or java.util.concurrent classes like AtomicInteger.'
  },
  {
    id: 'java-5', role: 'java', category: 'technical', level: 'intermediate',
    question: 'Explain the concept of dependency injection and how Spring Boot uses it.',
    expectedKeywords: ['dependency injection', 'IoC', 'Spring', 'bean', 'autowired', 'container'],
    tip: 'DI means classes receive their dependencies externally rather than creating them. Spring manages this via IoC container and @Autowired.'
  },

  // ─── SYSTEM DESIGN ────────────────────────────────────────────────────────
  {
    id: 'sd-1', role: 'systemdesign', category: 'technical', level: 'fresher',
    question: 'What is horizontal vs vertical scaling? When would you choose each?',
    expectedKeywords: ['horizontal', 'vertical', 'scaling', 'load balancer', 'server', 'cost', 'limit'],
    tip: 'Vertical = bigger machine. Horizontal = more machines with a load balancer. Horizontal is more resilient but complex.'
  },
  {
    id: 'sd-2', role: 'systemdesign', category: 'technical', level: 'fresher',
    question: 'What is a load balancer and what problem does it solve?',
    expectedKeywords: ['load balancer', 'traffic', 'distribute', 'availability', 'health check', 'server'],
    tip: 'A load balancer distributes incoming traffic across multiple servers, improving availability and preventing any single server from being overwhelmed.'
  },
  {
    id: 'sd-3', role: 'systemdesign', category: 'technical', level: 'intermediate',
    question: 'How would you design a URL shortener like bit.ly?',
    expectedKeywords: ['hash', 'database', 'redirect', 'unique', 'collision', 'cache', 'scale'],
    tip: 'Generate a short unique key (hash or counter-based), store the mapping in a DB, cache popular URLs, handle redirects.'
  },
  {
    id: 'sd-4', role: 'systemdesign', category: 'technical', level: 'intermediate',
    question: 'What is eventual consistency and when is it acceptable?',
    expectedKeywords: ['eventual consistency', 'distributed', 'availability', 'partition', 'CAP', 'sync'],
    tip: 'Data may be temporarily inconsistent across nodes but will converge. Acceptable for social media likes, not for bank balances.'
  },
  {
    id: 'sd-5', role: 'systemdesign', category: 'technical', level: 'intermediate',
    question: 'What is a message queue and why would you use one in a distributed system?',
    expectedKeywords: ['message queue', 'async', 'decouple', 'Kafka', 'RabbitMQ', 'producer', 'consumer'],
    tip: 'Message queues decouple producers from consumers, enable async processing, buffer load spikes, and improve reliability.'
  },

  // ─── DSA ──────────────────────────────────────────────────────────────────
  {
    id: 'dsa-1', role: 'dsa', category: 'technical', level: 'fresher',
    question: 'What is Big O notation and why do developers use it?',
    expectedKeywords: ['Big O', 'time complexity', 'space complexity', 'O(n)', 'O(1)', 'O(log n)', 'efficiency'],
    tip: 'Big O describes how an algorithm\'s runtime or space grows with input size. It helps compare and choose efficient solutions.'
  },
  {
    id: 'dsa-2', role: 'dsa', category: 'technical', level: 'fresher',
    question: 'What is the difference between an array and a linked list?',
    expectedKeywords: ['array', 'linked list', 'index', 'pointer', 'insertion', 'deletion', 'memory'],
    tip: 'Arrays give O(1) access by index but slow insertion. Linked lists give O(1) insertion but O(n) access.'
  },
  {
    id: 'dsa-3', role: 'dsa', category: 'technical', level: 'intermediate',
    question: 'Explain how a hash map works and what causes collisions.',
    expectedKeywords: ['hash map', 'hash function', 'collision', 'chaining', 'open addressing', 'O(1)', 'bucket'],
    tip: 'A hash function maps keys to array indices. Collisions (two keys map to the same index) are resolved via chaining or open addressing.'
  },
  {
    id: 'dsa-4', role: 'dsa', category: 'technical', level: 'intermediate',
    question: 'What is binary search and when can it be applied?',
    expectedKeywords: ['binary search', 'sorted', 'O(log n)', 'mid', 'divide', 'array'],
    tip: 'Binary search halves the search space each step (O log n), but only works on sorted arrays.'
  },
  {
    id: 'dsa-5', role: 'dsa', category: 'technical', level: 'intermediate',
    question: 'What is the difference between BFS and DFS and when would you use each?',
    expectedKeywords: ['BFS', 'DFS', 'queue', 'stack', 'level', 'graph', 'shortest path', 'tree'],
    tip: 'BFS explores level-by-level (good for shortest paths); DFS goes deep first (good for cycle detection, topological sort).'
  },

  // ─── BEHAVIORAL (Any Role) ────────────────────────────────────────────────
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
  },
  {
    id: 'hr-9', role: 'any', category: 'behavioral', level: 'all',
    question: 'Describe your ideal work environment and how you stay productive when working remotely.',
    expectedKeywords: ['focus', 'communication', 'async', 'schedule', 'tools', 'collaborate'],
    tip: 'Mention specific habits (time-blocking, async communication tools, documentation) rather than vague preferences.'
  },
  {
    id: 'hr-10', role: 'any', category: 'behavioral', level: 'all',
    question: 'How do you handle tight deadlines when the scope of work is larger than expected?',
    expectedKeywords: ['prioritize', 'communicate', 'scope', 'deadline', 'trade-off', 'MVP'],
    tip: 'The key is transparent communication, prioritizing the MVP, and negotiating scope or timeline early rather than at the last minute.'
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
    const levelMatch = q.level === level || q.level === 'all' || (level === 'intermediate' && q.level === 'fresher');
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
