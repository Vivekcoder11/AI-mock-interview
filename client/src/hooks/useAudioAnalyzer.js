import { useState, useEffect, useRef, useCallback } from 'react';

const COMMON_FILLERS = [
  'um', 'uh', 'er', 'ah', 'like', 'you know',
  'basically', 'actually', 'literally', 'sort of', 'kind of', 'i mean'
];

export function useAudioAnalyzer({ stream, isRecording, transcriptText = '', elapsedSeconds = 0 }) {
  const [volume, setVolume] = useState(0);
  const [frequencyData, setFrequencyData] = useState([]);
  const [fillerStats, setFillerStats] = useState({
    totalCount: 0,
    breakdown: {},
    recentFiller: null
  });
  const [pacing, setPacing] = useState({
    wpm: 0,
    status: 'Ready',
    color: 'neutral'
  });

  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const sourceRef = useRef(null);
  const animFrameRef = useRef(null);
  const volumeHistoryRef = useRef([]);

  // Initialize Web Audio API Analyser
  useEffect(() => {
    if (!stream || !isRecording) {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      setVolume(0);
      setFrequencyData([]);
      return;
    }

    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;

      const audioCtx = new AudioContext();
      audioContextRef.current = audioCtx;

      // Resume context if suspended
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }

      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.8;
      analyserRef.current = analyser;

      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);
      sourceRef.current = source;

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      const updateAnalysis = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);

        // Calculate average amplitude (volume)
        let sum = 0;
        const normalizedFrequencies = [];
        for (let i = 0; i < bufferLength; i++) {
          sum += dataArray[i];
          normalizedFrequencies.push(dataArray[i] / 255);
        }
        const avg = sum / bufferLength;
        const normalizedVolume = Math.min(100, Math.round((avg / 128) * 100));

        setVolume(normalizedVolume);
        setFrequencyData(normalizedFrequencies.slice(0, 16)); // top 16 bands
        volumeHistoryRef.current.push(normalizedVolume);
        if (volumeHistoryRef.current.length > 500) {
          volumeHistoryRef.current.shift();
        }

        animFrameRef.current = requestAnimationFrame(updateAnalysis);
      };

      updateAnalysis();
    } catch (err) {
      console.warn('Web Audio API error:', err);
    }

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (sourceRef.current) {
        sourceRef.current.disconnect();
        sourceRef.current = null;
      }
      if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
        audioContextRef.current.close().catch(() => {});
      }
    };
  }, [stream, isRecording]);

  // Analyze filler words in real-time from transcript text
  useEffect(() => {
    if (!transcriptText) {
      setFillerStats({ totalCount: 0, breakdown: {}, recentFiller: null });
      return;
    }

    const lower = transcriptText.toLowerCase();
    const breakdown = {};
    let totalCount = 0;
    let latestFiller = null;

    // Check multi-word fillers first
    const multiWords = ['you know', 'sort of', 'kind of', 'i mean'];
    for (const phrase of multiWords) {
      const regex = new RegExp(`\\b${phrase}\\b`, 'gi');
      const matches = lower.match(regex);
      if (matches) {
        breakdown[phrase] = matches.length;
        totalCount += matches.length;
        latestFiller = phrase;
      }
    }

    // Check single word fillers
    const tokens = lower.replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
    const singleWords = ['um', 'uh', 'er', 'ah', 'like', 'basically', 'actually', 'literally'];
    for (const word of tokens) {
      if (singleWords.includes(word)) {
        breakdown[word] = (breakdown[word] || 0) + 1;
        totalCount += 1;
        latestFiller = word;
      }
    }

    setFillerStats({
      totalCount,
      breakdown,
      recentFiller: latestFiller
    });
  }, [transcriptText]);

  // Calculate real-time speaking pace (Words Per Minute)
  useEffect(() => {
    const words = transcriptText.trim() ? transcriptText.trim().split(/\s+/).length : 0;
    if (elapsedSeconds < 5 || words === 0) {
      setPacing({ wpm: 0, status: 'Speaking...', color: 'neutral' });
      return;
    }

    const minutes = elapsedSeconds / 60;
    const currentWpm = Math.round(words / minutes);

    let status = 'Optimal Pace';
    let color = 'good';

    if (currentWpm < 95) {
      status = 'Pace: Deliberate / Slow';
      color = 'warn';
    } else if (currentWpm > 175) {
      status = 'Pace: Rapid / Slow Down';
      color = 'warn';
    } else if (currentWpm >= 110 && currentWpm <= 160) {
      status = 'Pace: Optimal & Confident';
      color = 'good';
    }

    setPacing({
      wpm: currentWpm,
      status,
      color
    });
  }, [transcriptText, elapsedSeconds]);

  // Function to build structured audio analytics payload for submission
  const getAnalyticsSnapshot = useCallback(() => {
    const words = transcriptText.trim() ? transcriptText.trim().split(/\s+/).length : 0;
    const minutes = Math.max(0.1, elapsedSeconds / 60);
    const finalWpm = Math.round(words / minutes);

    const avgVol = volumeHistoryRef.current.length > 0
      ? Math.round(volumeHistoryRef.current.reduce((a, b) => a + b, 0) / volumeHistoryRef.current.length)
      : 50;

    // Fluency score (0-100) based on filler density and pacing
    const fillerDensity = words > 0 ? (fillerStats.totalCount / words) * 100 : 0;
    let fluencyScore = 100;
    if (fillerDensity > 8) fluencyScore -= 35;
    else if (fillerDensity > 4) fluencyScore -= 20;
    else if (fillerDensity > 2) fluencyScore -= 10;

    if (finalWpm < 85 || finalWpm > 185) fluencyScore -= 15;
    fluencyScore = Math.max(25, Math.min(100, fluencyScore));

    return {
      wordCount: words,
      elapsedSeconds,
      wordsPerMinute: finalWpm,
      fillerCount: fillerStats.totalCount,
      fillerBreakdown: fillerStats.breakdown,
      avgVolume: avgVol,
      fluencyScore
    };
  }, [transcriptText, elapsedSeconds, fillerStats]);

  return {
    volume,
    frequencyData,
    fillerStats,
    pacing,
    getAnalyticsSnapshot
  };
}
