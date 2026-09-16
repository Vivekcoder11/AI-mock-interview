/**
 * src/migrate.js
 * One-shot data migration: flat JSON files → MongoDB
 *
 * Run ONCE with:
 *   node src/migrate.js
 *
 * This script:
 *  1. Reads data/users.json and imports all users into the `users` collection.
 *  2. Reads data/interviews.json and imports all interviews into the `interviews` collection.
 *  3. Skips documents that already exist (safe to re-run).
 */

'use strict';

require('dotenv').config();

const fs   = require('fs');
const path = require('path');
const { connectDB, closeDB } = require('./db');

const USERS_FILE      = path.join(__dirname, '..', 'data', 'users.json');
const INTERVIEWS_FILE = path.join(__dirname, '..', 'data', 'interviews.json');

function readJSON(filePath) {
  if (!fs.existsSync(filePath)) {
    console.log(`  ⚠️  File not found, skipping: ${filePath}`);
    return [];
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw || '[]');
  } catch (e) {
    console.error(`  ❌  Could not parse ${filePath}:`, e.message);
    return [];
  }
}

async function migrateUsers(db) {
  const users = readJSON(USERS_FILE);
  if (!users.length) {
    console.log('  • No users to migrate.');
    return;
  }

  const col = db.collection('users');
  let inserted = 0;
  let skipped  = 0;

  for (const user of users) {
    const exists = await col.findOne({ id: user.id }, { projection: { _id: 1 } });
    if (exists) {
      skipped++;
      continue;
    }
    await col.insertOne({ ...user });
    inserted++;
  }

  console.log(`  ✅  Users:      ${inserted} inserted, ${skipped} already existed.`);
}

async function migrateInterviews(db) {
  const interviews = readJSON(INTERVIEWS_FILE);
  if (!interviews.length) {
    console.log('  • No interviews to migrate.');
    return;
  }

  const col = db.collection('interviews');
  let inserted = 0;
  let skipped  = 0;

  for (const interview of interviews) {
    const exists = await col.findOne({ id: interview.id }, { projection: { _id: 1 } });
    if (exists) {
      skipped++;
      continue;
    }
    await col.insertOne({ ...interview });
    inserted++;
  }

  console.log(`  ✅  Interviews: ${inserted} inserted, ${skipped} already existed.`);
}

async function run() {
  console.log('\n🔄  InterviewRoom — JSON → MongoDB Migration\n');

  const db = await connectDB();

  await migrateUsers(db);
  await migrateInterviews(db);

  await closeDB();
  console.log('\n🏁  Migration complete.\n');
}

run().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});
