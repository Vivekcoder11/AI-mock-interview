import React, { useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import GoogleSignInButton from '../components/GoogleSignInButton';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const { login, continueAsGuest } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/dashboard';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(username.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message || 'Invalid username or password');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuestLogin = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await continueAsGuest();
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message || 'Failed to start guest session');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSuccess = () => {
    navigate(from, { replace: true });
  };

  return (
    <div className="auth-shell">
      <div className="auth-card panel">
        <div className="auth-header">
          <div className="brand-mark auth-logo">IR</div>
          <h1>Welcome Back</h1>
          <p className="muted">Sign in to your InterviewRoom account to continue practice</p>
        </div>

        {error && (
          <div className="alert-banner error">
            <span>⚠️ {error}</span>
          </div>
        )}

        {/* Google Sign In Button */}
        <GoogleSignInButton
          text="signin_with"
          onError={(err) => setError(err)}
          onSuccess={handleGoogleSuccess}
        />

        <div className="auth-divider">
          <span>or sign in with username</span>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="form-group">
            <label htmlFor="username">Username</label>
            <input
              id="username"
              type="text"
              required
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. alexdeveloper"
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          <button type="submit" disabled={submitting} className="button primary full-width">
            {submitting ? 'Authenticating...' : 'Sign In'}
          </button>

          <button
            type="button"
            onClick={handleGuestLogin}
            disabled={submitting}
            className="button secondary full-width"
            style={{ marginTop: '0.75rem' }}
          >
            ⚡ Continue as Guest (Instant Practice)
          </button>
        </form>

        <div className="auth-footer">
          <p>
            Don't have an account?{' '}
            <Link to="/register" className="text-link">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
