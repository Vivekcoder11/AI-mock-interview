const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '..', 'data', 'interviews.json');

function ensureStore() {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(filePath)) fs.writeFileSync(filePath, '[]', 'utf8');
}

function readInterviews() {
  ensureStore();
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw || '[]');
  } catch (error) {
    console.error('Could not read interview data:', error.message);
    return [];
  }
}

function writeInterviews(interviews) {
  ensureStore();
  fs.writeFileSync(filePath, JSON.stringify(interviews, null, 2), 'utf8');
}

function saveInterview(interview) {
  const interviews = readInterviews();
  interviews.unshift(interview);
  writeInterviews(interviews);
  return interview;
}

function findInterviewById(id) {
  return readInterviews().find((item) => item.id === id);
}

function getInterviewsByUser(userId) {
  return readInterviews().filter((item) => item.userId === userId);
}

module.exports = {
  saveInterview,
  findInterviewById,
  getInterviewsByUser
};
