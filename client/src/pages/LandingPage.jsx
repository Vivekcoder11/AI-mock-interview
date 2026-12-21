import React from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="landing-shell">
      <section className="hero">
        <div className="hero-content">
          <div className="eyebrow-badge">
            <span className="dot"></span>
            <span>Placement-Ready Technical Practice</span>
          </div>

          <h1 className="hero-title">
            Master your technical interviews with <span className="gradient-text">intelligent AI feedback</span>.
          </h1>

          <p className="hero-sub">
            Practice real engineering questions tailored across 11 professional tracks.
            Experience live video simulations with voice synthesis, instant speech-to-text,
            and precise 4-pillar rubric grading.
          </p>

          <div className="hero-actions">
            <Link to={user ? "/dashboard" : "/register"} className="button primary lg">
              {user ? "Go to Dashboard" : "Start Practicing Now — Free"}
            </Link>
            <Link to={user ? "/setup" : "/login"} className="button secondary lg">
              {user ? "Configure Custom Round" : "Sign In to Profile"}
            </Link>
          </div>

          <div className="hero-stats-row">
            <div className="stat-pill">
              <strong>11</strong>
              <span>Engineering Tracks</span>
            </div>
            <div className="stat-pill">
              <strong>4-Pillar</strong>
              <span>Diagnostic Scoring</span>
            </div>
            <div className="stat-pill">
              <strong>Live Video</strong>
              <span>& Speech AI</span>
            </div>
          </div>
        </div>

        <div className="hero-preview-card">
          <div className="preview-window">
            <div className="preview-window-header">
              <span className="preview-dot red"></span>
              <span className="preview-dot yellow"></span>
              <span className="preview-dot green"></span>
              <span className="preview-title">Live AI Simulation Session</span>
            </div>

            <div className="preview-body">
              <div className="preview-question">
                <span className="preview-badge">Node.js Core · Q2 of 5</span>
                <h3>Explain the Event Loop phases in Node.js and how libuv handles asynchronous I/O.</h3>
              </div>

              <div className="preview-ai-feedback">
                <div className="feedback-score-row">
                  <div className="feedback-pill good">Score: 88/100</div>
                  <span className="feedback-verdict">Strong Technical Foundation</span>
                </div>
                <div className="feedback-tags">
                  <span className="tag matched">✓ timers & poll phase</span>
                  <span className="tag matched">✓ microtask queue</span>
                  <span className="tag missing">! thread pool sizing</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="features-grid-section">
        <div className="section-title-wrap">
          <p className="eyebrow">Why InterviewRoom?</p>
          <h2>Engineered for campus placements and technical interviews</h2>
        </div>

        <div className="features-grid">
          <div className="feature-card">
            <div className="feature-icon">🎙️</div>
            <h3>Live Video & Voice Simulation</h3>
            <p>Practice speaking aloud in an interactive video room with real-time speech recognition and AI voice prompts.</p>
          </div>

          <div className="feature-card">
            <div className="feature-icon">🧠</div>
            <h3>4-Tier Rubric Evaluation</h3>
            <p>Every answer is rigorously evaluated across Technical Relevance (45), Completeness (25), Structure (15), and Clarity (15).</p>
          </div>

          <div className="feature-card">
            <div className="feature-icon">🌐</div>
            <h3>11 Tailored Specializations</h3>
            <p>From Full Stack, Node.js, and React to System Design, Cloud/DevOps, and Data Structures & Algorithms.</p>
          </div>

          <div className="feature-card">
            <div className="feature-icon">📊</div>
            <h3>Readiness Benchmarking</h3>
            <p>Track your rolling average scores, identify conceptual blind spots, and monitor placement readiness progression.</p>
          </div>
        </div>
      </section>
    </div>
  );
}
