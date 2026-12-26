// InterviewRoom Server
if (!process.env.VERCEL) {
  require('dotenv').config();
}

const express = require('express');
const session = require('express-session');
const path    = require('path');
const fs      = require('fs');
const crypto  = require('crypto');
const http    = require('http');

const { MongoStore }                                  = require('connect-mongo');
const { OAuth2Client }                                = require('google-auth-library');
const multer                                          = require('multer');

const {
  connectDB,
  getDB,
  getClientPromise,
  getDbName,
  isDatabaseConfigured
}                                                     = require('./src/db');
const { isGeminiConfigured, AiServiceError }          = require('./src/geminiClient');
const {
  PEER_TOKEN_TTL_SECONDS,
  isPeerTokenSecretConfigured,
  getPeerTokenSecret,
  generateRoomCode,
  normalizeRoomCode,
  isValidRoomCode,
  signPeerToken
}                                                     = require('./src/peerToken');
const { attachPeerSignaling }                         = require('./src/peerSignaling');
const { getQuestions }                                = require('./src/questionBank');
const { evaluateAnswer }                              = require('./src/evaluator');
const { saveInterview, findInterviewById,
        getInterviewsByUser }                         = require('./src/store');
const { registerUser, authenticateUser,
        findOrCreateGoogleUser }                      = require('./src/authStore');
const { getAllRoles, getRoleById, getRoleCategories } = require('./src/rolesData');
const { extractTextFromPDF, PdfParseError }             = require('./src/resumeParser');
const { generateResumeInterview }                     = require('./src/resumeGenerator');

const isVercel     = Boolean(process.env.VERCEL);
const isProduction = process.env.NODE_ENV === 'production' || isVercel;
const PORT         = process.env.PORT || 3000;

function getSignalingUrl() {
  return String(process.env.SIGNALING_URL || '').trim().replace(/\/$/, '');
}

function getIceServersConfig() {
  const iceServers = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' }
  ];

  const turnUrlsRaw = String(process.env.TURN_URLS || '').trim();
  const turnUsername = String(process.env.TURN_USERNAME || '').trim();
  const turnCredential = String(process.env.TURN_CREDENTIAL || '').trim();
  if (turnUrlsRaw && turnUsername && turnCredential) {
    const urls = turnUrlsRaw.split(',').map((u) => u.trim()).filter(Boolean);
    if (urls.length > 0) {
      iceServers.push({
        urls: urls.length === 1 ? urls[0] : urls,
        username: turnUsername,
        credential: turnCredential
      });
    }
  }
  return iceServers;
}

function getPeerRealtimeStatus() {
  const signalingUrl = getSignalingUrl();
  const tokenConfigured = isPeerTokenSecretConfigured();
  const signalingConfigured = !isVercel || Boolean(signalingUrl);
  const supported = !isVercel || (Boolean(signalingUrl) && tokenConfigured);
  return {
    supported,
    mode: isVercel ? (signalingUrl ? 'external-signaling' : 'unconfigured') : 'embedded',
    signalingConfigured,
    tokenConfigured,
    turnConfigured: Boolean(String(process.env.TURN_URLS || '').trim())
  };
}

// Per-user room creation limiter (max 10 rooms per 10 minutes per userId)
const roomCreationBuckets = new Map();
function allowRoomCreation(userId) {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  let entry = roomCreationBuckets.get(userId);
  if (!entry || now >= entry.resetAt) {
    entry = { count: 0, resetAt: now + windowMs };
    roomCreationBuckets.set(userId, entry);
  }
  entry.count += 1;
  return entry.count <= 10;
}

const PLACEHOLDER_SECRET_PATTERNS = [
  /^replace[_-]/i,
  /^your[_-]/i,
  /^dev-secret/i,
  /^<.*>$/
];

function isSessionSecretConfigured() {
  const secret = String(process.env.SESSION_SECRET || '').trim();
  if (!secret || secret.length < 16) return false;
  return !PLACEHOLDER_SECRET_PATTERNS.some((pattern) => pattern.test(secret));
}

