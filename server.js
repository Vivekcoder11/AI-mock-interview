require('dotenv').config();

const express = require('express');
const session = require('express-session');
const path    = require('path');
const crypto  = require('crypto');

const { connectDB }                                   = require('./src/db');
const { getQuestions }                                = require('./src/questionBank');
const { evaluateAnswer }                              = require('./src/evaluator');
const { saveInterview, findInterviewById,
        getInterviewsByUser }                         = require('./src/store');
const { registerUser, authenticateUser }              = require('./src/authStore');
const { getAllRoles, getRoleById, getRoleCategories } = require('./src/rolesData');

const app  = express();
const PORT = process.env.PORT || 3000;

// ── View engine ──────────────────────────────────────────────────────────────
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// ── Middleware ───────────────────────────────────────────────────────────────
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'dev-secret-change-me',
    resave: false,
    saveUninitialized: true,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 1000 * 60 * 60 * 24 * 7   // 7 days
    }
  })
);

// Inject common locals into every EJS render
app.use((req, res, next) => {
  res.locals.userName    = req.session.userName || null;
  res.locals.currentPath = req.path;
  res.locals.getRoleById = getRoleById;
  next();
});

// ── Auth guard ───────────────────────────────────────────────────────────────
function requireProfile(req, res, next) {
  if (!req.session.userId) return res.redirect('/login');
  return next();
}

// ── Routes ───────────────────────────────────────────────────────────────────

// Landing page
app.get('/', (req, res) => {
  if (req.session.userId) return res.redirect('/dashboard');
  return res.render('index', { title: 'InterviewRoom' });
});

// Login
app.get('/login', (req, res) => {
  if (req.session.userId) return res.redirect('/dashboard');
  res.render('login', { title: 'Log in', error: null });
});

app.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = await authenticateUser(username, password);
    req.session.userId   = user.id;
    req.session.userName = user.username;
    res.redirect('/dashboard');
  } catch (error) {
    res.render('login', { title: 'Log in', error: error.message });
  }
});

// Register
app.get('/register', (req, res) => {
  if (req.session.userId) return res.redirect('/dashboard');
  res.render('register', { title: 'Register', error: null });
});

app.post('/register', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password || password.length < 6) {
      throw new Error('Username and password (min 6 chars) are required');
    }
    const user = await registerUser(username, password);
    req.session.userId   = user.id;
    req.session.userName = user.username;
    res.redirect('/dashboard');
  } catch (error) {
    res.render('register', { title: 'Register', error: error.message });
  }
});

