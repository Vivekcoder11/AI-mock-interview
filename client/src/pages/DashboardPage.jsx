import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [dashboardData, setDashboardData] = useState(null);
  const [rolesData, setRolesData] = useState({ roles: [], categories: [] });
  const [selectedCategory, setSelectedCategory] = useState('all');

  useEffect(() => {
    fetchDashboard();
  }, []);

  const fetchDashboard = async () => {
    try {
      setLoading(true);
      const [dashRes, rolesRes] = await Promise.all([
        fetch('/api/dashboard', { credentials: 'include' }),
        fetch('/api/roles', { credentials: 'include' })
      ]);

      if (dashRes.ok && rolesRes.ok) {
        const [dash, roles] = await Promise.all([dashRes.json(), rolesRes.json()]);
        setDashboardData(dash);
        setRolesData(roles);
      }
    } catch (err) {
      console.error('Failed to load dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  const startQuickInterview = async (roleId, mode) => {
    try {
      const res = await fetch('/api/interview/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          role: roleId,
          level: 'fresher',
          interviewType: 'mixed',
          mode: mode,
          count: 5
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        navigate(mode === 'video' ? '/interview/video' : '/interview');
      }
    } catch (err) {
      console.error('Quick start error:', err);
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

  const { stats, recentInterviews = [] } = dashboardData || {};
  const { roles = [], categories = [] } = rolesData;

  const filteredRoles = selectedCategory === 'all'
    ? roles
    : roles.filter(r => r.categoryId === selectedCategory);

  const getReadinessClass = (level) => {
    if (level?.includes('Strong')) return 'readiness-strong';
    if (level?.includes('Progress')) return 'readiness-progress';
    return 'readiness-baseline';
  };

  return (
    <div className="page-shell dashboard-shell">
      {/* Top Banner */}
      <section className="dashboard-welcome panel">
        <div className="welcome-text">
          <div className="eyebrow-badge">
            <span className="dot"></span>
            <span>Placement Preparation Hub</span>
          </div>
          <h1>Welcome back, {user?.username}</h1>
          <p className="muted">
            Select a specialized track below or jump straight into an AI-driven video mock round.
          </p>
        </div>

        <div className="welcome-readiness">
          <span className="readiness-label">Benchmark Status</span>
          <div className={`readiness-badge ${getReadinessClass(stats?.readinessLevel)}`}>
            {stats?.readinessLevel || 'Ready to Practice'}
          </div>
          <Link to="/setup" className="button primary sm" style={{ marginTop: '10px' }}>
            ⚡ Custom Interview Setup
          </Link>
        </div>
      </section>

      {/* Featured Capabilities Row */}
      <div className="dashboard-feature-banners">
        <section className="resume-promo-card">
          <div className="resume-promo-content">
            <span className="promo-tag">⭐ Personalized Prep</span>
            <h2>Practice questions tailored to your actual resume</h2>
            <p>Upload your PDF resume to have AI interrogate your real projects, database designs, and claimed frameworks.</p>
          </div>
          <Link to="/resume-interview" className="button primary lg resume-promo-btn">
            📄 Upload Resume & Start →
          </Link>
        </section>

        <section className="resume-promo-card" style={{ background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)', borderColor: '#4338ca' }}>
          <div className="resume-promo-content">
            <span className="promo-tag" style={{ background: 'rgba(99, 102, 241, 0.25)', color: '#a5b4fc' }}>👥 New Collaboration</span>
            <h2>Live Peer-to-Peer Mock Interview</h2>
            <p>Practice 1-on-1 with fellow candidates or mentors. WebRTC live video, synchronized question bank, and real-time scorecard.</p>
          </div>
          <Link to="/peer-interview" className="button primary lg resume-promo-btn" style={{ background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)' }}>
            👥 Enter P2P Room →
          </Link>
        </section>
      </div>

      {/* Metrics Row */}
      <section className="stats-grid">
        <div className="metric-card">
          <div className="metric-icon">🎯</div>
          <div className="metric-val">{stats?.total || 0}</div>
          <div className="metric-title">Interviews Completed</div>
          <div className="metric-sub">Across all tracks</div>
        </div>

        <div className="metric-card">
          <div className="metric-icon">📈</div>
          <div className="metric-val">{stats?.average || 0}<span>/100</span></div>
          <div className="metric-title">Average Score</div>
          <div className="metric-sub">Cumulative rolling score</div>
        </div>

        <div className="metric-card">
          <div className="metric-icon">🏆</div>
          <div className="metric-val">{stats?.best || 0}<span>/100</span></div>
          <div className="metric-title">Personal Best</div>
          <div className="metric-sub">Top interview attempt</div>
        </div>

        <div className="metric-card">
          <div className="metric-icon">🌐</div>
          <div className="metric-val">{stats?.rolesCount || 0}<span>/{roles.length}</span></div>
          <div className="metric-title">Tracks Explored</div>
          <div className="metric-sub">Role diversity breadth</div>
        </div>
      </section>

      {/* Track Selector Section */}
      <section className="tracks-section">
        <div className="section-header-row">
          <div>
            <p className="eyebrow">Engineering Tracks</p>
            <h2>Choose your specialization</h2>
          </div>
          <Link to="/setup" className="text-link font-medium">
            Advanced Filters →
          </Link>
        </div>

        {/* Category Filter Tabs */}
        <div className="category-tabs">
          {categories.map(cat => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`cat-tab ${selectedCategory === cat.id ? 'active' : ''}`}
            >
              <span>{cat.label}</span>
              <span className="cat-count">{cat.count}</span>
            </button>
          ))}
        </div>

        {/* Role Cards Grid */}
        <div className="roles-grid">
          {filteredRoles.map(role => (
            <div key={role.id} className="role-card" style={{ '--role-accent': role.color }}>
              <div className="role-card-top">
                <div className="role-icon-box" style={{ background: role.accentBg, color: role.color }}>
                  {role.icon}
                </div>
                <span className="role-badge" style={{ borderColor: role.borderColor, color: role.color }}>
                  {role.badge}
                </span>
              </div>

              <h3 className="role-title">{role.title}</h3>
              <p className="role-desc">{role.description}</p>

              <div className="role-skills-wrap">
                {role.skills.slice(0, 3).map((skill, idx) => (
                  <span key={idx} className="skill-pill">{skill}</span>
                ))}
                {role.skills.length > 3 && (
                  <span className="skill-pill more">+{role.skills.length - 3}</span>
                )}
              </div>

              <div className="role-actions">
                <button
                  onClick={() => startQuickInterview(role.id, 'text')}
                  className="button secondary sm full-width"
                  title="Practice with written text interface"
                >
                  📝 Text Mode
                </button>
                <button
                  onClick={() => startQuickInterview(role.id, 'video')}
                  className="button primary sm full-width"
                  title="Practice in live video room with speech AI"
                >
                  🎥 Live Video
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Recent Interviews History */}
      <section className="recent-section panel">
        <div className="section-header-row">
          <div>
            <p className="eyebrow">Recent Performance</p>
            <h2>Latest Interview Diagnostics</h2>
          </div>
          <Link to="/history" className="button secondary sm">
            View All History →
          </Link>
        </div>

        {recentInterviews.length === 0 ? (
          <div className="empty-state">
            <p>You haven't completed any mock interviews yet.</p>
            <p className="muted">Select any track above to begin your first round!</p>
          </div>
        ) : (
          <div className="recent-list">
            {recentInterviews.map(item => (
              <div key={item.id} className="recent-item">
                <div className="recent-main">
                  <div className="recent-title-row">
                    <strong style={{ textTransform: 'capitalize' }}>{item.role} Specialist</strong>
                    <span className={`mode-tag ${item.mode}`}>
                      {item.mode === 'video' ? '🎥 Video' : '📝 Text'}
                    </span>
                    <span className="level-tag">{item.level}</span>
                  </div>
                  <div className="recent-meta">
                    <span>{new Date(item.completedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                    <span>·</span>
                    <span>{item.answers?.length || 0} questions answered</span>
                  </div>
                </div>

                <div className="recent-score-col">
                  <div className={`score-badge ${item.overallScore >= 70 ? 'high' : item.overallScore >= 50 ? 'med' : 'low'}`}>
                    {item.overallScore} / 100
                  </div>
                  <Link to={`/result/${item.id}`} className="button secondary sm">
                    View Report
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