function getSessionSecret() {
  if (isSessionSecretConfigured()) {
    return String(process.env.SESSION_SECRET).trim();
  }
  if (!isProduction) {
    return 'dev-only-insecure-session-secret-change-me';
  }
  return '';
}

function getAllowedOrigins() {
  const origins = new Set();
  if (process.env.CLIENT_URL) origins.add(process.env.CLIENT_URL.trim().replace(/\/$/, ''));
  if (process.env.VERCEL_URL) origins.add(`https://${process.env.VERCEL_URL.trim()}`);
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    origins.add(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`);
  }
  if (process.env.ALLOWED_ORIGINS) {
    process.env.ALLOWED_ORIGINS.split(',')
      .map((o) => o.trim().replace(/\/$/, ''))
      .filter(Boolean)
      .forEach((o) => origins.add(o));
  }
  if (!isProduction) {
    origins.add('http://localhost:5173');
    origins.add('http://127.0.0.1:5173');
    origins.add(`http://localhost:${PORT}`);
    origins.add(`http://127.0.0.1:${PORT}`);
  }
  return origins;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 }, // 10MB max, single PDF
  fileFilter: (_req, file, cb) => {
    const mime = String(file.mimetype || '').toLowerCase();
    const name = String(file.originalname || '').toLowerCase();
    if (mime === 'application/pdf' || name.endsWith('.pdf')) {
      return cb(null, true);
    }
    return cb(new PdfParseError(
      'Only PDF files (.pdf) are supported. Please upload a PDF resume or paste your resume text.',
      { statusCode: 415, code: 'INVALID_PDF_TYPE' }
    ));
  }
});

function getGoogleClient() {
  const clientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
  return clientId ? new OAuth2Client(clientId) : null;
}

const app = express();
app.set('trust proxy', 1); // Required behind Vercel / reverse proxies for secure cookies

// ── CORS & Preflight ────────────────────────────────────────────────────────
app.use((req, res, next) => {
  const origin = req.headers.origin;
  const allowedOrigins = getAllowedOrigins();

  if (origin && (allowedOrigins.has(origin) || origin.endsWith(`://${req.headers.host}`))) {
    res.header('Access-Control-Allow-Origin', origin);
    res.header('Vary', 'Origin');
    res.header('Access-Control-Allow-Credentials', 'true');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
  }

  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// ── Body Parsers ────────────────────────────────────────────────────────────
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(express.json({ limit: '1mb' }));

// ── Health Check (safe diagnostics, never exposes secrets) ──────────────────
app.get('/api/health', async (req, res) => {
  const dbConfigured = isDatabaseConfigured();
  let dbConnected = false;
  let dbError = null;

  if (dbConfigured) {
    try {
      const db = await connectDB();
      await db.command({ ping: 1 });
      dbConnected = true;
    } catch (err) {
      dbError = err.message;
    }
  }

  const geminiConfigured = isGeminiConfigured();
  const sessionSecretConfigured = isSessionSecretConfigured();
  const googleAuthConfigured = Boolean(String(process.env.GOOGLE_CLIENT_ID || '').trim());

  const isHealthy = dbConnected && (!isProduction || sessionSecretConfigured);

  return res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? 'ok' : 'degraded',
    environment: isVercel ? 'vercel' : (process.env.NODE_ENV || 'development'),
    services: {
      database: {
        configured: dbConfigured,
        connected: dbConnected,
        ...(dbError ? { error: dbError } : {})
      },
      session: {
        secretConfigured: sessionSecretConfigured,
        store: dbConfigured ? 'mongodb' : 'unconfigured'
      },
      gemini: {
        configured: geminiConfigured
      },
      googleAuth: {
        configured: googleAuthConfigured
      },
      realtimePeerRooms: getPeerRealtimeStatus()
    }
  });
});

// ── Public Metadata Routes (no DB / session needed) ─────────────────────────
app.get('/api/auth/google-client-id', (req, res) => {
  const clientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
  res.json({
    clientId,
    enabled: Boolean(clientId),
    allowDevFallback: !isProduction
  });
});