// Dashboard
app.get('/dashboard', requireProfile, async (req, res) => {
  try {
    const interviews   = await getInterviewsByUser(req.session.userId);
    const averageScore = interviews.length
      ? Math.round(interviews.reduce((sum, i) => sum + i.overallScore, 0) / interviews.length)
      : 0;
    const bestScore  = interviews.length ? Math.max(...interviews.map(i => i.overallScore)) : 0;
    const uniqueRoles = new Set(interviews.map(i => i.role));

    let readinessLevel = 'Ready to Practice';
    if      (interviews.length >= 5 && averageScore >= 75) readinessLevel = 'Interview Ready (Strong)';
    else if (interviews.length >= 3 && averageScore >= 60) readinessLevel = 'Good Progress';
    else if (interviews.length >= 1)                       readinessLevel = 'Benchmarking Baseline';

    res.render('dashboard', {
      title:      'AI Practice Dashboard',
      interviews: interviews.slice(0, 5),
      roles:      getAllRoles(),
      categories: getRoleCategories(),
      stats: {
        total:         interviews.length,
        average:       averageScore,
        best:          bestScore,
        rolesCount:    uniqueRoles.size,
        readinessLevel
      }
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    res.status(500).render('404', { title: 'Server error' });
  }
});

// Interview setup
app.get('/interview/new', requireProfile, (req, res) => {
  const selectedRole = req.query.role || 'fullstack';
  const selectedMode = req.query.mode || 'text';
  res.render('setup', {
    title: 'Start an interview',
    error: null,
    roles:        getAllRoles(),
    categories:   getRoleCategories(),
    selectedRole,
    selectedMode
  });
});

app.post('/interview/start', requireProfile, (req, res) => {
  const allowedRoles  = ['fullstack','node','backend','frontend','python','react','devops','datascience','java','systemdesign','dsa'];
  const allowedLevels = ['fresher','intermediate'];
  const allowedTypes  = ['mixed','technical','behavioral'];
  const allowedModes  = ['text','video'];

  const role          = allowedRoles.includes(req.body.role)          ? req.body.role          : 'fullstack';
  const level         = allowedLevels.includes(req.body.level)        ? req.body.level         : 'fresher';
  const interviewType = allowedTypes.includes(req.body.interviewType) ? req.body.interviewType : 'mixed';
  const mode          = allowedModes.includes(req.body.mode)          ? req.body.mode          : 'text';
  const count         = Math.min(Math.max(Number(req.body.count) || 5, 3), 8);

  const selectedQuestions = getQuestions({ role, level, interviewType, count });

  req.session.currentInterview = {
    id:           crypto.randomUUID(),
    role, level, interviewType, mode,
    count:        selectedQuestions.length,
    currentIndex: 0,
    questions:    selectedQuestions,
    answers:      [],
    startedAt:    new Date().toISOString()
  };

  if (mode === 'video') return res.redirect('/interview/video');
  res.redirect('/interview');
});

// Text interview
app.get('/interview', requireProfile, (req, res) => {
  const interview = req.session.currentInterview;
  if (!interview) return res.redirect('/interview/new');

  const question = interview.questions[interview.currentIndex];
  if (!question) return res.redirect('/dashboard');

  res.render('interview', {
    title:    'Mock interview',
    interview, question,
    progress: Math.round(((interview.currentIndex + 1) / interview.count) * 100),
    error:    req.query.error ? 'Please give a little more detail before moving on.' : null
  });
});

app.post('/interview/answer', requireProfile, async (req, res) => {
  const interview = req.session.currentInterview;
  if (!interview) return res.redirect('/interview/new');

  const question = interview.questions[interview.currentIndex];
  const answer   = String(req.body.answer || '').trim();
  if (answer.length < 12) return res.redirect('/interview?error=short');

  const evaluation = await evaluateAnswer(question, answer);
  interview.answers.push({ questionId: question.id, question: question.question, category: question.category, answer, evaluation });
  interview.currentIndex += 1;

  if (interview.currentIndex < interview.count) {
    req.session.currentInterview = interview;
    return res.redirect('/interview');
  }

  const overallScore = Math.round(
    interview.answers.reduce((sum, i) => sum + i.evaluation.score, 0) / interview.answers.length
  );

  const completed = {
    id:            interview.id,
    userId:        req.session.userId,
    userName:      req.session.userName,
    role:          interview.role,
    level:         interview.level,
    interviewType: interview.interviewType,
    startedAt:     interview.startedAt,
    completedAt:   new Date().toISOString(),
    overallScore,
    answers:       interview.answers
  };

  await saveInterview(completed);
  delete req.session.currentInterview;
  return res.redirect(`/result/${completed.id}`);
});

app.post('/interview/quit', requireProfile, (req, res) => {
  delete req.session.currentInterview;
  res.redirect('/dashboard');
});

// ── Video interview routes ────────────────────────────────────────────────────
app.get('/interview/video', requireProfile, (req, res) => {
  const interview = req.session.currentInterview;
  if (!interview) return res.redirect('/interview/new');

  const question = interview.questions[interview.currentIndex];
  if (!question) return res.redirect('/dashboard');

  res.render('interview-video', {
    title:    'Live Mock Interview',
    interview, question,
    progress: Math.round(((interview.currentIndex + 1) / interview.count) * 100)
  });
});

app.post('/interview/video/answer', requireProfile, async (req, res) => {
  const interview = req.session.currentInterview;
  if (!interview) return res.redirect('/interview/new');

  const question = interview.questions[interview.currentIndex];
  const answer   = String(req.body.answer || '').trim();
  if (answer.length < 12) return res.redirect('/interview/video?error=short');

  const evaluation = await evaluateAnswer(question, answer);
  interview.answers.push({ questionId: question.id, question: question.question, category: question.category, answer, evaluation });
  interview.currentIndex += 1;

  if (interview.currentIndex < interview.count) {
    req.session.currentInterview = interview;
    return res.redirect('/interview/video');
  }

  const overallScore = Math.round(
    interview.answers.reduce((sum, i) => sum + i.evaluation.score, 0) / interview.answers.length
  );

  const completed = {
    id:            interview.id,
    userId:        req.session.userId,
    userName:      req.session.userName,
    role:          interview.role,
    level:         interview.level,
    interviewType: interview.interviewType,
    mode:          'video',
    startedAt:     interview.startedAt,
    completedAt:   new Date().toISOString(),
    overallScore,
    answers:       interview.answers
  };

  await saveInterview(completed);
  delete req.session.currentInterview;
  return res.redirect(`/result/${completed.id}`);
});

// Result report
app.get('/result/:id', requireProfile, async (req, res) => {
  try {
    const interview = await findInterviewById(req.params.id);
    if (!interview || interview.userId !== req.session.userId) {
      return res.status(404).render('404', { title: 'Result not found' });
    }
    return res.render('result', { title: 'Interview report', interview });
  } catch (error) {
    console.error('Result fetch error:', error);
    return res.status(500).render('404', { title: 'Server error' });
  }
});

// Interview history
app.get('/history', requireProfile, async (req, res) => {
  try {
    const interviews = await getInterviewsByUser(req.session.userId);
    res.render('history', { title: 'Interview history', interviews });
  } catch (error) {
    console.error('History fetch error:', error);
    res.status(500).render('404', { title: 'Server error' });
  }
});

// Logout
app.post('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/');
});

// 404 fallback
app.use((req, res) => {
  res.status(404).render('404', { title: 'Page not found' });
});

// ── Startup ──────────────────────────────────────────────────────────────────
async function main() {
  // Connect to MongoDB before accepting any HTTP traffic
  await connectDB();

  app.listen(PORT, () => {
    console.log(`🚀  InterviewRoom is running at http://localhost:${PORT}`);
  });
}

main().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
