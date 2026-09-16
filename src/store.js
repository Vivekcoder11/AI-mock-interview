'use strict';

/**
 * src/store.js
 * Interview persistence — MongoDB `interviews` collection.
 * Replaces the previous flat-file JSON implementation.
 */

const { getDB } = require('./db');

const COLLECTION = 'interviews';

/**
 * Persist a completed interview document.
 * @param {object} interview  - Fully assembled interview object (with `id` and `userId`).
 * @returns {Promise<object>} - The saved interview object.
 */
async function saveInterview(interview) {
  const col = getDB().collection(COLLECTION);
  // insertOne with _id excluded from the interview object so Mongo generates its own _id
  await col.insertOne({ ...interview });
  return interview;
}

/**
 * Retrieve a single interview by its UUID `id` field (not Mongo's _id).
 * @param {string} id
 * @returns {Promise<object|null>}
 */
async function findInterviewById(id) {
  const col = getDB().collection(COLLECTION);
  return col.findOne({ id }, { projection: { _id: 0 } });
}

/**
 * Return all interviews belonging to a user, newest first.
 * @param {string} userId
 * @returns {Promise<object[]>}
 */
async function getInterviewsByUser(userId) {
  const col = getDB().collection(COLLECTION);
  return col
    .find({ userId }, { projection: { _id: 0 } })
    .sort({ completedAt: -1 })
    .toArray();
}

module.exports = { saveInterview, findInterviewById, getInterviewsByUser };