app.get('/api/roles', (req, res) => {
  res.json({
    roles: getAllRoles(),
    categories: getRoleCategories()
  });
});

app.get('/api/peer/questions', (req, res) => {
  const role  = req.query.role || 'fullstack';
  const level = req.query.level || 'fresher';
  const questions = getQuestions({ role, level, count: 20 });
  res.json({ questions });
});

app.get('/api/peer/config', (req, res) => {
  const status = getPeerRealtimeStatus();
  res.json({
    ...status,
    signalingUrl: isVercel ? getSignalingUrl() : '',
    iceServers: getIceServersConfig()
  });
});

app.get('/api/network-ip', (req, res) => {
  if (isVercel) {
    return res.json({ ip: null });
  }
  const os = require('os');
  const interfaces = os.networkInterfaces();
  let localIp = '127.0.0.1';
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        localIp = iface.address;
        break;
      }
    }
  }
  res.json({ ip: localIp });
});

// ── Serverless-safe DB + Persistent MongoDB Session Middleware ──────────────
let _sessionMiddleware = null;

function getSessionMiddleware() {
  if (_sessionMiddleware) return _sessionMiddleware;

  const secret = getSessionSecret();
  if (!secret) {
    const err = new Error(
      'Session secret is not configured: set a strong random SESSION_SECRET (min 16 characters) in your environment variables.'
    );
    err.statusCode = 503;
    err.code = 'SESSION_SECRET_MISSING';
    throw err;
  }

  if (!isDatabaseConfigured()) {
    const err = new Error(
      'Session store is not configured: MONGODB_URI is missing. Add MONGODB_URI to your environment variables.'
    );
    err.statusCode = 503;
    err.code = 'DB_NOT_CONFIGURED';
    throw err;
  }

  const store = MongoStore.create({
    clientPromise: getClientPromise(),
    dbName: getDbName(),
    collectionName: 'sessions',
    ttl: 14 * 24 * 60 * 60 // 14 days
  });

  _sessionMiddleware = session({
    secret,
    store,
    resave: false,
    saveUninitialized: false,
    proxy: isProduction,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProduction,
      maxAge: 1000 * 60 * 60 * 24 * 7 // 7 days
    }
  });

  return _sessionMiddleware;
}

async function ensureDbAndSession(req, res, next) {
  try {
    if (!isDatabaseConfigured()) {
      return res.status(503).json({
        error: 'Database is not configured: set MONGODB_URI in your environment variables.',
        code: 'DB_NOT_CONFIGURED'
      });
    }
    if (isProduction && !isSessionSecretConfigured()) {
      return res.status(503).json({
        error: 'SESSION_SECRET is missing or weak. Set a strong random SESSION_SECRET (min 16 characters) in your environment variables.',
        code: 'SESSION_SECRET_MISSING'
      });
    }

    await connectDB();
    const mw = getSessionMiddleware();
    return mw(req, res, next);
  } catch (err) {
    return next(err);
  }
}

