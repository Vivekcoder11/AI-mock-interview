'use strict';

/**
 * src/authStore.js
 * User authentication — MongoDB `users` collection.
 * Replaces the previous flat-file JSON implementation.
 */

const crypto   = require('crypto');
const bcrypt   = require('bcryptjs');
const { getDB } = require('./db');

const COLLECTION = 'users';

/**
 * Register a new user.
 * Throws if the username is already taken.
 * @param {string} username
 * @param {string} password  - Plain-text password (will be bcrypt-hashed).
 * @returns {Promise<{id: string, username: string}>}
 */
async function registerUser(username, password) {
  const col = getDB().collection(COLLECTION);

  // Case-insensitive duplicate check (collection index also enforces uniqueness)
  const existing = await col.findOne(
    { username },
    { collation: { locale: 'en', strength: 2 }, projection: { _id: 1 } }
  );
  if (existing) {
    throw new Error('Username already exists');
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const newUser = {
    id:        crypto.randomUUID(),
    username,
    password:  hashedPassword,
    createdAt: new Date().toISOString()
  };

  await col.insertOne({ ...newUser });

  return { id: newUser.id, username: newUser.username };
}

/**
 * Verify credentials and return the user's public profile.
 * Throws if credentials are invalid.
 * @param {string} username
 * @param {string} password  - Plain-text password to verify.
 * @returns {Promise<{id: string, username: string}>}
 */
async function authenticateUser(username, password) {
  const col = getDB().collection(COLLECTION);

  const user = await col.findOne(
    { username },
    { collation: { locale: 'en', strength: 2 } }
  );

  if (!user) {
    throw new Error('Invalid username or password');
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    throw new Error('Invalid username or password');
  }

  return { id: user.id, username: user.username };
}

/**
 * Find or create a user logging in via Google OAuth.
 * @param {{ googleId: string, email: string, name: string, picture?: string }} profile
 * @returns {Promise<{id: string, username: string, email: string, avatar?: string}>}
 */
async function findOrCreateGoogleUser({ googleId, email, name, picture }) {
  const col = getDB().collection(COLLECTION);

  // 1. Check if user already exists by googleId
  let user = await col.findOne({ googleId });
  if (user) {
    return { id: user.id, username: user.username, email: user.email, avatar: user.avatar };
  }

  // 2. Check if user exists by email and link googleId
  if (email) {
    user = await col.findOne({ email: email.toLowerCase() });
    if (user) {
      await col.updateOne({ id: user.id }, { $set: { googleId, avatar: picture || user.avatar } });
      return { id: user.id, username: user.username, email: user.email, avatar: picture || user.avatar };
    }
  }

  // 3. Create a unique username derived from name or email
  let baseUsername = (name || (email ? email.split('@')[0] : 'candidate'))
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  if (!baseUsername) baseUsername = 'candidate';

  let candidateUsername = baseUsername;
  let counter = 1;
  while (await col.findOne({ username: candidateUsername }, { collation: { locale: 'en', strength: 2 }, projection: { _id: 1 } })) {
    candidateUsername = `${baseUsername}${Math.floor(100 + Math.random() * 900)}`;
    counter++;
    if (counter > 10) candidateUsername = `${baseUsername}_${crypto.randomBytes(3).toString('hex')}`;
  }

  const newUser = {
    id: crypto.randomUUID(),
    username: candidateUsername,
    email: email ? email.toLowerCase() : null,
    googleId,
    avatar: picture || null,
    authProvider: 'google',
    createdAt: new Date().toISOString()
  };

  await col.insertOne({ ...newUser });
  return { id: newUser.id, username: newUser.username, email: newUser.email, avatar: newUser.avatar };
}

module.exports = { registerUser, authenticateUser, findOrCreateGoogleUser };

