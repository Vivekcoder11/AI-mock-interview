import React from 'react';
import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="page-shell">
      <div className="empty-state panel" style={{ textAlign: 'center', padding: '60px 20px' }}>
        <h1 style={{ fontSize: '72px', margin: '0', color: 'var(--accent)' }}>404</h1>
        <h2>Page Not Found</h2>
        <p className="muted" style={{ maxWidth: '400px', margin: '10px auto 24px' }}>
          The interview room or diagnostic page you are looking for does not exist.
        </p>
        <Link to="/dashboard" className="button primary">
          Return to Dashboard
        </Link>
      </div>
    </div>
  );
}
