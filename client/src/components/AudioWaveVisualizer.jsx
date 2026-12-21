import React from 'react';
import { MicIcon, MicOffIcon } from './Icons';

export default function AudioWaveVisualizer({
  frequencyData = [],
  volume = 0,
  isActive = false,
  barCount = 12
}) {
  // Generate default bars if idle
  const bars = Array.from({ length: barCount }, (_, i) => {
    if (!isActive) return 0.1;
    if (frequencyData.length > 0) {
      const idx = Math.floor((i / barCount) * frequencyData.length);
      const val = frequencyData[idx] || 0.1;
      return Math.max(0.12, Math.min(1.0, val));
    }
    // Fallback animation based on volume
    const wave = (Math.sin(Date.now() / 150 + i) + 1) / 2;
    return Math.max(0.12, (volume / 100) * wave);
  });

  return (
    <div className={`audio-wave-visualizer ${isActive ? 'active' : 'idle'}`} title="Live Microphone Spectrum">
      <div className="audio-wave-bars">
        {bars.map((height, i) => (
          <span
            key={i}
            className="audio-wave-bar"
            style={{
              height: `${Math.round(height * 28)}px`,
              transition: 'height 0.08s ease'
            }}
          />
        ))}
      </div>
      <span className="audio-wave-indicator" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
        {isActive ? (
          <>
            <MicIcon size={12} className="wave-icon-active" />
            <span>{volume > 5 ? 'Mic Active' : 'Listening...'}</span>
          </>
        ) : (
          <>
            <MicOffIcon size={12} className="wave-icon-idle" />
            <span>Mic Idle</span>
          </>
        )}
      </span>
    </div>
  );
}
