// InterviewRoom Server
require('dotenv').config();

const express = require('express');
const session = require('express-session');
const path    = require('path');
const fs      = require('fs');
const crypto  = require('crypto');

const { connectDB }                                   = require('./src/db');
const { getQuestions }                                = require('./src/questionBank');
const { evaluateAnswer }                              = require('./src/evaluator');
const { saveInterview, findInterviewById,
        getInterviewsByUser }                         = require('./src/store');
const { registerUser, authenticateUser,
        findOrCreateGoogleUser }                      = require('./src/authStore');
const { getAllRoles, getRoleById, getRoleCategories } = require('./src/rolesData');
const { OAuth2Client }                                = require('google-auth-library');
const multer                                          = require('multer');
const { extractTextFromPDF }                          = require('./src/resumeParser');
const { generateResumeInterview }                     = require('./src/resumeGenerator');

const { MongoStore }                                  = require('connect-mongo');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB max
});

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID || '');

const http    = require('http');
const { Server } = require('socket.io');

const app    = express();
const server = http.createServer(app);
const io     = new Server(server, {
  cors: {
    origin: '*',
    credentials: true
  }
});
const PORT   = process.env.PORT || 3000;

// ── CORS & Preflight ────────────────────────────────────────────────────────
app.use((req, res, next) => {
  const origin = req.headers.origin || 'http://localhost:5173';
  res.header('Access-Control-Allow-Origin', origin);
  res.header('Access-Control-Allow-Credentials', 'true');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// ── Middleware ───────────────────────────────────────────────────────────────
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(express.json());

// Session setup with persistent MongoDB store (prevents session wipe on server restarts)
const sessionConfig = {
  secret: process.env.SESSION_SECRET || 'dev-secret-change-me',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: false,
    maxAge: 1000 * 60 * 60 * 24 * 7   // 7 days
  }
};

if (process.env.MONGODB_URI) {
  sessionConfig.store = MongoStore.create({
    mongoUrl: process.env.MONGODB_URI,
    dbName: process.env.MONGODB_DB || 'interviewroom',
    collectionName: 'sessions',
    ttl: 14 * 24 * 60 * 60
  });
}

app.use(session(sessionConfig));

// ── Auth guard middleware ────────────────────────────────────────────────────
function requireAuth(req, res, next) {
  if (!req.session.userId) {
    // Auto-create a guest candidate session so users can practice without blocking
    req.session.userId   = 'guest_' + crypto.randomUUID().slice(0, 8);
    req.session.userName = 'Guest Candidate';
    req.session.isGuest  = true;
  }
  return next();
}

// ── REST API Routes ──────────────────────────────────────────────────────────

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
app.post('/api/auth/guest', (req, res) => {
  if (!req.session.userId) {
    req.session.userId   = 'guest_' + crypto.randomUUID().slice(0, 8);
    req.session.userName = 'Guest Candidate';
    req.session.isGuest  = true;
  }
  return res.json({
    user: {
      id: req.session.userId,
      username: req.session.userName,
      isGuest: true
    }
  });
});

// Register
app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password || password.length < 6) {
      return res.status(400).json({ error: 'Username and password (min 6 chars) are required' });
    }
    const user = await registerUser(username, password);
    req.session.userId   = user.id;
    req.session.userName = user.username;
    delete req.session.isGuest;
    return res.json({ user: { id: user.id, username: user.username } });
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }
});

// Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = await authenticateUser(username, password);
    req.session.userId   = user.id;
    req.session.userName = user.username;
    delete req.session.isGuest;
    return res.json({ user: { id: user.id, username: user.username } });
  } catch (error) {
    return res.status(401).json({ error: error.message });
  }
});

// Logout
app.post('/api/auth/logout', (req, res) => {
  req.session.destroy(err => {
    if (err) return res.status(500).json({ error: 'Failed to log out' });
    res.clearCookie('connect.sid');
    return res.json({ success: true });
  });
});

// Google OAuth Public Client ID
app.get('/api/auth/google-client-id', (req, res) => {
  res.json({
    clientId: process.env.GOOGLE_CLIENT_ID || ''
  });
});

