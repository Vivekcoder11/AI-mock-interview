function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function countMatchedKeywords(answer, keywords = []) {
  const normalized = answer.toLowerCase();
  const matched = keywords.filter((keyword) => normalized.includes(keyword.toLowerCase()));
  return [...new Set(matched)];
}

function evaluateAnswer(question, answer) {
  const clean = answer.trim();
  const words = clean ? clean.split(/\s+/).filter(Boolean) : [];
  const sentences = clean.split(/[.!?]+/).filter((part) => part.trim().length > 0);
  const matchedKeywords = countMatchedKeywords(clean, question.expectedKeywords);

  const lengthScore = clamp(Math.round((words.length / 90) * 25), 4, 25);
  const keywordRatio = question.expectedKeywords.length
    ? matchedKeywords.length / question.expectedKeywords.length
    : 0.5;
  const technicalScore = clamp(Math.round(keywordRatio * 45), 5, 45);

  const structureMarkers = ['first', 'then', 'because', 'for example', 'finally', 'however', 'therefore', 'in my experience'];
  const structureHits = structureMarkers.filter((marker) => clean.toLowerCase().includes(marker)).length;
  const structureScore = clamp(7 + structureHits * 2 + (sentences.length >= 3 ? 2 : 0), 5, 15);

  let clarityScore = 8;
  if (words.length >= 35) clarityScore += 3;
  if (sentences.length >= 3) clarityScore += 2;
  if (words.length > 180) clarityScore -= 3;
  const clarity = clamp(clarityScore, 5, 15);

  const total = clamp(lengthScore + technicalScore + structureScore + clarity, 0, 100);

  const strengths = [];
  const improvements = [];

  if (matchedKeywords.length >= Math.ceil(question.expectedKeywords.length / 2)) {
    strengths.push('You covered several of the important technical ideas expected for this question.');
  } else {
    improvements.push('Add more core technical concepts instead of staying only at a high level.');
  }

  if (words.length >= 45 && words.length <= 150) {
    strengths.push('Your answer had a useful amount of detail without becoming too long.');
  } else if (words.length < 35) {
    improvements.push('Develop the answer further with reasoning, a small example, or a practical trade-off.');
  } else if (words.length > 180) {
    improvements.push('Make the answer more concise and lead with the main point before adding detail.');
  }

  if (structureScore >= 11) {
    strengths.push('The answer had a clear flow, which makes it easier for an interviewer to follow.');
  } else {
    improvements.push('Use a simple structure: definition → how it works → example → trade-off.');
  }

  if (!clean.toLowerCase().includes('example') && !clean.toLowerCase().includes('project')) {
    improvements.push('Where possible, connect the concept to something you built or a concrete example.');
  }

  const missingKeywords = question.expectedKeywords.filter(
    (keyword) => !matchedKeywords.map((item) => item.toLowerCase()).includes(keyword.toLowerCase())
  );

  let verdict = 'Needs work';
  if (total >= 80) verdict = 'Strong answer';
  else if (total >= 65) verdict = 'Good foundation';
  else if (total >= 50) verdict = 'Developing';

  return {
    score: total,
    verdict,
    breakdown: {
      relevanceAndDepth: technicalScore,
      completeness: lengthScore,
      structure: structureScore,
      clarity
    },
    matchedKeywords,
    missingKeywords: missingKeywords.slice(0, 5),
    strengths: strengths.slice(0, 2),
    improvements: improvements.slice(0, 3),
    tip: question.tip
  };
}

module.exports = { evaluateAnswer };
