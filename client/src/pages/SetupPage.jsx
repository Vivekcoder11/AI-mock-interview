import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

export default function SetupPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [roles, setRoles] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  // Form state
  const [selectedRole, setSelectedRole] = useState(searchParams.get('role') || 'fullstack');
  const [selectedLevel, setSelectedLevel] = useState('fresher');
  const [selectedType, setSelectedType] = useState('mixed');
  const [selectedCount, setSelectedCount] = useState(5);
  const [selectedMode, setSelectedMode] = useState(searchParams.get('mode') || 'text');
  const [selectedTimer, setSelectedTimer] = useState(120); // Default 120s standard pressure

  useEffect(() => {
    fetchRoles();
  }, []);

  const fetchRoles = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/roles', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setRoles(data.roles || []);
        setCategories(data.categories || []);
      }
    } catch (err) {
      console.error('Failed to load roles:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleStart = async (e) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch('/api/interview/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          role: selectedRole,
          level: selectedLevel,
          interviewType: selectedType,
          count: Number(selectedCount),
          mode: selectedMode,
          timerSeconds: Number(selectedTimer)
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        if (res.status === 401) {
          setError('Session expired or unauthorized. Redirecting to sign in...');
          setTimeout(() => navigate('/login', { state: { from: { pathname: '/setup' } } }), 1200);
          return;
        }
        throw new Error(data.error || 'Failed to initialize interview');
      }

      if (data.mode === 'video') {
        navigate('/interview/video');
      } else {
        navigate('/interview');
      }
    } catch (err) {
      setError(err.message || 'Error starting interview');
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="page-shell">
        <div style={{ display: 'grid', placeItems: 'center', minHeight: '50vh' }}>
          <div className="spinner"></div>
        </div>
      </div>
    );
  }

  const activeRoleObj = roles.find(r => r.id === selectedRole) || roles[0];

  return (
    <div className="page-shell setup-shell">
      <div className="setup-header">
        <div className="eyebrow-badge">
          <span className="dot"></span>
          <span>Simulation Configuration</span>
        </div>
        <h1>Configure Your Mock Interview</h1>
        <p className="muted">
          Tailor question difficulty, topic categories, session length, and interactive format.
        </p>
      </div>

      {error && (
        <div className="alert-banner error">
          <span>⚠️ {error}</span>
        </div>
      )}

      <form onSubmit={handleStart} className="setup-form">
        {/* STEP 1: CHOOSE TRACK */}
        <section className="setup-section panel">
          <div className="step-label">Step 1</div>
          <h2>Select Engineering Specialization</h2>
          <p className="section-sub">Choose the target track for your interview questions.</p>

          <div className="roles-picker-grid">
            {roles.map(role => (
              <label
                key={role.id}
                className={`role-pick-card ${selectedRole === role.id ? 'active' : ''}`}
                style={{ '--role-accent': role.color }}
              >
                <input
                  type="radio"
                  name="role"
                  value={role.id}
                  checked={selectedRole === role.id}
                  onChange={() => setSelectedRole(role.id)}
                />
                <div className="role-pick-icon">{role.icon}</div>
                <div className="role-pick-info">
                  <strong>{role.title}</strong>
                  <span>{role.category}</span>
                </div>
                <div className="role-check">✓</div>
              </label>
            ))}
          </div>

          {activeRoleObj && (
            <div className="role-focus-callout">
              <strong>🔍 Track Focus: </strong>
              <span>{activeRoleObj.aiFocus}</span>
            </div>
          )}
        </section>

        {/* STEP 2: EXPERIENCE LEVEL & ROUND TYPE */}
        <div className="setup-dual-grid">
          <section className="setup-section panel">
            <div className="step-label">Step 2</div>
            <h2>Experience Level</h2>
            <p className="section-sub">Controls conceptual depth and edge case expectations.</p>

            <div className="options-row">
              <label className={`option-card ${selectedLevel === 'fresher' ? 'active' : ''}`}>
                <input
                  type="radio"
                  name="level"
                  value="fresher"
                  checked={selectedLevel === 'fresher'}
                  onChange={() => setSelectedLevel('fresher')}
                />
                <div className="option-title">🎓 Fresher / Graduate</div>
                <p className="option-desc">Focuses on core mechanics, data structures, fundamental definitions, and basic lifecycles.</p>
              </label>

              <label className={`option-card ${selectedLevel === 'intermediate' ? 'active' : ''}`}>
                <input
                  type="radio"
                  name="level"
                  value="intermediate"
                  checked={selectedLevel === 'intermediate'}
                  onChange={() => setSelectedLevel('intermediate')}
                />
                <div className="option-title">⚡ Intermediate Engineer</div>
                <p className="option-desc">Tests concurrency, performance optimizations, trade-offs, scalability, and distributed systems.</p>
              </label>
            </div>
          </section>

          <section className="setup-section panel">
            <div className="step-label">Step 3</div>
            <h2>Round Format</h2>
            <p className="section-sub">Balance of architectural concepts and behavioral articulation.</p>

            <div className="options-column">
              <label className={`option-card-row ${selectedType === 'mixed' ? 'active' : ''}`}>
                <input
                  type="radio"
                  name="interviewType"
                  value="mixed"
                  checked={selectedType === 'mixed'}
                  onChange={() => setSelectedType('mixed')}
                />
                <div>
                  <strong>⚖️ Mixed (Technical + Behavioral)</strong>
                  <p>Real-world simulation blending systems concepts with communication questions.</p>
                </div>
              </label>

              <label className={`option-card-row ${selectedType === 'technical' ? 'active' : ''}`}>
                <input
                  type="radio"
                  name="interviewType"
                  value="technical"
                  checked={selectedType === 'technical'}
                  onChange={() => setSelectedType('technical')}
                />
                <div>
                  <strong>💻 100% Technical Depth</strong>
                  <p>Deep dive strictly into language internals, runtime architectures, and algorithms.</p>
                </div>
              </label>

              <label className={`option-card-row ${selectedType === 'behavioral' ? 'active' : ''}`}>
                <input
                  type="radio"
                  name="interviewType"
                  value="behavioral"
                  checked={selectedType === 'behavioral'}
                  onChange={() => setSelectedType('behavioral')}
                />
                <div>
                  <strong>🗣️ Behavioral / STAR Method</strong>
                  <p>Conflict resolution, cross-functional collaboration, ownership, and engineering mindset.</p>
                </div>
              </label>
            </div>
          </section>
        </div>

        {/* STEP 4 & 5: LENGTH & MODE */}
        <div className="setup-dual-grid">
          <section className="setup-section panel">
            <div className="step-label">Step 4</div>
            <h2>Session Length</h2>
            <p className="section-sub">Choose question count for this attempt.</p>

            <div className="count-pill-selector">
              {[3, 5, 8].map(count => (
                <button
                  type="button"
                  key={count}
                  onClick={() => setSelectedCount(count)}
                  className={`count-pill ${selectedCount === count ? 'active' : ''}`}
                >
                  <span className="count-num">{count}</span>
                  <span className="count-unit">Questions (~{count * 4} min)</span>
                </button>
              ))}
            </div>
          </section>

          <section className="setup-section panel">
            <div className="step-label">Step 5</div>
            <h2>Practice Interface</h2>
            <p className="section-sub">Choose your interaction environment.</p>

            <div className="mode-selector-grid">
              <label className={`mode-card ${selectedMode === 'text' ? 'active' : ''}`}>
                <input
                  type="radio"
                  name="mode"
                  value="text"
                  checked={selectedMode === 'text'}
                  onChange={() => setSelectedMode('text')}
                />
                <div className="mode-icon">📝</div>
                <div className="mode-info">
                  <strong>Interactive Text Mode</strong>
                  <p>Clean distraction-free interface with optional mic dictation.</p>
                </div>
              </label>

              <label className={`mode-card ${selectedMode === 'video' ? 'active' : ''}`}>
                <input
                  type="radio"
                  name="mode"
                  value="video"
                  checked={selectedMode === 'video'}
                  onChange={() => setSelectedMode('video')}
                />
                <div className="mode-icon">🎥</div>
                <div className="mode-info">
                  <strong>Live Video Room</strong>
                  <p>Webcam preview, AI voice speaking question, and speech recognition.</p>
                </div>
              </label>
            </div>
          </section>
        </div>

        {/* STEP 6: TIMED PRESSURE MODE */}
        <section className="setup-section panel" style={{ marginTop: '24px' }}>
          <div className="step-label">Step 6</div>
          <h2>Timed Pressure & Pacing Mode</h2>
          <p className="section-sub">Train under real-world interview time constraints with dynamic visual urgency cues.</p>

          <div className="timer-pressure-grid">
            <label className={`timer-card ${selectedTimer === 0 ? 'active' : ''}`}>
              <input
                type="radio"
                name="timerSeconds"
                value={0}
                checked={selectedTimer === 0}
                onChange={() => setSelectedTimer(0)}
              />
              <div className="timer-card-icon">🧘</div>
              <div className="timer-card-body">
                <strong>Self-Paced (Untimed)</strong>
                <p>No countdown pressure. Great for exploratory practice and building confidence.</p>
              </div>
            </label>

            <label className={`timer-card ${selectedTimer === 120 ? 'active' : ''}`}>
              <input
                type="radio"
                name="timerSeconds"
                value={120}
                checked={selectedTimer === 120}
                onChange={() => setSelectedTimer(120)}
              />
              <div className="timer-card-icon">⏱️</div>
              <div className="timer-card-body">
                <strong>Standard (2 Minutes)</strong>
                <p>Realistic technical interview window. Encourages structured STAR responses.</p>
              </div>
            </label>

            <label className={`timer-card ${selectedTimer === 60 ? 'active' : ''}`}>
              <input
                type="radio"
                name="timerSeconds"
                value={60}
                checked={selectedTimer === 60}
                onChange={() => setSelectedTimer(60)}
              />
              <div className="timer-card-icon">⚡</div>
              <div className="timer-card-body">
                <strong>High Pressure (60 Seconds)</strong>
                <p>Rapid response round. Tests mental agility, brevity, and focus under crunch.</p>
              </div>
            </label>

            <label className={`timer-card ${selectedTimer === 30 ? 'active' : ''}`}>
              <input
                type="radio"
                name="timerSeconds"
                value={30}
                checked={selectedTimer === 30}
                onChange={() => setSelectedTimer(30)}
              />
              <div className="timer-card-icon">🔥</div>
              <div className="timer-card-body">
                <strong>Blitz Pressure (30 Seconds)</strong>
                <p>Ultra-fast elevator pitch mode. Sharpen crisp articulation and core keyword hits.</p>
              </div>
            </label>
          </div>
        </section>

        {/* SUBMIT BUTTON */}
        <div className="setup-actions">
          <button type="submit" disabled={submitting} className="button primary xl full-width">
            {submitting ? 'Preparing Mock Interview Room...' : `🚀 Begin ${selectedMode === 'video' ? 'Live Video' : 'Written'} Interview (${selectedCount} Questions)`}
          </button>
        </div>
      </form>
    </div>
  );
}
