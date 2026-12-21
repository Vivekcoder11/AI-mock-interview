import React from 'react';
import { useTheme } from '../context/ThemeContext';

export default function ThemeToggle({ className = '' }) {
  const { theme, setTheme } = useTheme();

  return (
    <div className={`theme-segmented-toggle ${className}`} role="radiogroup" aria-label="Theme Selection">
      <button
        type="button"
        onClick={() => setTheme('light')}
        className={`theme-segment-btn ${theme === 'light' ? 'active' : ''}`}
        title="Switch to Light Theme"
        aria-checked={theme === 'light'}
      >
        <span className="theme-icon">☀️</span>
        <span className="theme-label">Light</span>
      </button>
      <button
        type="button"
        onClick={() => setTheme('dark')}
        className={`theme-segment-btn ${theme === 'dark' ? 'active' : ''}`}
        title="Switch to Dark Theme"
        aria-checked={theme === 'dark'}
      >
        <span className="theme-icon">🌙</span>
        <span className="theme-label">Dark</span>
      </button>
    </div>
  );
}
