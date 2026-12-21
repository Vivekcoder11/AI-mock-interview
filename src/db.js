/**
 * src/db.js
 * MongoDB connection singleton.
 * Call connectDB() once at app startup; use getDB() everywhere else.
 */

'use strict';

const { MongoClient } = require('mongodb');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017';
const DB_NAME     = process.env.MONGODB_DB   || 'interviewroom';

let _client = null;
let _db     = null;

/**
 * Connect to MongoDB and cache the client + db handle.
 * Idempotent: safe to call multiple times.
 * @returns {Promise<import('mongodb').Db>}
 */
async function connectDB() {
  if (_db) return _db;

  try {
    _client = new MongoClient(MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,   // fail fast if mongod is unreachable
      connectTimeoutMS: 10000,
    });

    await _client.connect();
    _db = _client.db(DB_NAME);
    console.log(`✅  MongoDB connected → ${DB_NAME}`);

    // ── Indexes ────────────────────────────────────────────────────────
    // users: unique, case-insensitive username lookup
    await _db.collection('users').createIndex(
      { username: 1 },
      { unique: true, collation: { locale: 'en', strength: 2 } }
    );

    // users: lookup by googleId or email
    await _db.collection('users').createIndex({ googleId: 1 }, { sparse: true, unique: true });
    await _db.collection('users').createIndex({ email: 1 }, { sparse: true });

    // interviews: fast per-user queries + id lookup
    await _db.collection('interviews').createIndex({ userId: 1, completedAt: -1 });
    await _db.collection('interviews').createIndex({ id: 1 }, { unique: true });

    return _db;
  } catch (err) {
    console.error('❌  MongoDB connection failed:', err.message);
    console.error('   Make sure MongoDB is running and MONGODB_URI is set in .env');
    process.exit(1);
  }
}

/**
 * Return the cached db handle (throws if connectDB was never called).
 * @returns {import('mongodb').Db}
 */
function getDB() {
  if (!_db) {
    throw new Error('Database not initialised — call connectDB() first.');
  }
  return _db;
}

/**
 * Gracefully close the connection (useful for tests / migrations).
 */
async function closeDB() {
  if (_client) {
    await _client.close();
    _client = null;
    _db     = null;
  }
}

module.exports = { connectDB, getDB, closeDB };
