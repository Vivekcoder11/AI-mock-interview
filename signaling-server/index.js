'use strict';

/**
 * signaling-server/index.js
 * Standalone free-tier Socket.IO signaling server for WebRTC peer interview rooms.
 * Requires NO database, Gemini, or Google OAuth secrets — only PEER_TOKEN_SECRET
 * and ALLOWED_ORIGINS.
 */

if (!process.env.RENDER && !process.env.VERCEL) {
  try { require('dotenv').config(); } catch {}
}

const http = require('http');
const express = require('express');
const { attachPeerSignaling } = require('../src/peerSignaling');
const { isPeerTokenSecretConfigured, getPeerTokenSecret } = require('../src/peerToken');

const isProduction = process.env.NODE_ENV === 'production' || Boolean(process.env.RENDER);
const PORT = Number(process.env.PORT) || 4000;

function getAllowedOrigins() {
  const raw = String(process.env.ALLOWED_ORIGINS || '').trim();
  const list = raw
    ? raw.split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean)
    : [];

  if (!isProduction) {
    list.push('http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:3000', 'http://127.0.0.1:3000');
  }

  return Array.from(new Set(list));
}

const app = express();
const server = http.createServer(app);
const allowedOrigins = getAllowedOrigins();

const { getActiveRoomStats } = attachPeerSignaling(server, {
  allowedOrigins,
  getTokenSecret: getPeerTokenSecret,
  isProduction
});

app.get('/', (_req, res) => {
  res.json({
    service: 'interviewroom-signaling',
    status: 'running',
    tokenConfigured: isPeerTokenSecretConfigured()
  });
});

app.get('/health', (_req, res) => {
  const tokenConfigured = isPeerTokenSecretConfigured();
  const healthy = !isProduction || tokenConfigured;
  return res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',
    service: 'interviewroom-signaling',
    environment: isProduction ? 'production' : 'development',
    tokenConfigured,
    allowedOriginsCount: allowedOrigins.length,
    ...getActiveRoomStats()
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`InterviewRoom signaling server listening on port ${PORT}`);
  if (isProduction && !isPeerTokenSecretConfigured()) {
    console.warn('PEER_TOKEN_SECRET is missing or weak — signaling connections will be rejected until configured.');
  }
});
