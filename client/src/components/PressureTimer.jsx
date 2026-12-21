import React, { useState, useEffect, useRef } from 'react';

export default function PressureTimer({
  initialSeconds = 0,
  onExpire,
  onTick,
  isPaused = false,
  questionIndex = 0
}) {
  const [timeLeft, setTimeLeft] = useState(initialSeconds);
  const [elapsed, setElapsed] = useState(0);
  const hasExpiredRef = useRef(false);

  // Reset timer when a new question arrives or initialSeconds changes
  useEffect(() => {
    setTimeLeft(initialSeconds);
    setElapsed(0);
    hasExpiredRef.current = false;
  }, [questionIndex, initialSeconds]);

  useEffect(() => {
    if (isPaused) return;

    const interval = setInterval(() => {
      setElapsed(prev => prev + 1);

      if (initialSeconds > 0) {
        setTimeLeft(prev => {
          if (prev <= 1) {
            if (!hasExpiredRef.current) {
              hasExpiredRef.current = true;
              if (onExpire) onExpire();
            }
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [isPaused, initialSeconds, onExpire]);

  useEffect(() => {
    if (onTick && elapsed > 0) {
      onTick(elapsed, initialSeconds > 0 ? Math.max(0, initialSeconds - elapsed) : elapsed);
    }
  }, [elapsed, initialSeconds, onTick]);

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Untimed mode: show clean stopwatch
  if (initialSeconds <= 0) {
    return (
      <div className="pressure-timer-container untimed" title="Self-paced round">
        <span className="timer-icon">⏱️</span>
        <span className="timer-time">{formatTime(elapsed)}</span>
        <span className="timer-mode-badge">Self-Paced</span>
      </div>
    );
  }

  const percentLeft = Math.max(0, Math.min(100, (timeLeft / initialSeconds) * 100));
  const isCritical = timeLeft <= 15 || percentLeft <= 20;
  const isWarning = !isCritical && (timeLeft <= 35 || percentLeft <= 40);

  let statusClass = 'normal';
  if (isCritical) statusClass = 'critical pulse';
  else if (isWarning) statusClass = 'warning';

  return (
    <div className={`pressure-timer-container ${statusClass}`}>
      <div className="timer-main-display">
        <span className="timer-icon">{isCritical ? '🔥' : isWarning ? '⏳' : '⚡'}</span>
        <span className="timer-time">{formatTime(timeLeft)}</span>
        {isCritical && <span className="pressure-alert-badge">PRESSURE CRUNCH</span>}
      </div>

      <div className="timer-bar-track">
        <div
          className={`timer-bar-fill ${statusClass}`}
          style={{ width: `${percentLeft}%` }}
        />
      </div>

      <div className="timer-cue-text">
        {isCritical
          ? '⚠️ Time expiring! Summarize your final answer.'
          : isWarning
          ? 'Pacing warning: 30 seconds remaining.'
          : 'Timed pressure round active.'}
      </div>
    </div>
  );
}
