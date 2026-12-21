import React from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import ThemeToggle from './ThemeToggle';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <header className="site-header">
      <Link to={user ? "/dashboard" : "/"} className="brand">
        <div className="brand-mark">IR</div>
        <span>InterviewRoom</span>
      </Link>

      <nav className="nav-links">
        {user ? (
          <>
            <NavLink to="/dashboard" className={({ isActive }) => isActive ? 'active' : ''}>
              Dashboard
            </NavLink>
            <NavLink to="/resume-interview" className={({ isActive }) => isActive ? 'active' : ''}>
              📄 Resume Mock
            </NavLink>
            <NavLink to="/setup" className={({ isActive }) => isActive ? 'active' : ''}>
              New Interview
            </NavLink>
            <NavLink to="/peer-interview" className={({ isActive }) => isActive ? 'active' : ''}>
              👥 P2P Mock
            </NavLink>
            <NavLink to="/history" className={({ isActive }) => isActive ? 'active' : ''}>
              History
            </NavLink>
            <ThemeToggle />
            <div className="user-profile-badge">
              <span className="user-avatar">{user.username.charAt(0).toUpperCase()}</span>
              <span className="user-name">{user.username}</span>
            </div>
            <button onClick={handleLogout} className="button secondary nav-logout-btn">
              Logout
            </button>
          </>
        ) : (
          <>
            <NavLink to="/login" className={({ isActive }) => isActive ? 'active' : ''}>
              Log In
            </NavLink>
            <ThemeToggle />
            <Link to="/register" className="button primary sm">
              Get Started Free
            </Link>
          </>
        )}
      </nav>
    </header>
  );
}
