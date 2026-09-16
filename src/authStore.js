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

module.exports = { registerUser, authenticateUser };
