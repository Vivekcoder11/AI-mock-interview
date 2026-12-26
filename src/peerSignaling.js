'use strict';

/**
 * src/peerSignaling.js
 * Shared, authenticated Socket.IO signaling and collaboration engine.
 * Mounted directly inside server.js for local development AND inside
 * signaling-server/index.js for standalone free-tier hosting (Render).
 */

const crypto = require('crypto');
const { verifyPeerToken, getPeerTokenSecret } = require('./peerToken');

const MAX_PARTICIPANTS_PER_ROOM = 2;
const ROOM_IDLE_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const MAX_CHAT_LENGTH = 2000;
const MAX_NOTES_LENGTH = 50000;
const MAX_SIGNAL_BYTES = 64 * 1024;
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;

function defaultNotes() {
  return '// Collaborative Interview Notes / Code Scratchpad\n// Type here to collaborate in real-time with your peer interviewer/candidate.\n';
}

function defaultScorecard() {
  return {
    scores: { technical: 80, communication: 80, problemSolving: 80 },
    overallScore: 80,
    strengths: '',
    improvements: '',
    verdict: 'Pending',
    submitted: false
  };
}

function createRateLimiter({ maxEvents, windowMs }) {
  const buckets = new Map();

  function allow(key) {
    const now = Date.now();
    let entry = buckets.get(key);
    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      buckets.set(key, entry);
    }
    entry.count += 1;
    return entry.count <= maxEvents;
  }

  function remove(key) {
    buckets.delete(key);
  }

  function cleanup() {
    const now = Date.now();
    for (const [key, entry] of buckets.entries()) {
      if (now >= entry.resetAt) buckets.delete(key);
    }
  }

  return { allow, remove, cleanup };
}

function isOriginAllowed(origin, allowedOriginsSet, isProduction) {
  // Non-browser clients (e.g., automated verification / health checks) omit Origin.
  if (!origin) return !isProduction;
  const normalized = String(origin).trim().replace(/\/$/, '');
  if (allowedOriginsSet.has(normalized)) return true;
  if (!isProduction && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(normalized)) {
    return true;
  }
  return false;
}

function sanitizeScorecard(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const clamp = (v) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(100, Math.round(n)));
  };
  const scores = {
    technical: clamp(raw.scores?.technical),
    communication: clamp(raw.scores?.communication),
    problemSolving: clamp(raw.scores?.problemSolving)
  };
  const overallScore = Math.round((scores.technical + scores.communication + scores.problemSolving) / 3);
  return {
    scores,
    overallScore,
    strengths: String(raw.strengths || '').slice(0, 2000),
    improvements: String(raw.improvements || '').slice(0, 2000),
    verdict: String(raw.verdict || 'Pending').slice(0, 64),
    submitted: Boolean(raw.submitted)
  };
}

function sanitizeQuestion(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const questionText = String(raw.question || '').trim().slice(0, 1000);
  if (!questionText) return null;
  return {
    id: String(raw.id || crypto.randomUUID()).slice(0, 64),
    question: questionText,
    category: String(raw.category || 'technical').slice(0, 48),
    role: String(raw.role || '').slice(0, 48),
    tip: String(raw.tip || '').slice(0, 600)
  };
}

function isValidSignal(signal) {
  if (!signal || typeof signal !== 'object') return false;
  let size = 0;
  try {
    size = Buffer.byteLength(JSON.stringify(signal), 'utf8');
  } catch {
    return false;
  }
  if (size > MAX_SIGNAL_BYTES) return false;

  if (signal.type === 'offer' || signal.type === 'answer') {
    return typeof signal.sdp === 'string' && signal.sdp.length > 0;
  }
  if (signal.candidate && typeof signal.candidate === 'object') {
    return typeof signal.candidate.candidate === 'string';
  }
  return false;
}