// Helper to ensure session changes are persisted to MongoDB before serverless response ends
function saveSession(req) {
  return new Promise((resolve, reject) => {
    if (!req.session) return resolve();
    req.session.save((err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

// ── Auth guard middleware ───────────────────────────────────────────────────
function requireAuth(req, res, next) {
  if (!req.session.userId) {
    // Auto-create a guest candidate session so users can practice without blocking
    req.session.userId   = 'guest_' + crypto.randomUUID().slice(0, 8);
    req.session.userName = 'Guest Candidate';
    req.session.isGuest  = true;
  }
  return next();
}

// Apply DB + persistent MongoDB session middleware to all remaining /api routes
app.use('/api', ensureDbAndSession);

// ── Auth Routes ─────────────────────────────────────────────────────────────

// Current user profile
app.get('/api/auth/me', (req, res) => {
  if (req.session.userId) {
    return res.json({
      user: {
        id: req.session.userId,
        username: req.session.userName,
        isGuest: !!req.session.isGuest
      }
    });
  }
  return res.json({ user: null });
});

// One-click guest session
app.post('/api/auth/guest', async (req, res, next) => {
  try {
    if (!req.session.userId) {
      req.session.userId   = 'guest_' + crypto.randomUUID().slice(0, 8);
      req.session.userName = 'Guest Candidate';
      req.session.isGuest  = true;
    }
    await saveSession(req);
    return res.json({
      user: {
        id: req.session.userId,
        username: req.session.userName,
        isGuest: !!req.session.isGuest
      }
    });
  } catch (error) {
    return next(error);
  }
});

// Register
app.post('/api/auth/register', async (req, res) => {
  try {
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');
    if (!username || !password || password.length < 6) {
      return res.status(400).json({ error: 'Username and password (min 6 chars) are required' });
    }
    const user = await registerUser(username, password);
    req.session.userId   = user.id;
    req.session.userName = user.username;
    delete req.session.isGuest;
    await saveSession(req);
    return res.json({ user: { id: user.id, username: user.username } });
  } catch (error) {
    return res.status(error.statusCode || 400).json({ error: error.message });
  }
});

// Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');
    const user = await authenticateUser(username, password);
    req.session.userId   = user.id;
    req.session.userName = user.username;
    delete req.session.isGuest;
    await saveSession(req);
    return res.json({ user: { id: user.id, username: user.username } });
  } catch (error) {
    return res.status(error.statusCode || 401).json({ error: error.message });
  }
});

// Logout
app.post('/api/auth/logout', (req, res) => {
  req.session.destroy((err) => {
    if (err) return res.status(500).json({ error: 'Failed to log out' });
    res.clearCookie('connect.sid', {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProduction
    });
    return res.json({ success: true });
  });
});

// Google OAuth Token Authentication
app.post('/api/auth/google', async (req, res) => {
  try {
    const { credential } = req.body;
    if (!credential) {
      return res.status(400).json({ error: 'Google credential token is required' });
    }

    const clientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
    const googleClient = getGoogleClient();
    let payload = null;

    if (clientId && googleClient) {
      try {
        const ticket = await googleClient.verifyIdToken({
          idToken: credential,
          audience: clientId
        });
        payload = ticket.getPayload();
      } catch (verifyErr) {
        if (isProduction) {
          console.warn('Google verifyIdToken failed in production:', verifyErr.message);
          return res.status(401).json({ error: 'Invalid or expired Google credential token.' });
        }
        console.warn('Google verifyIdToken failed, attempting dev fallback decode:', verifyErr.message);
      }
    } else if (isProduction) {
      return res.status(503).json({
        error: 'Google Sign-In is not configured: GOOGLE_CLIENT_ID is missing in production environment variables.',
        code: 'GOOGLE_AUTH_NOT_CONFIGURED'
      });
    }

    // Fallback strictly limited to local non-production development
    if (!payload && !isProduction) {
      const parts = String(credential).split('.');
      if (parts.length === 3) {
        const decoded = Buffer.from(parts[1], 'base64').toString('utf8');
        payload = JSON.parse(decoded);
      }
    }

    if (!payload || !payload.sub) {
      return res.status(400).json({ error: 'Invalid Google credential token' });
    }

    const user = await findOrCreateGoogleUser({
      googleId: payload.sub,
      email:    payload.email,
      name:     payload.name,
      picture:  payload.picture
    });

    req.session.userId   = user.id;
    req.session.userName = user.username;
    delete req.session.isGuest;
    await saveSession(req);

    return res.json({
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        avatar: user.avatar
      }
    });
  } catch (error) {
    console.error('Google Auth Route Error:', error);
    return res.status(error.statusCode || 400).json({ error: 'Google sign-in failed: ' + error.message });
  }
});

// ── Dashboard & History ─────────────────────────────────────────────────────
app.get('/api/dashboard', requireAuth, async (req, res, next) => {
  try {
    const interviews   = await getInterviewsByUser(req.session.userId);
    const averageScore = interviews.length
      ? Math.round(interviews.reduce((sum, i) => sum + i.overallScore, 0) / interviews.length)
      : 0;
    const bestScore   = interviews.length ? Math.max(...interviews.map((i) => i.overallScore)) : 0;
    const uniqueRoles = new Set(interviews.map((i) => i.role));

    let readinessLevel = 'Ready to Practice';
    if      (interviews.length >= 5 && averageScore >= 75) readinessLevel = 'Interview Ready (Strong)';
    else if (interviews.length >= 3 && averageScore >= 60) readinessLevel = 'Good Progress';
    else if (interviews.length >= 1)                       readinessLevel = 'Benchmarking Baseline';

    await saveSession(req);
    res.json({
      stats: {
        total:         interviews.length,
        average:       averageScore,
        best:          bestScore,
        rolesCount:    uniqueRoles.size,
        readinessLevel
      },
      recentInterviews: interviews.slice(0, 5)
    });
  } catch (error) {
    return next(error);
  }
});

app.get('/api/history', requireAuth, async (req, res, next) => {
  try {
    const interviews = await getInterviewsByUser(req.session.userId);
    await saveSession(req);
    res.json({ interviews });
  } catch (error) {
    return next(error);
  }
});

// ── Interview Lifecycle ─────────────────────────────────────────────────────
app.post('/api/interview/start', requireAuth, async (req, res, next) => {
  try {
    const allowedRoles  = ['fullstack','node','backend','frontend','python','react','devops','datascience','java','systemdesign','dsa'];
    const allowedLevels = ['fresher','intermediate'];
    const allowedTypes  = ['mixed','technical','behavioral'];
    const allowedModes  = ['text','video'];

    const role          = allowedRoles.includes(req.body.role)          ? req.body.role          : 'fullstack';
    const level         = allowedLevels.includes(req.body.level)        ? req.body.level         : 'fresher';
    const interviewType = allowedTypes.includes(req.body.interviewType) ? req.body.interviewType : 'mixed';
    const mode          = allowedModes.includes(req.body.mode)          ? req.body.mode          : 'text';
    const count         = Math.min(Math.max(Number(req.body.count) || 5, 3), 8);
    const timerSeconds  = Number(req.body.timerSeconds) || 0;

    const selectedQuestions = getQuestions({ role, level, interviewType, count });

    req.session.currentInterview = {
      id:           crypto.randomUUID(),
      role, level, interviewType, mode,
      timerSeconds,
      count:        selectedQuestions.length,
      currentIndex: 0,
      questions:    selectedQuestions,
      answers:      [],
      startedAt:    new Date().toISOString()
    };

    await saveSession(req);
    res.json({
      success: true,
      interviewId: req.session.currentInterview.id,
      mode,
      timerSeconds,
      count: selectedQuestions.length
    });
  } catch (error) {
    return next(error);
  }
});

app.post('/api/resume/analyze-and-start', requireAuth, upload.single('resumeFile'), async (req, res, next) => {
  try {
    let resumeText = req.body.resumeText || '';
    if (req.file) {
      resumeText = await extractTextFromPDF(req.file.buffer);
    }

    if (!resumeText || resumeText.trim().length < 30) {
      return res.status(400).json({ error: 'Please upload a valid PDF resume or paste your resume content.' });
    }

    const count        = Math.min(Math.max(Number(req.body.count) || 5, 3), 8);
    const mode         = req.body.mode === 'video' ? 'video' : 'text';
    const timerSeconds = Number(req.body.timerSeconds) || 0;

    const { profile, questions } = await generateResumeInterview(resumeText, count);

    const roleInfo = {
      id:       'resume-tailored',
      title:    'Resume-Tailored Deep Dive',
      icon:     '📄',
      category: 'Personalized Portfolio',
      color:    '#2563eb',
      badge:    'Resume-Based'
    };

    req.session.currentInterview = {
      id:               crypto.randomUUID(),
      role:             'resume-tailored',
      roleInfo,
      level:            'tailored',
      interviewType:    'mixed',
      mode,
      timerSeconds,
      count:            questions.length,
      currentIndex:     0,
      questions,
      answers:          [],
      startedAt:        new Date().toISOString(),
      candidateProfile: profile
    };

    await saveSession(req);
    return res.json({
      success:     true,
      interviewId: req.session.currentInterview.id,
      mode,
      timerSeconds,
      profile,
      count:       questions.length
    });
  } catch (error) {
    if (error instanceof PdfParseError || error instanceof AiServiceError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    return next(error);
  }
});

app.get('/api/interview/current', requireAuth, (req, res) => {
  const interview = req.session.currentInterview;
  if (!interview) {
    return res.json({ active: false });
  }

  const question = interview.questions[interview.currentIndex];
  if (!question) {
    return res.json({ active: false });
  }

  const roleInfo = interview.role === 'resume-tailored'
    ? (interview.roleInfo || { id: 'resume-tailored', title: 'Resume Deep Dive', icon: '📄', color: '#2563eb' })
    : getRoleById(interview.role);

  res.json({
    active:        true,
    interviewId:   interview.id,
    role:          interview.role,
    roleInfo,
    level:         interview.level,
    interviewType: interview.interviewType,
    mode:          interview.mode,
    timerSeconds:  interview.timerSeconds || 0,
    currentIndex:  interview.currentIndex,
    count:         interview.count,
    progress:      Math.round(((interview.currentIndex + 1) / interview.count) * 100),
    question: {
      id:       question.id,
      question: question.question,
      category: question.category,
      tip:      question.tip
    }
  });
});

app.post('/api/interview/answer', requireAuth, async (req, res, next) => {
  const interview = req.session.currentInterview;
  if (!interview) {
    return res.status(400).json({ error: 'No active interview in progress.' });
  }

  const question         = interview.questions[interview.currentIndex];
  const answer           = String(req.body.answer || '').trim();
  const timeTakenSeconds = Number(req.body.timeTakenSeconds) || 0;
  const audioAnalytics   = req.body.audioAnalytics || null;

  if (!question) {
    return res.status(400).json({ error: 'No active question found for this interview.' });
  }
  if (answer.length < 12) {
    return res.status(400).json({ error: 'Please provide a more detailed answer (at least 12 characters).' });
  }

  try {
    const evaluation = await evaluateAnswer(question, answer);

    interview.answers.push({
      questionId:       question.id,
      question:         question.question,
      category:         question.category,
      answer,
      evaluation,
      timeTakenSeconds,
      audioAnalytics
    });
    interview.currentIndex += 1;

    if (interview.currentIndex < interview.count) {
      req.session.currentInterview = interview;
      await saveSession(req);
      return res.json({
        completed:    false,
        currentIndex: interview.currentIndex,
        count:        interview.count,
        progress:     Math.round(((interview.currentIndex + 1) / interview.count) * 100)
      });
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
      mode:          interview.mode || 'text',
      timerSeconds:  interview.timerSeconds || 0,
      startedAt:     interview.startedAt,
      completedAt:   new Date().toISOString(),
      overallScore,
      answers:       interview.answers
    };

    await saveInterview(completed);
    delete req.session.currentInterview;
    await saveSession(req);

    return res.json({
      completed: true,
      resultId: completed.id
    });
  } catch (error) {
    if (error instanceof PdfParseError || error instanceof AiServiceError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    return next(error);
  }
});

app.post('/api/interview/quit', requireAuth, async (req, res, next) => {
  try {
    delete req.session.currentInterview;
    await saveSession(req);
    res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

app.get('/api/result/:id', requireAuth, async (req, res, next) => {
  try {
    const interview = await findInterviewById(req.params.id);
    if (!interview || interview.userId !== req.session.userId) {
      return res.status(404).json({ error: 'Result report not found' });
    }
    const roleInfo = interview.role === 'resume-tailored'
      ? { id: 'resume-tailored', title: 'Resume-Tailored Deep Dive', icon: '📄', category: 'Personalized Portfolio', color: '#2563eb', badge: 'Resume-Based' }
      : getRoleById(interview.role);
    return res.json({ interview, roleInfo });
  } catch (error) {
    return next(error);
  }
});

// ── Authenticated Peer Interview Rooms (Token-Minting + Metadata) ───────────
app.post('/api/peer/rooms', requireAuth, async (req, res, next) => {
  try {
    const status = getPeerRealtimeStatus();
    if (!status.supported) {
      return res.status(503).json({
        error: 'Real-time peer signaling is not configured on this deployment yet. Configure SIGNALING_URL and PEER_TOKEN_SECRET.',
        code: 'PEER_SIGNALING_NOT_CONFIGURED'
      });
    }

    if (!allowRoomCreation(req.session.userId)) {
      return res.status(429).json({
        error: 'Too many rooms created recently. Please wait a few minutes before creating another room.',
        code: 'RATE_LIMITED'
      });
    }

    const role = req.body.role === 'candidate' ? 'candidate' : 'interviewer';
    const roomId = generateRoomCode();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + PEER_TOKEN_TTL_SECONDS * 1000);

    const col = getDB().collection('peer_rooms');
    await col.insertOne({
      roomId,
      hostUserId: req.session.userId,
      hostUsername: req.session.userName,
      participantUserIds: [req.session.userId],
      maxParticipants: 2,
      status: 'open',
      createdAt: now,
      expiresAt
    });

    const token = signPeerToken({
      roomId,
      userId: req.session.userId,
      username: req.session.userName,
      role,
      isHost: true
    });

    await saveSession(req);
    return res.status(201).json({
      roomId,
      token,
      signalingUrl: isVercel ? getSignalingUrl() : '',
      iceServers: getIceServersConfig(),
      role,
      isHost: true,
      expiresAt: expiresAt.toISOString()
    });
  } catch (error) {
    return next(error);
  }
});

app.post('/api/peer/rooms/:roomId/join', requireAuth, async (req, res, next) => {
  try {
    const status = getPeerRealtimeStatus();
    if (!status.supported) {
      return res.status(503).json({
        error: 'Real-time peer signaling is not configured on this deployment yet. Configure SIGNALING_URL and PEER_TOKEN_SECRET.',
        code: 'PEER_SIGNALING_NOT_CONFIGURED'
      });
    }

    const roomId = normalizeRoomCode(req.params.roomId);
    if (!isValidRoomCode(roomId)) {
      return res.status(400).json({
        error: 'Invalid room code format.',
        code: 'INVALID_ROOM_CODE'
      });
    }

    const col = getDB().collection('peer_rooms');
    const room = await col.findOne({ roomId });
    if (!room) {
      return res.status(404).json({
        error: 'Interview room not found or has expired. Ask your partner for a fresh invite link.',
        code: 'ROOM_NOT_FOUND'
      });
    }

    if (room.status === 'ended') {
      return res.status(410).json({
        error: 'This interview room has already ended.',
        code: 'ROOM_ENDED'
      });
    }

    if (room.expiresAt && new Date(room.expiresAt).getTime() <= Date.now()) {
      return res.status(410).json({
        error: 'This interview room has expired.',
        code: 'ROOM_EXPIRED'
      });
    }

    const userId = req.session.userId;
    const isHost = room.hostUserId === userId;
    const existingParticipants = Array.isArray(room.participantUserIds) ? room.participantUserIds : [];
    const alreadyMember = existingParticipants.includes(userId);

    if (!alreadyMember && existingParticipants.length >= (room.maxParticipants || 2)) {
      return res.status(403).json({
        error: 'This interview room is restricted to its 2 assigned participants.',
        code: 'ROOM_FULL'
      });
    }

    if (!alreadyMember) {
      await col.updateOne(
        { roomId },
        { $addToSet: { participantUserIds: userId } }
      );
    }

    const role = req.body.role === 'interviewer' || req.body.role === 'candidate'
      ? req.body.role
      : (isHost ? 'interviewer' : 'candidate');

    const token = signPeerToken({
      roomId,
      userId,
      username: req.session.userName,
      role,
      isHost
    });

    await saveSession(req);
    return res.json({
      roomId,
      token,
      signalingUrl: isVercel ? getSignalingUrl() : '',
      iceServers: getIceServersConfig(),
      role,
      isHost,
      expiresAt: room.expiresAt instanceof Date ? room.expiresAt.toISOString() : room.expiresAt
    });
  } catch (error) {
    return next(error);
  }
});

app.post('/api/peer/rooms/:roomId/end', requireAuth, async (req, res, next) => {
  try {
    const roomId = normalizeRoomCode(req.params.roomId);
    if (!isValidRoomCode(roomId)) {
      return res.status(400).json({ error: 'Invalid room code format.', code: 'INVALID_ROOM_CODE' });
    }

    const col = getDB().collection('peer_rooms');
    const room = await col.findOne({ roomId });
    if (!room) {
      return res.status(404).json({ error: 'Interview room not found.', code: 'ROOM_NOT_FOUND' });
    }

    if (room.hostUserId !== req.session.userId) {
      return res.status(403).json({ error: 'Only the room host can end the interview.', code: 'FORBIDDEN' });
    }

    await col.updateOne(
      { roomId },
      { $set: { status: 'ended', endedAt: new Date() } }
    );

    return res.json({ success: true, roomId });
  } catch (error) {
    return next(error);
  }
});

// Unknown API routes return JSON 404
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API endpoint not found' });
});

// ── Serve React Frontend Build (Standalone Node mode) ───────────────────────
const clientDist = path.join(__dirname, 'client', 'dist');
if (!isVercel && fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
} else if (!isVercel) {
  app.use((req, res) => {
    res.send('React frontend is running in development mode via Vite on port 5173. Please open http://localhost:5173');
  });
}

// ── Global JSON Error Handler ───────────────────────────────────────────────
app.use((err, req, res, _next) => {
  if (err && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'Uploaded file exceeds the 10MB limit.', code: 'FILE_TOO_LARGE' });
  }
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: 'Invalid file upload request. Please upload a single PDF under 10MB.', code: err.code || 'UPLOAD_ERROR' });
  }
  if (err instanceof PdfParseError || err instanceof AiServiceError) {
    return res.status(err.statusCode).json({ error: err.message, code: err.code });
  }

  const statusCode = Number.isInteger(err?.statusCode) ? err.statusCode : 500;
  console.error(`[${statusCode}] ${req.method} ${req.originalUrl}:`, err?.message || err);

  const payload = {
    error: statusCode >= 500 && isProduction && !err?.code
      ? 'Internal server error'
      : (err?.message || 'Internal server error')
  };
  if (err?.code) payload.code = err.code;

  return res.status(statusCode).json(payload);
});

// ── Standalone HTTP Server + Shared Socket.IO Peer Signaling ────────────────
if (require.main === module && !isVercel) {
  const server = http.createServer(app);
  attachPeerSignaling(server, {
    allowedOrigins: Array.from(getAllowedOrigins()),
    getTokenSecret: getPeerTokenSecret,
    isProduction
  });

  connectDB()
    .then(() => {
      server.listen(PORT, () => {
        console.log(`InterviewRoom backend API & Socket.io running at http://localhost:${PORT}`);
        if (!isGeminiConfigured()) {
          console.warn('GEMINI_API_KEY is not configured. AI evaluation and resume analysis endpoints will return 503 until set.');
        }
        if (!isSessionSecretConfigured()) {
          console.warn('SESSION_SECRET is missing or placeholder. Using development secret (set a strong secret for production).');
        }
      });
    })
    .catch((err) => {
      console.error('Failed to start server:', err.message);
      process.exit(1);
    });
}

// Export Express app for Vercel Serverless Functions
module.exports = app;
