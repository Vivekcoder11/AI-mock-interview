import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';

export default function ResultPage() {
  const { id } = useParams();
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState(null);
  const [roleInfo, setRoleInfo] = useState(null);
  const [openIndex, setOpenIndex] = useState(0);
  const [activeTab, setActiveTab] = useState('overview'); // overview | timing | speech | questions
  const [copySuccess, setCopySuccess] = useState(false);

  useEffect(() => {
    fetchResult();
  }, [id]);

  const fetchResult = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/result/${id}`, { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setReport(data.interview);
        setRoleInfo(data.roleInfo);
      }
    } catch (err) {
      console.error('Failed to load result:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="page-shell">
        <div style={{ display: 'grid', placeItems: 'center', minHeight: '60vh' }}>
          <div className="spinner"></div>
        </div>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="page-shell">
        <div className="empty-state panel">
          <h2>Report Not Found</h2>
          <p className="muted">The requested interview diagnostic could not be found or you do not have permission to view it.</p>
          <Link to="/dashboard" className="button primary sm" style={{ marginTop: '16px' }}>
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const { overallScore, role, level, interviewType, mode, timerSeconds = 0, answers = [], completedAt } = report;

  // ── Calculate Aggregated Analytics ─────────────────────────────────────────
  let totalRelevance = 0;
  let totalCompleteness = 0;
  let totalStructure = 0;
  let totalClarity = 0;

  let totalSeconds = 0;
  let totalWords = 0;
  let totalFillers = 0;
  const fillerMap = {};
  const allMatchedKeywords = new Set();
  const allMissingKeywords = new Set();

  answers.forEach(item => {
    const br = item.evaluation?.breakdown || {};
    totalRelevance += (br.relevanceAndDepth || 0);
    totalCompleteness += (br.completeness || 0);
    totalStructure += (br.structure || 0);
    totalClarity += (br.clarity || 0);

    const qTime = item.timeTakenSeconds || 0;
    totalSeconds += qTime;

    const aWords = item.answer ? item.answer.trim().split(/\s+/).length : 0;
    totalWords += aWords;

    const audio = item.audioAnalytics || {};
    totalFillers += (audio.fillerCount || 0);

    if (audio.fillerBreakdown) {
      Object.entries(audio.fillerBreakdown).forEach(([k, v]) => {
        fillerMap[k] = (fillerMap[k] || 0) + v;
      });
    }

    if (item.evaluation?.matchedKeywords) {
      item.evaluation.matchedKeywords.forEach(k => allMatchedKeywords.add(k));
    }
    if (item.evaluation?.missingKeywords) {
      item.evaluation.missingKeywords.forEach(k => allMissingKeywords.add(k));
    }
  });

  const numQ = Math.max(1, answers.length);
  const avgRelevance = Math.round(totalRelevance / numQ);
  const avgCompleteness = Math.round(totalCompleteness / numQ);
  const avgStructure = Math.round(totalStructure / numQ);
  const avgClarity = Math.round(totalClarity / numQ);

  const avgTimePerQuestion = Math.round(totalSeconds / numQ);
  const totalMinutes = Math.max(0.1, totalSeconds / 60);
  const avgWpm = Math.round(totalWords / totalMinutes);

  const totalConcepts = allMatchedKeywords.size + allMissingKeywords.size;
  const conceptMasteryPct = totalConcepts > 0
    ? Math.round((allMatchedKeywords.size / totalConcepts) * 100)
    : 75;

  // Fluency score
  const fillerDensity = totalWords > 0 ? ((totalFillers / totalWords) * 100).toFixed(1) : '0';
  let fluencyScore = 100;
  if (totalFillers > 8) fluencyScore -= 30;
  else if (totalFillers > 4) fluencyScore -= 15;
  else if (totalFillers > 1) fluencyScore -= 5;
  if (avgWpm < 100 || avgWpm > 175) fluencyScore -= 15;
  fluencyScore = Math.max(30, Math.min(100, fluencyScore));

  const getScoreVerdict = (score) => {
    if (score >= 80) return 'Strong Performance — Placement Ready';
    if (score >= 65) return 'Good Foundation — Ready to Refine';
    if (score >= 50) return 'Developing Competency — Strengthen Depth';
    return 'Baseline Assessment — Practice Needed';
  };

  const getScoreMeaning = (score) => {
    if (score >= 80) {
      return 'Your answers were technically accurate, well-structured, and addressed key engineering trade-offs. You demonstrated strong pacing, domain command, and clear STAR delivery.';
    }
    if (score >= 65) {
      return 'You demonstrate solid foundational knowledge. The primary opportunities to level up are structuring responses systematically and calling out concrete production constraints.';
    }
    if (score >= 50) {
      return 'You understand high-level concepts, but several responses missed critical architectural details or expected technical keywords. Review the coach notes below.';
    }
    return 'Treat this attempt as an exploratory baseline. Study the missing concept tags below, practice speaking the answers with a countdown timer, and repeat this track.';
  };

  return (
    <div className="page-shell report-shell">
      {/* Header Banner */}
      <section className="report-header panel">
        <div className="report-header-info">
          <div className="eyebrow-badge">
            <span className="dot"></span>
            <span>Comprehensive AI Diagnostic Report</span>
          </div>

          <h1>{getScoreVerdict(overallScore)}</h1>

          <div className="report-meta-tags">
            <span className="role-chip" style={{ color: roleInfo?.color, background: roleInfo?.accentBg }}>
              {roleInfo?.icon} {roleInfo?.title || role}
            </span>
            <span className="meta-tag">{roleInfo?.category || 'Engineering'}</span>
            <span className="meta-tag">Level: {level}</span>
            <span className="meta-tag">{interviewType} round</span>
            <span className={`mode-tag ${mode}`}>
              {mode === 'video' ? '🎥 Live Video' : '📝 Written Text'}
            </span>
            {timerSeconds > 0 && (
              <span className="timer-pressure-badge">
                ⚡ {timerSeconds}s Pressure Mode
              </span>
            )}
            <span className="meta-tag">
              {new Date(completedAt).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                year: 'numeric'
              })}
            </span>
          </div>
        </div>

        <div className="big-score-card">
          <div className="big-score-val">
            <strong>{overallScore}</strong>
            <span>/100</span>
          </div>
          <span className="big-score-sub">Overall Diagnostic</span>
        </div>
      </section>

      {/* QUICK UTILITY ACTION BAR */}
      <div className="report-utility-bar">
        <div className="analytics-tabs-nav">
          <button
            type="button"
            className={`tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
            onClick={() => setActiveTab('overview')}
          >
            📊 Performance Overview
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'timing' ? 'active' : ''}`}
            onClick={() => setActiveTab('timing')}
          >
            ⏱️ Time & Pressure
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'speech' ? 'active' : ''}`}
            onClick={() => setActiveTab('speech')}
          >
            🎙️ Speech & Delivery
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'questions' ? 'active' : ''}`}
            onClick={() => setActiveTab('questions')}
          >
            📝 Questions Breakdown ({answers.length})
          </button>
        </div>

        <div className="utility-buttons">
          <button type="button" onClick={handleCopyLink} className="button secondary sm">
            {copySuccess ? '✓ Link Copied!' : '🔗 Share Link'}
          </button>
          <button type="button" onClick={handlePrint} className="button secondary sm">
            🖨️ Print / PDF
          </button>
        </div>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="analytics-tab-content">
          {/* Summary Cards Row */}
          <div className="analytics-cards-grid">
            <div className="analytics-kpi-card panel">
              <span className="kpi-icon">🎯</span>
              <div className="kpi-data">
                <span className="kpi-label">Concept Mastery</span>
                <strong className="kpi-value">{conceptMasteryPct}%</strong>
                <span className="kpi-sub">{allMatchedKeywords.size} covered / {totalConcepts} keywords</span>
              </div>
            </div>

            <div className="analytics-kpi-card panel">
              <span className="kpi-icon">⚡</span>
              <div className="kpi-data">
                <span className="kpi-label">Speaking / Answer Pace</span>
                <strong className="kpi-value">{avgWpm || 120} WPM</strong>
                <span className="kpi-sub">{avgWpm >= 110 && avgWpm <= 165 ? '✓ Optimal Pacing' : 'Check Delivery Tab'}</span>
              </div>
            </div>

            <div className="analytics-kpi-card panel">
              <span className="kpi-icon">🗣️</span>
              <div className="kpi-data">
                <span className="kpi-label">Fluency & Clarity</span>
                <strong className="kpi-value">{fluencyScore}/100</strong>
                <span className="kpi-sub">{totalFillers} filler words detected</span>
              </div>
            </div>

            <div className="analytics-kpi-card panel">
              <span className="kpi-icon">⏱️</span>
              <div className="kpi-data">
                <span className="kpi-label">Avg Question Time</span>
                <strong className="kpi-value">{avgTimePerQuestion}s</strong>
                <span className="kpi-sub">Total session: {Math.round(totalSeconds / 60)} min</span>
              </div>
            </div>
          </div>

          {/* RUBRIC COMPETENCY RADAR/BARS */}
          <section className="competency-rubric-section panel" style={{ marginTop: '24px' }}>
            <div className="section-title-wrap">
              <p className="eyebrow">Multi-Criteria Diagnostic</p>
              <h2>Core Evaluation Dimensions</h2>
            </div>

            <div className="competency-bars-grid">
              <div className="competency-bar-item">
                <div className="competency-info">
                  <strong>Relevance & Technical Depth</strong>
                  <span>{avgRelevance} / 45 pts ({Math.round((avgRelevance / 45) * 100)}%)</span>
                </div>
                <div className="meter-track">
                  <div className="meter-fill" style={{ width: `${Math.round((avgRelevance / 45) * 100)}%`, background: '#2563eb' }} />
                </div>
              </div>

              <div className="competency-bar-item">
                <div className="competency-info">
                  <strong>Completeness & Trade-off Nuance</strong>
                  <span>{avgCompleteness} / 25 pts ({Math.round((avgCompleteness / 25) * 100)}%)</span>
                </div>
                <div className="meter-track">
                  <div className="meter-fill" style={{ width: `${Math.round((avgCompleteness / 25) * 100)}%`, background: '#10b981' }} />
                </div>
              </div>

              <div className="competency-bar-item">
                <div className="competency-info">
                  <strong>Structure (STAR / Problem-Approach)</strong>
                  <span>{avgStructure} / 15 pts ({Math.round((avgStructure / 15) * 100)}%)</span>
                </div>
                <div className="meter-track">
                  <div className="meter-fill" style={{ width: `${Math.round((avgStructure / 15) * 100)}%`, background: '#8b5cf6' }} />
                </div>
              </div>

              <div className="competency-bar-item">
                <div className="competency-info">
                  <strong>Clarity & Verbal Articulation</strong>
                  <span>{avgClarity} / 15 pts ({Math.round((avgClarity / 15) * 100)}%)</span>
                </div>
                <div className="meter-track">
                  <div className="meter-fill" style={{ width: `${Math.round((avgClarity / 15) * 100)}%`, background: '#f59e0b' }} />
                </div>
              </div>
            </div>
          </section>

          {/* WHAT THIS MEANS SUMMARY */}
          <section className="report-summary panel" style={{ marginTop: '24px' }}>
            <h2>Diagnostic Interpretation</h2>
            <p>{getScoreMeaning(overallScore)}</p>

            <div className="report-actions">
              <Link to="/setup" className="button primary">
                Practice Another Round
              </Link>
              <Link to="/peer-interview" className="button secondary">
                👥 Practice With a Peer
              </Link>
              <Link to="/dashboard" className="button secondary">
                Back to Dashboard
              </Link>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: TIME & PRESSURE */}
      {activeTab === 'timing' && (
        <div className="analytics-tab-content">
          <section className="panel">
            <div className="section-title-wrap">
              <p className="eyebrow">Pacing & Composure Analysis</p>
              <h2>Time Pressure Management</h2>
              <p className="muted">
                How well did you budget time per question? Maintaining steady, confident response times avoids rushing and incomplete explanations.
              </p>
            </div>

            <div className="timing-stats-grid">
              <div className="timing-stat-box">
                <span className="stat-label">Total Time Spent</span>
                <strong className="stat-val">{Math.floor(totalSeconds / 60)}m {totalSeconds % 60}s</strong>
              </div>
              <div className="timing-stat-box">
                <span className="stat-label">Target Per Question</span>
                <strong className="stat-val">{timerSeconds > 0 ? `${timerSeconds}s` : 'Self-Paced'}</strong>
              </div>
              <div className="timing-stat-box">
                <span className="stat-label">Average Time Taken</span>
                <strong className="stat-val">{avgTimePerQuestion}s</strong>
              </div>
              <div className="timing-stat-box">
                <span className="stat-label">Pressure Mode</span>
                <strong className="stat-val">{timerSeconds > 0 ? 'Active' : 'Relaxed'}</strong>
              </div>
            </div>

            {/* Per-Question Time Distribution Bar Chart */}
            <div className="time-chart-container" style={{ marginTop: '28px' }}>
              <h4 style={{ marginBottom: '14px' }}>Per-Question Time Breakdown</h4>
              <div className="time-bars-stack">
                {answers.map((item, idx) => {
                  const t = item.timeTakenSeconds || 45;
                  const maxTarget = timerSeconds > 0 ? timerSeconds : Math.max(120, avgTimePerQuestion * 1.5);
                  const pct = Math.min(100, Math.round((t / maxTarget) * 100));
                  const isOvertime = timerSeconds > 0 && t > timerSeconds;

                  return (
                    <div key={idx} className="time-bar-row">
                      <span className="time-row-label">Q{idx + 1}</span>
                      <div className="time-row-track">
                        <div
                          className={`time-row-fill ${isOvertime ? 'overtime' : 'normal'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="time-row-val">{t}s</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: SPEECH & DELIVERY */}
      {activeTab === 'speech' && (
        <div className="analytics-tab-content">
          <section className="panel">
            <div className="section-title-wrap">
              <p className="eyebrow">Verbal Articulation & Delivery</p>
              <h2>Speech Analytics & Communication Metrics</h2>
              <p className="muted">
                Real-time vocal analysis evaluates pacing, filler word habit patterns, and vocal clarity throughout your responses.
              </p>
            </div>

            <div className="speech-metrics-grid">
              <div className="speech-metric-card">
                <span className="speech-card-label">Overall Fluency Score</span>
                <strong className="speech-card-val" style={{ color: fluencyScore >= 75 ? '#10b981' : '#f59e0b' }}>
                  {fluencyScore} / 100
                </strong>
                <p className="speech-card-desc">
                  {fluencyScore >= 80 ? 'Confident verbal delivery with minimal hesitations.' : 'Work on replacing filler words with deliberate pauses.'}
                </p>
              </div>

              <div className="speech-metric-card">
                <span className="speech-card-label">Average Pacing (WPM)</span>
                <strong className="speech-card-val">{avgWpm || 120} WPM</strong>
                <p className="speech-card-desc">
                  {avgWpm >= 115 && avgWpm <= 160
                    ? 'Target range (120-150 WPM) achieved. Clear and understandable.'
                    : avgWpm > 165
                    ? 'A bit fast. Practice slowing down to give interviewers time to digest points.'
                    : 'Consider picking up the tempo slightly to maintain strong energy.'}
                </p>
              </div>

              <div className="speech-metric-card">
                <span className="speech-card-label">Filler Word Density</span>
                <strong className="speech-card-val">{fillerDensity}%</strong>
                <p className="speech-card-desc">
                  {totalFillers} filler words across {totalWords} words spoken.
                </p>
              </div>
            </div>

            {/* Filler Words Breakdown */}
            <div className="filler-breakdown-box" style={{ marginTop: '28px' }}>
              <h4>Detected Filler Words Breakdown</h4>
              {Object.keys(fillerMap).length > 0 ? (
                <div className="filler-chips-list">
                  {Object.entries(fillerMap).map(([word, count]) => (
                    <div key={word} className="filler-chip-item">
                      <span className="filler-word">"{word}"</span>
                      <span className="filler-count">{count}x</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="no-fillers-state">
                  <span>🎉 Great job! No prominent filler words were flagged during this session.</span>
                </div>
              )}
            </div>

            {/* Keyword Mastery Cloud */}
            <div className="mastery-cloud-box" style={{ marginTop: '28px' }}>
              <h4>Concept Coverage Breakdown</h4>
              <div className="keywords-strip">
                {Array.from(allMatchedKeywords).length > 0 && (
                  <div className="kw-group">
                    <span className="kw-heading">Covered Technical Concepts:</span>
                    {Array.from(allMatchedKeywords).map((kw, i) => (
                      <span key={i} className="tag matched">✓ {kw}</span>
                    ))}
                  </div>
                )}
                {Array.from(allMissingKeywords).length > 0 && (
                  <div className="kw-group">
                    <span className="kw-heading">Key Concepts to Work On:</span>
                    {Array.from(allMissingKeywords).map((kw, i) => (
                      <span key={i} className="tag missing">! {kw}</span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: QUESTIONS ACCORDION */}
      {activeTab === 'questions' && (
        <div className="analytics-tab-content">
          <section className="answers-section">
            <div className="section-title-wrap">
              <p className="eyebrow">Question-by-Question Deep Dive</p>
              <h2>Individual Response Analysis</h2>
            </div>

            <div className="accordion-list">
              {answers.map((item, idx) => {
                const isOpen = openIndex === idx;
                const evalData = item.evaluation || {};
                const breakdown = evalData.breakdown || {};
                const audio = item.audioAnalytics || {};

                return (
                  <div key={idx} className={`accordion-card panel ${isOpen ? 'open' : ''}`}>
                    <div
                      className="accordion-header"
                      onClick={() => setOpenIndex(isOpen ? null : idx)}
                    >
                      <div className="accordion-header-main">
                        <span className="q-badge-mini">
                          Q{idx + 1} · {item.category}
                        </span>
                        <h3>{item.question}</h3>
                      </div>

                      <div className="accordion-score-col">
                        <div className={`score-pill ${evalData.score >= 70 ? 'good' : evalData.score >= 50 ? 'med' : 'low'}`}>
                          {evalData.score || 0} / 100
                        </div>
                        <span className="toggle-arrow">{isOpen ? '▲' : '▼'}</span>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="accordion-content">
                        {/* Per-Question Quick Stats */}
                        <div className="q-quick-stats-row">
                          <span className="stat-pill">⏱️ {item.timeTakenSeconds || 0}s duration</span>
                          {audio.wordsPerMinute && (
                            <span className="stat-pill">⚡ {audio.wordsPerMinute} WPM</span>
                          )}
                          {audio.fillerCount !== undefined && (
                            <span className={`stat-pill ${audio.fillerCount > 0 ? 'warn' : 'good'}`}>
                              🗣️ {audio.fillerCount} filler{audio.fillerCount !== 1 ? 's' : ''}
                            </span>
                          )}
                        </div>

                        {/* Rubric Breakdown Grid */}
                        <div className="rubric-grid">
                          <div className="rubric-item">
                            <span className="rubric-label">Relevance & Depth</span>
                            <strong className="rubric-val">{breakdown.relevanceAndDepth || 0} / 45</strong>
                          </div>
                          <div className="rubric-item">
                            <span className="rubric-label">Completeness</span>
                            <strong className="rubric-val">{breakdown.completeness || 0} / 25</strong>
                          </div>
                          <div className="rubric-item">
                            <span className="rubric-label">Structure</span>
                            <strong className="rubric-val">{breakdown.structure || 0} / 15</strong>
                          </div>
                          <div className="rubric-item">
                            <span className="rubric-label">Clarity</span>
                            <strong className="rubric-val">{breakdown.clarity || 0} / 15</strong>
                          </div>
                        </div>

                        {/* Candidate Answer Box */}
                        <div className="candidate-answer-box">
                          <h4>Your Transcribed Answer:</h4>
                          <p>{item.answer}</p>
                        </div>

                        {/* Strengths and Improvements Grid */}
                        <div className="feedback-columns">
                          <div className="feedback-col strengths">
                            <h4>✓ What Worked Well</h4>
                            {evalData.strengths && evalData.strengths.length > 0 ? (
                              <ul>
                                {evalData.strengths.map((str, sIdx) => (
                                  <li key={sIdx}>{str}</li>
                                ))}
                              </ul>
                            ) : (
                              <p className="muted">Keep practicing to improve technical articulation.</p>
                            )}
                          </div>

                          <div className="feedback-col improvements">
                            <h4>⚠️ Actionable Improvements</h4>
                            {evalData.improvements && evalData.improvements.length > 0 ? (
                              <ul>
                                {evalData.improvements.map((imp, iIdx) => (
                                  <li key={iIdx}>{imp}</li>
                                ))}
                              </ul>
                            ) : (
                              <p className="muted">Excellent answer! Continue reinforcing architectural trade-offs.</p>
                            )}
                          </div>
                        </div>

                        {/* Keywords Tag Strip */}
                        <div className="keywords-strip">
                          {evalData.matchedKeywords && evalData.matchedKeywords.length > 0 && (
                            <div className="kw-group">
                              <span className="kw-heading">Covered Concepts:</span>
                              {evalData.matchedKeywords.map((kw, kwIdx) => (
                                <span key={kwIdx} className="tag matched">✓ {kw}</span>
                              ))}
                            </div>
                          )}

                          {evalData.missingKeywords && evalData.missingKeywords.length > 0 && (
                            <div className="kw-group">
                              <span className="kw-heading">Missed Concepts:</span>
                              {evalData.missingKeywords.map((kw, kwIdx) => (
                                <span key={kwIdx} className="tag missing">! {kw}</span>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Coach Note */}
                        {evalData.tip && (
                          <div className="coach-tip-box" style={{ marginTop: '16px' }}>
                            <span className="tip-icon">💡</span>
                            <span className="tip-text"><strong>Coach Tip:</strong> {evalData.tip}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
