require('dotenv').config();

const express = require('express');
const session = require('express-session');
const path = require('path');
const crypto = require('crypto');

const { getQuestions } = require('./src/questionBank');
const { evaluateAnswer } = require('./src/evaluator');
const { saveInterview, findInterviewById, getInterviewsByUser } = require('./src/store');

const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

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
      maxAge: 1000 * 60 * 60 * 24 * 7
    }
  })
);

app.use((req, res, next) => {
  if (!req.session.userId) req.session.userId = crypto.randomUUID();
  res.locals.userName = req.session.userName || null;
  res.locals.currentPath = req.path;
  next();
});

function requireProfile(req, res, next) {
  if (!req.session.userName) return res.redirect('/');
  return next();
}

app.get('/', (req, res) => {
  if (req.session.userName) return res.redirect('/dashboard');
  return res.render('index', { title: 'InterviewRoom' });
});

app.post('/profile', (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 40);
  if (!name) return res.redirect('/');
  req.session.userName = name;
  return res.redirect('/dashboard');
});

app.get('/dashboard', requireProfile, (req, res) => {
  const interviews = getInterviewsByUser(req.session.userId);
  const averageScore = interviews.length
    ? Math.round(interviews.reduce((sum, item) => sum + item.overallScore, 0) / interviews.length)
    : 0;

  res.render('dashboard', {
    title: 'Dashboard',
    interviews: interviews.slice(0, 3),
    stats: {
      total: interviews.length,
      average: averageScore,
      best: interviews.length ? Math.max(...interviews.map((item) => item.overallScore)) : 0
    }
  });
});

app.get('/interview/new', requireProfile, (req, res) => {
  res.render('setup', { title: 'Start an interview', error: null });
});

app.post('/interview/start', requireProfile, (req, res) => {
  const allowedRoles = ['fullstack', 'node', 'backend', 'frontend', 'python'];
  const allowedLevels = ['fresher', 'intermediate'];
  const allowedTypes = ['mixed', 'technical', 'behavioral'];

  const role = allowedRoles.includes(req.body.role) ? req.body.role : 'fullstack';
  const level = allowedLevels.includes(req.body.level) ? req.body.level : 'fresher';
  const interviewType = allowedTypes.includes(req.body.interviewType) ? req.body.interviewType : 'mixed';
  const count = Math.min(Math.max(Number(req.body.count) || 5, 3), 8);

  const selectedQuestions = getQuestions({ role, level, interviewType, count });

  req.session.currentInterview = {
    id: crypto.randomUUID(),
    role,
    level,
    interviewType,
    count: selectedQuestions.length,
    currentIndex: 0,
    questions: selectedQuestions,
    answers: [],
    startedAt: new Date().toISOString()
  };

  res.redirect('/interview');
});

app.get('/interview', requireProfile, (req, res) => {
  const interview = req.session.currentInterview;
  if (!interview) return res.redirect('/interview/new');

  const question = interview.questions[interview.currentIndex];
  if (!question) return res.redirect('/dashboard');

  res.render('interview', {
    title: 'Mock interview',
    interview,
    question,
    progress: Math.round(((interview.currentIndex + 1) / interview.count) * 100),
    error: req.query.error ? 'Please give a little more detail before moving on.' : null
  });
});

app.post('/interview/answer', requireProfile, (req, res) => {
  const interview = req.session.currentInterview;
  if (!interview) return res.redirect('/interview/new');

  const question = interview.questions[interview.currentIndex];
  const answer = String(req.body.answer || '').trim();

  if (answer.length < 12) return res.redirect('/interview?error=short');

  const evaluation = evaluateAnswer(question, answer);
  interview.answers.push({
    questionId: question.id,
    question: question.question,
    category: question.category,
    answer,
    evaluation
  });
  interview.currentIndex += 1;

  if (interview.currentIndex < interview.count) {
    req.session.currentInterview = interview;
    return res.redirect('/interview');
  }

  const overallScore = Math.round(
    interview.answers.reduce((sum, item) => sum + item.evaluation.score, 0) / interview.answers.length
  );

  const completed = {
    id: interview.id,
    userId: req.session.userId,
    userName: req.session.userName,
    role: interview.role,
    level: interview.level,
    interviewType: interview.interviewType,
    startedAt: interview.startedAt,
    completedAt: new Date().toISOString(),
    overallScore,
    answers: interview.answers
  };

  saveInterview(completed);
  delete req.session.currentInterview;
  return res.redirect(`/result/${completed.id}`);
});

app.post('/interview/quit', requireProfile, (req, res) => {
  delete req.session.currentInterview;
  res.redirect('/dashboard');
});

app.get('/result/:id', requireProfile, (req, res) => {
  const interview = findInterviewById(req.params.id);
  if (!interview || interview.userId !== req.session.userId) {
    return res.status(404).render('404', { title: 'Result not found' });
  }
  return res.render('result', { title: 'Interview report', interview });
});

app.get('/history', requireProfile, (req, res) => {
  const interviews = getInterviewsByUser(req.session.userId);
  res.render('history', { title: 'Interview history', interviews });
});

app.post('/profile/reset', (req, res) => {
  delete req.session.userName;
  delete req.session.currentInterview;
  res.redirect('/');
});

app.use((req, res) => {
  res.status(404).render('404', { title: 'Page not found' });
});

app.listen(PORT, () => {
  console.log(`InterviewRoom is running at http://localhost:${PORT}`);
});
