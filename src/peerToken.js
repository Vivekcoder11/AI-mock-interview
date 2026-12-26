'use strict';

/**
 * src/peerToken.js
 * Stateless HMAC-SHA256 room join tokens shared between the Vercel API
 * (token issuer) and the standalone Socket.IO signaling service (verifier).
 * Avoids cross-origin cookie issues and keeps DB secrets off the signaling host.
 */

const crypto = require('crypto');

const PEER_TOKEN_TTL_SECONDS = 2 * 60 * 60; // 2 hours
const ROOM_CODE_REGEX = /^MOCK-[A-Z0-9]{4,16}$/;

const PLACEHOLDER_SECRET_PATTERNS = [
  /^replace[_-]/i,
  /^your[_-]/i,
  /^dev-secret/i,
  /^<.*>$/
];

function isProductionEnv() {
  return process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
}

function getRawPeerTokenSecret() {
  return String(process.env.PEER_TOKEN_SECRET || '').trim();
}

function isPeerTokenSecretConfigured() {
  const secret = getRawPeerTokenSecret();
  if (!secret || secret.length < 16) return false;
  return !PLACEHOLDER_SECRET_PATTERNS.some((p) => p.test(secret));
}

function getPeerTokenSecret() {
  if (isPeerTokenSecretConfigured()) {
    return getRawPeerTokenSecret();
  }
  if (!isProductionEnv()) {
    // Stable local-dev fallback so `npm run dev` works without extra env setup.
    const sessionSecret = String(process.env.SESSION_SECRET || '').trim();
    return sessionSecret || 'dev-only-peer-token-secret-change-in-production';
  }
  return '';
}

function generateRoomCode() {
  // 12 uppercase hex chars = 48 bits (~281 trillion combinations).
  return 'MOCK-' + crypto.randomBytes(6).toString('hex').toUpperCase();
}

function normalizeRoomCode(roomId) {
  return String(roomId || '').trim().toUpperCase();
}

function isValidRoomCode(roomId) {
  return ROOM_CODE_REGEX.test(normalizeRoomCode(roomId));
}

function signPeerToken({ roomId, userId, username, role, isHost = false }, ttlSeconds = PEER_TOKEN_TTL_SECONDS) {
  const secret = getPeerTokenSecret();
  if (!secret) {
    const err = new Error(
      'Peer signaling secret is not configured: set PEER_TOKEN_SECRET (min 16 characters) in your environment variables.'
    );
    err.statusCode = 503;
    err.code = 'PEER_TOKEN_SECRET_MISSING';
    throw err;
  }

  const normalizedRoom = normalizeRoomCode(roomId);
  if (!isValidRoomCode(normalizedRoom)) {
    const err = new Error('Invalid room code format.');
    err.statusCode = 400;
    err.code = 'INVALID_ROOM_CODE';
    throw err;
  }

  const now = Math.floor(Date.now() / 1000);
  const payload = {
    roomId: normalizedRoom,
    userId: String(userId || '').slice(0, 128),
    username: String(username || 'Peer Candidate').trim().slice(0, 64) || 'Peer Candidate',
    role: role === 'interviewer' ? 'interviewer' : 'candidate',
    isHost: Boolean(isHost),
    iat: now,
    exp: now + Math.max(60, Math.min(ttlSeconds, 24 * 60 * 60))
  };

  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');

  return `${encodedPayload}.${signature}`;
}

function verifyPeerToken(token, explicitSecret = null) {
  const secret = explicitSecret || getPeerTokenSecret();
  if (!secret) {
    return { valid: false, error: 'Signaling token secret is not configured.' };
  }

  if (typeof token !== 'string' || !token.includes('.')) {
    return { valid: false, error: 'Missing or malformed peer room token.' };
  }

  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false, error: 'Malformed peer room token.' };
  }

  const [encodedPayload, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');

  const providedBuf = Buffer.from(providedSig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (providedBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return { valid: false, error: 'Invalid peer room token signature.' };
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
  } catch {
    return { valid: false, error: 'Corrupt peer room token payload.' };
  }

  const now = Math.floor(Date.now() / 1000);
  if (!payload || typeof payload.exp !== 'number' || payload.exp <= now) {
    return { valid: false, error: 'Peer room token has expired. Please rejoin the room.' };
  }

  if (!isValidRoomCode(payload.roomId) || !payload.userId) {
    return { valid: false, error: 'Peer room token is missing required claims.' };
  }

  return {
    valid: true,
    payload: {
      roomId: normalizeRoomCode(payload.roomId),
      userId: String(payload.userId),
      username: String(payload.username || 'Peer Candidate').slice(0, 64),
      role: payload.role === 'interviewer' ? 'interviewer' : 'candidate',
      isHost: Boolean(payload.isHost),
      exp: payload.exp
    }
  };
}

module.exports = {
  PEER_TOKEN_TTL_SECONDS,
  isPeerTokenSecretConfigured,
  getPeerTokenSecret,
  generateRoomCode,
  normalizeRoomCode,
  isValidRoomCode,
  signPeerToken,
  verifyPeerToken
};