function attachPeerSignaling(httpServer, {
  allowedOrigins = [],
  getTokenSecret = getPeerTokenSecret,
  isProduction = process.env.NODE_ENV === 'production'
} = {}) {
  const { Server } = require('socket.io');

  const allowedOriginsSet = new Set(
    allowedOrigins
      .map((o) => String(o || '').trim().replace(/\/$/, ''))
      .filter(Boolean)
  );

  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (isOriginAllowed(origin, allowedOriginsSet, isProduction)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by signaling CORS policy.'));
      },
      credentials: true
    },
    maxHttpBufferSize: 128 * 1024, // 128KB ceiling per Socket.IO packet
    pingTimeout: 25000,
    pingInterval: 20000
  });

  // roomId -> { participants: Map<socketId, peer>, sharedNotes, activeQuestion, scorecard, ended, lastActivityAt, createdAt }
  const peerRooms = new Map();
  const endedRooms = new Map(); // roomId -> endedAt timestamp (blocks rejoin)

  const signalLimiter = createRateLimiter({ maxEvents: 120, windowMs: 10000 });
  const chatLimiter = createRateLimiter({ maxEvents: 25, windowMs: 10000 });
  const notesLimiter = createRateLimiter({ maxEvents: 60, windowMs: 10000 });
  const miscLimiter = createRateLimiter({ maxEvents: 30, windowMs: 10000 });

  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [roomId, room] of peerRooms.entries()) {
      const inactiveMs = now - room.lastActivityAt;
      if (inactiveMs > ROOM_IDLE_TTL_MS && room.participants.size === 0) {
        peerRooms.delete(roomId);
      }
    }
    for (const [roomId, endedAt] of endedRooms.entries()) {
      if (now - endedAt > ROOM_IDLE_TTL_MS) {
        endedRooms.delete(roomId);
      }
    }
    signalLimiter.cleanup();
    chatLimiter.cleanup();
    notesLimiter.cleanup();
    miscLimiter.cleanup();
  }, CLEANUP_INTERVAL_MS);
  if (typeof cleanupTimer.unref === 'function') cleanupTimer.unref();

  // ── Handshake authentication middleware ──────────────────────────────────
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    const verification = verifyPeerToken(token, getTokenSecret());
    if (!verification.valid) {
      const err = new Error(verification.error || 'Unauthorized');
      err.data = { code: 'UNAUTHORIZED' };
      return next(err);
    }

    const peer = verification.payload;
    if (endedRooms.has(peer.roomId)) {
      const err = new Error('This interview room has already ended.');
      err.data = { code: 'ROOM_ENDED' };
      return next(err);
    }

    socket.data.peer = peer;
    return next();
  });

  function getPeersList(room) {
    return Array.from(room.participants.values()).map((p) => ({
      id: p.id,
      userId: p.userId,
      username: p.username,
      role: p.role,
      isHost: p.isHost,
      joinedAt: p.joinedAt
    }));
  }

  io.on('connection', (socket) => {
    const peerClaims = socket.data.peer;
    const roomId = peerClaims.roomId;

    // Auto-join room from validated token claims (or also support explicit join-peer-room event).
    function joinRoom(requestedRole) {
      if (endedRooms.has(roomId)) {
        socket.emit('room-error', { code: 'ROOM_ENDED', message: 'This interview room has ended.' });
        socket.disconnect(true);
        return false;
      }

      if (!peerRooms.has(roomId)) {
        peerRooms.set(roomId, {
          participants: new Map(),
          sharedNotes: defaultNotes(),
          activeQuestion: null,
          scorecard: defaultScorecard(),
          chatHistory: [],
          createdAt: Date.now(),
          lastActivityAt: Date.now()
        });
      }

      const room = peerRooms.get(roomId);
      room.lastActivityAt = Date.now();

      // If this same user is reconnecting (e.g. page refresh), replace their stale socket cleanly.
      for (const [existingSocketId, existingPeer] of room.participants.entries()) {
        if (existingPeer.userId === peerClaims.userId && existingSocketId !== socket.id) {
          room.participants.delete(existingSocketId);
          const staleSocket = io.sockets.sockets.get(existingSocketId);
          if (staleSocket) staleSocket.disconnect(true);
        }
      }

      if (!room.participants.has(socket.id) && room.participants.size >= MAX_PARTICIPANTS_PER_ROOM) {
        socket.emit('room-error', {
          code: 'ROOM_FULL',
          message: 'This interview room already has 2 active participants.'
        });
        socket.disconnect(true);
        return false;
      }

      const activeRole = requestedRole === 'interviewer' || requestedRole === 'candidate'
        ? requestedRole
        : peerClaims.role;

      socket.join(roomId);
      room.participants.set(socket.id, {
        id: socket.id,
        userId: peerClaims.userId,
        username: peerClaims.username,
        role: activeRole,
        isHost: peerClaims.isHost,
        joinedAt: Date.now()
      });

      const peersList = getPeersList(room);
      socket.emit('room-state-init', {
        selfId: socket.id,
        roomId,
        isHost: peerClaims.isHost,
        peers: peersList,
        sharedNotes: room.sharedNotes,
        activeQuestion: room.activeQuestion,
        scorecard: room.scorecard,
        chatHistory: room.chatHistory
      });

      socket.to(roomId).emit('peer-joined', {
        peerId: socket.id,
        userId: peerClaims.userId,
        username: peerClaims.username,
        role: activeRole,
        isHost: peerClaims.isHost,
        peers: peersList
      });

      return true;
    }

    joinRoom(peerClaims.role);

    socket.on('join-peer-room', (payload) => {
      if (!miscLimiter.allow(socket.id)) return;
      const requestedRole = payload?.role;
      joinRoom(requestedRole);
    });

    socket.on('peer-signal', ({ to, signal } = {}) => {
      if (!signalLimiter.allow(socket.id)) return;
      if (typeof to !== 'string' || !isValidSignal(signal)) return;

      const room = peerRooms.get(roomId);
      if (!room || !room.participants.has(socket.id) || !room.participants.has(to) || to === socket.id) {
        return;
      }

      room.lastActivityAt = Date.now();
      io.to(to).emit('peer-signal', {
        from: socket.id,
        signal
      });
    });

    socket.on('sync-question', ({ question } = {}) => {
      if (!miscLimiter.allow(socket.id)) return;
      const room = peerRooms.get(roomId);
      const sanitized = sanitizeQuestion(question);
      if (!room || !room.participants.has(socket.id) || !sanitized) return;

      room.activeQuestion = sanitized;
      room.lastActivityAt = Date.now();
      io.to(roomId).emit('sync-question', { question: sanitized });
    });

    socket.on('sync-notes', ({ notes } = {}) => {
      if (!notesLimiter.allow(socket.id)) return;
      if (typeof notes !== 'string' || notes.length > MAX_NOTES_LENGTH) return;

      const room = peerRooms.get(roomId);
      if (!room || !room.participants.has(socket.id)) return;

      room.sharedNotes = notes;
      room.lastActivityAt = Date.now();
      socket.to(roomId).emit('sync-notes', { notes });
    });

    socket.on('sync-scorecard', ({ scorecard } = {}) => {
      if (!miscLimiter.allow(socket.id)) return;
      const room = peerRooms.get(roomId);
      const sanitized = sanitizeScorecard(scorecard);
      if (!room || !room.participants.has(socket.id) || !sanitized) return;

      room.scorecard = sanitized;
      room.lastActivityAt = Date.now();
      io.to(roomId).emit('sync-scorecard', { scorecard: sanitized });
    });

    socket.on('sync-timer', ({ action } = {}) => {
      if (!miscLimiter.allow(socket.id)) return;
      if (!['start', 'pause', 'reset'].includes(action)) return;

      const room = peerRooms.get(roomId);
      if (!room || !room.participants.has(socket.id)) return;

      room.lastActivityAt = Date.now();
      io.to(roomId).emit('sync-timer', { action, timestamp: Date.now() });
    });

    socket.on('sync-role', ({ role } = {}) => {
      if (!miscLimiter.allow(socket.id)) return;
      if (!['interviewer', 'candidate'].includes(role)) return;

      const room = peerRooms.get(roomId);
      const member = room?.participants.get(socket.id);
      if (!room || !member) return;

      member.role = role;
      room.lastActivityAt = Date.now();
      io.to(roomId).emit('peer-role-updated', {
        peerId: socket.id,
        role,
        peers: getPeersList(room)
      });
    });

    socket.on('send-chat', ({ message } = {}) => {
      if (!chatLimiter.allow(socket.id)) return;
      const text = String(message?.text || '').trim();
      if (!text || text.length > MAX_CHAT_LENGTH) return;

      const room = peerRooms.get(roomId);
      const member = room?.participants.get(socket.id);
      if (!room || !member) return;

      const chatMsg = {
        id: crypto.randomUUID(),
        senderId: socket.id,
        senderUserId: member.userId,
        senderName: member.username,
        text,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      room.chatHistory.push(chatMsg);
      if (room.chatHistory.length > 100) room.chatHistory.shift();
      room.lastActivityAt = Date.now();

      io.to(roomId).emit('receive-chat', chatMsg);
    });

    socket.on('end-interview', () => {
      const room = peerRooms.get(roomId);
      if (!room || !peerClaims.isHost) {
        socket.emit('room-error', {
          code: 'FORBIDDEN',
          message: 'Only the room host can end the interview for everyone.'
        });
        return;
      }

      endedRooms.set(roomId, Date.now());
      io.to(roomId).emit('room-ended', {
        roomId,
        endedBy: peerClaims.username
      });

      for (const sid of Array.from(room.participants.keys())) {
        const s = io.sockets.sockets.get(sid);
        if (s) s.disconnect(true);
      }
      peerRooms.delete(roomId);
    });

    socket.on('disconnect', () => {
      signalLimiter.remove(socket.id);
      chatLimiter.remove(socket.id);
      notesLimiter.remove(socket.id);
      miscLimiter.remove(socket.id);

      const room = peerRooms.get(roomId);
      if (!room || !room.participants.has(socket.id)) return;

      room.participants.delete(socket.id);
      room.lastActivityAt = Date.now();

      socket.to(roomId).emit('peer-left', {
        peerId: socket.id,
        peers: getPeersList(room)
      });

      if (room.participants.size === 0) {
        // Keep room state briefly (up to ROOM_IDLE_TTL_MS cleanup) so a quick refresh can rejoin seamlessly.
        room.lastActivityAt = Date.now();
      }
    });
  });

  function getActiveRoomStats() {
    let participants = 0;
    for (const room of peerRooms.values()) {
      participants += room.participants.size;
    }
    return {
      activeRooms: peerRooms.size,
      activeParticipants: participants
    };
  }

  return { io, getActiveRoomStats };
}

module.exports = {
  attachPeerSignaling,
  MAX_PARTICIPANTS_PER_ROOM
};