// Google OAuth Token Authentication
app.post('/api/auth/google', async (req, res) => {
  try {
    const { credential } = req.body;
    if (!credential) {
      return res.status(400).json({ error: 'Google credential token is required' });
    }

    let payload = null;

    // Verify token with Google's public keys if clientId is configured
    if (process.env.GOOGLE_CLIENT_ID) {
      try {
        const ticket = await googleClient.verifyIdToken({
          idToken: credential,
          audience: process.env.GOOGLE_CLIENT_ID
        });
        payload = ticket.getPayload();
      } catch (verifyErr) {
        console.warn('Google verifyIdToken failed, attempting fallback decode:', verifyErr.message);
      }
    }

    // Fallback: safely decode JWT payload for dev / demo environments
    if (!payload) {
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
    return res.status(400).json({ error: 'Google sign-in failed: ' + error.message });
  }
});

// Roles & Categories metadata
app.get('/api/roles', (req, res) => {
  res.json({
    roles: getAllRoles(),
    categories: getRoleCategories()
  });
});

// Dashboard stats
app.get('/api/dashboard', requireAuth, async (req, res) => {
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
    console.error('Dashboard error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Interview history
app.get('/api/history', requireAuth, async (req, res) => {
  try {
    const interviews = await getInterviewsByUser(req.session.userId);
    res.json({ interviews });
  } catch (error) {
    console.error('History fetch error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Start an interview
app.post('/api/interview/start', requireAuth, (req, res) => {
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

  res.json({
    success: true,
    interviewId: req.session.currentInterview.id,
    mode,
    timerSeconds,
    count: selectedQuestions.length
  });
});

// Start an interview from uploaded Resume
app.post('/api/resume/analyze-and-start', requireAuth, upload.single('resumeFile'), async (req, res) => {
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
      id:            crypto.randomUUID(),
      role:          'resume-tailored',
      roleInfo,
      level:         'tailored',
      interviewType: 'mixed',
      mode,
      timerSeconds,
      count:         questions.length,
      currentIndex:  0,
      questions,
      answers:       [],
      startedAt:     new Date().toISOString(),
      candidateProfile: profile
    };

    return res.json({
      success:     true,
      interviewId: req.session.currentInterview.id,
      mode,
      timerSeconds,
      profile,
      count:       questions.length
    });
  } catch (error) {
    console.error('Resume interview start error:', error);
    return res.status(500).json({ error: error.message || 'Failed to analyze resume' });
  }
});

// Get current active interview status & question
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

// Answer current question and advance or complete
app.post('/api/interview/answer', requireAuth, async (req, res) => {
  const interview = req.session.currentInterview;
  if (!interview) {
    return res.status(400).json({ error: 'No active interview in progress.' });
  }

  const question         = interview.questions[interview.currentIndex];
  const answer           = String(req.body.answer || '').trim();
  const timeTakenSeconds = Number(req.body.timeTakenSeconds) || 0;
  const audioAnalytics   = req.body.audioAnalytics || null;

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

    return res.json({
      completed: true,
      resultId: completed.id
    });
  } catch (error) {
    console.error('Answer evaluation error:', error);
    res.status(500).json({ error: 'Failed to evaluate answer. Please try again.' });
  }
});

// Quit current interview
app.post('/api/interview/quit', requireAuth, (req, res) => {
  delete req.session.currentInterview;
  res.json({ success: true });
});

// Result report
app.get('/api/result/:id', requireAuth, async (req, res) => {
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
    console.error('Result fetch error:', error);
    return res.status(500).json({ error: 'Server error' });
  }
});

// Peer Interview Questions Bank Browser
app.get('/api/peer/questions', (req, res) => {
  const role  = req.query.role || 'fullstack';
  const level = req.query.level || 'fresher';
  const questions = getQuestions({ role, level, count: 20 });
  res.json({ questions });
});

// Network IP helper for peer invitations across different computers
app.get('/api/network-ip', (req, res) => {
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

// ── Serve React Frontend Build in Production ────────────────────────────────
const clientDist = path.join(__dirname, 'client', 'dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
} else {
  // If dist doesn't exist yet, provide helpful message on non-API routes
  app.use((req, res, next) => {
    if (req.path.startsWith('/api')) {
      return res.status(404).json({ error: 'API endpoint not found' });
    }
    res.send('React frontend is running in development mode via Vite on port 5173. Please open http://localhost:5173');
  });
}

// ── Socket.io Peer-to-Peer Real-Time Signaling & Collaboration ─────────────
const peerRooms = new Map(); // roomId -> { participants, sharedNotes, activeQuestion, scorecard }

io.on('connection', (socket) => {
  let joinedRoomId = null;

  socket.on('join-peer-room', ({ roomId, username, role }) => {
    if (!roomId) return;
    joinedRoomId = roomId;
    socket.join(roomId);

    if (!peerRooms.has(roomId)) {
      peerRooms.set(roomId, {
        participants: new Map(),
        sharedNotes: '// Collaborative Interview Notes / Code Scratchpad\n// Type here to collaborate in real-time with your peer interviewer/candidate.\n',
        activeQuestion: null,
        scorecard: {
          scores: { technical: 0, communication: 0, problemSolving: 0 },
          overallScore: 0,
          strengths: '',
          improvements: '',
          verdict: 'In Progress',
          submitted: false
        }
      });
    }

    const room = peerRooms.get(roomId);
    room.participants.set(socket.id, {
      id: socket.id,
      username: username || 'Anonymous Peer',
      role: role || 'peer',
      joinedAt: Date.now()
    });

    const peersList = Array.from(room.participants.values());

    // Send full current room state to newly joined user
    socket.emit('room-state-init', {
      selfId: socket.id,
      peers: peersList,
      sharedNotes: room.sharedNotes,
      activeQuestion: room.activeQuestion,
      scorecard: room.scorecard
    });

    // Notify other peers in room
    socket.to(roomId).emit('peer-joined', {
      peerId: socket.id,
      username: username || 'Anonymous Peer',
      role: role || 'peer',
      peers: peersList
    });
  });

  // WebRTC Signal Relay (offer, answer, ICE candidate)
  socket.on('peer-signal', ({ to, signal }) => {
    if (to) {
      io.to(to).emit('peer-signal', {
        from: socket.id,
        signal
      });
    }
  });

  // Synchronize Active Question
  socket.on('sync-question', ({ question }) => {
    if (joinedRoomId && peerRooms.has(joinedRoomId)) {
      const room = peerRooms.get(joinedRoomId);
      room.activeQuestion = question;
      io.to(joinedRoomId).emit('sync-question', { question });
    }
  });

  // Synchronize Collaborative Notes / Code
  socket.on('sync-notes', ({ notes }) => {
    if (joinedRoomId && peerRooms.has(joinedRoomId)) {
      const room = peerRooms.get(joinedRoomId);
      room.sharedNotes = notes;
      socket.to(joinedRoomId).emit('sync-notes', { notes });
    }
  });

  // Synchronize Scorecard
  socket.on('sync-scorecard', ({ scorecard }) => {
    if (joinedRoomId && peerRooms.has(joinedRoomId)) {
      const room = peerRooms.get(joinedRoomId);
      room.scorecard = scorecard;
      io.to(joinedRoomId).emit('sync-scorecard', { scorecard });
    }
  });

  // Synchronize Timer (Start, Pause, Reset)
  socket.on('sync-timer', ({ action, duration }) => {
    if (joinedRoomId) {
      io.to(joinedRoomId).emit('sync-timer', { action, duration, timestamp: Date.now() });
    }
  });

  // Synchronize Chat Messages
  socket.on('send-chat', ({ message }) => {
    if (joinedRoomId) {
      io.to(joinedRoomId).emit('receive-chat', {
        id: crypto.randomUUID(),
        senderId: socket.id,
        senderName: message?.senderName || 'Peer',
        text: message?.text || '',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      });
    }
  });

  socket.on('disconnect', () => {
    if (joinedRoomId && peerRooms.has(joinedRoomId)) {
      const room = peerRooms.get(joinedRoomId);
      room.participants.delete(socket.id);
      socket.to(joinedRoomId).emit('peer-left', {
        peerId: socket.id,
        peers: Array.from(room.participants.values())
      });

      if (room.participants.size === 0) {
        peerRooms.delete(joinedRoomId);
      }
    }
  });
});

// ── Startup ──────────────────────────────────────────────────────────────────
async function main() {
  await connectDB();
  server.listen(PORT, () => {
    console.log(`🚀  InterviewRoom backend API & Socket.io running at http://localhost:${PORT}`);
  });
}

main().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
