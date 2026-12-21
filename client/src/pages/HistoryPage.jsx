import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';

export default function HistoryPage() {
  const [interviews, setInterviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterTrack, setFilterTrack] = useState('all');

  useEffect(() => {
    fetchHistory();
  }, []);

  const fetchHistory = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/history', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        setInterviews(data.interviews || []);
      }
    } catch (err) {
      console.error('Failed to load history:', err);
    } finally {
      setLoading(false);
    }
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

  const uniqueTracks = Array.from(new Set(interviews.map(i => i.role)));

  const filteredInterviews = filterTrack === 'all'
    ? interviews
    : interviews.filter(i => i.role === filterTrack);

  return (
    <div className="page-shell history-shell">
      <div className="section-header-row">
        <div>
          <div className="eyebrow-badge">
            <span className="dot"></span>
            <span>Performance Trajectory</span>
          </div>
          <h1>Interview History</h1>
          <p className="muted">Review past diagnostic reports, track feedback, and observe performance progression.</p>
        </div>

        <Link to="/setup" className="button primary sm">
          + Start New Interview
        </Link>
      </div>

      {/* Filter Chips */}
      {uniqueTracks.length > 1 && (
        <div className="filter-chips-row">
          <button
            onClick={() => setFilterTrack('all')}
            className={`filter-chip ${filterTrack === 'all' ? 'active' : ''}`}
          >
            All Tracks ({interviews.length})
          </button>
          {uniqueTracks.map(track => (
            <button
              key={track}
              onClick={() => setFilterTrack(track)}
              className={`filter-chip ${filterTrack === track ? 'active' : ''}`}
              style={{ textTransform: 'capitalize' }}
            >
              {track} ({interviews.filter(i => i.role === track).length})
            </button>
          ))}
        </div>
      )}

      {interviews.length === 0 ? (
        <div className="empty-state panel">
          <h2>No Practice History Yet</h2>
          <p className="muted">You haven't completed any mock interviews so far. Configure a round to begin benchmarking your skills!</p>
          <Link to="/setup" className="button primary" style={{ marginTop: '16px' }}>
            Start Your First Mock Interview
          </Link>
        </div>
      ) : filteredInterviews.length === 0 ? (
        <div className="empty-state panel">
          <p>No interviews found for the selected track.</p>
          <button onClick={() => setFilterTrack('all')} className="button secondary sm" style={{ marginTop: '10px' }}>
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="history-list">
          {filteredInterviews.map((item) => (
            <div key={item.id} className="history-card panel">
              <div className="history-info-main">
                <div className="history-title-row">
                  <h3 style={{ textTransform: 'capitalize' }}>
                    {item.role} Engineer
                  </h3>
                  <span className={`mode-tag ${item.mode}`}>
                    {item.mode === 'video' ? '🎥 Live Video' : '📝 Written Text'}
                  </span>
                  <span className="level-tag">{item.level}</span>
                  <span className="type-tag">{item.interviewType}</span>
                </div>

                <div className="history-meta-row">
                  <span>📅 {new Date(item.completedAt).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  })}</span>
                  <span>·</span>
                  <span>{item.answers?.length || 0} Questions Evaluated</span>
                </div>
              </div>

              <div className="history-score-col">
                <div className={`score-badge ${item.overallScore >= 70 ? 'high' : item.overallScore >= 50 ? 'med' : 'low'}`}>
                  <strong>{item.overallScore}</strong> / 100
                </div>
                <Link to={`/result/${item.id}`} className="button secondary sm">
                  View Full Report →
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
