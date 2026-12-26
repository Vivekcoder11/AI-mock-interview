/**
 * src/db.js
 * Serverless-safe MongoDB connection singleton.
 * Reuses a single MongoClient promise across warm invocations and
 * never terminates the process on connection errors.
 */

'use strict';

const { MongoClient } = require('mongodb');

let _clientPromise = null;
let _initPromise = null;
let _db = null;

function isProductionEnv() {
  return process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
}

function getMongoUri() {
  const uri = String(process.env.MONGODB_URI || '').trim();
  if (uri) return uri;
  if (!isProductionEnv()) {
    return 'mongodb://localhost:27017';
  }
  return '';
}

function getDbName() {
  return String(process.env.MONGODB_DB || 'interviewroom').trim() || 'interviewroom';
}

function isDatabaseConfigured() {
  return Boolean(getMongoUri());
}

/**
 * Return a cached promise resolving to a connected MongoClient.
 * Safe to share with connect-mongo via `clientPromise`.
 * @returns {Promise<import('mongodb').MongoClient>}
 */
function getClientPromise() {
  if (_clientPromise) return _clientPromise;

  const uri = getMongoUri();
  if (!uri) {
    const err = new Error(
      'Database is not configured: MONGODB_URI is missing. Add MONGODB_URI to your environment variables.'
    );
    err.statusCode = 503;
    err.code = 'DB_NOT_CONFIGURED';
    return Promise.reject(err);
  }

  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 5000,
    connectTimeoutMS: 10000,
    maxPoolSize: isProductionEnv() ? 10 : 20
  });

  _clientPromise = client.connect().catch((err) => {
    _clientPromise = null;
    _initPromise = null;
    _db = null;
    err.statusCode = err.statusCode || 503;
    err.code = err.code || 'DB_CONNECTION_FAILED';
    throw err;
  });

  return _clientPromise;
}

/**
 * Connect to MongoDB, ensure indexes exist once per warm process, and return the Db handle.
 * Idempotent and safe for concurrent serverless cold starts.
 * @returns {Promise<import('mongodb').Db>}
 */
async function connectDB() {
  if (_db) return _db;
  if (_initPromise) return _initPromise;

  _initPromise = (async () => {
    const client = await getClientPromise();
    const dbName = getDbName();
    const db = client.db(dbName);

    // ── Indexes (idempotent) ───────────────────────────────────────────
    await db.collection('users').createIndex(
      { username: 1 },
      { unique: true, collation: { locale: 'en', strength: 2 } }
    );
    await db.collection('users').createIndex({ googleId: 1 }, { sparse: true, unique: true });
    await db.collection('users').createIndex({ email: 1 }, { sparse: true });
    await db.collection('interviews').createIndex({ userId: 1, completedAt: -1 });
    await db.collection('interviews').createIndex({ id: 1 }, { unique: true });

    // peer_rooms: fast lookup + automatic MongoDB TTL expiration
    await db.collection('peer_rooms').createIndex({ roomId: 1 }, { unique: true });
    await db.collection('peer_rooms').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });

    _db = db;
    console.log(`MongoDB connected -> ${dbName}`);
    return _db;
  })().catch((err) => {
    _initPromise = null;
    _db = null;
    console.error('MongoDB connection failed:', err.message);
    err.statusCode = err.statusCode || 503;
    err.code = err.code || 'DB_CONNECTION_FAILED';
    throw err;
  });

  return _initPromise;
}

/**
 * Return the cached db handle (throws if connectDB was never called).
 * @returns {import('mongodb').Db}
 */
function getDB() {
  if (!_db) {
    const err = new Error('Database not initialised — call connectDB() first.');
    err.statusCode = 503;
    err.code = 'DB_NOT_INITIALIZED';
    throw err;
  }
  return _db;
}

/**
 * Gracefully close the connection (useful for tests / migrations).
 */
async function closeDB() {
  if (_clientPromise) {
    const client = await _clientPromise.catch(() => null);
    _clientPromise = null;
    _initPromise = null;
    _db = null;
    if (client) {
      await client.close();
    }
  }
}

module.exports = {
  connectDB,
  getDB,
  closeDB,
  getClientPromise,
  getDbName,
  isDatabaseConfigured
};
