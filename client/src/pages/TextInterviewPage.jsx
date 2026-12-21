import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import PressureTimer from '../components/PressureTimer';
import AudioWaveVisualizer from '../components/AudioWaveVisualizer';
import { useAudioAnalyzer } from '../hooks/useAudioAnalyzer';
import { MicIcon, StopIcon } from '../components/Icons';

export default function TextInterviewPage() {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState(null);
  const [answer, setAnswer] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [isListening, setIsListening] = useState(false);

  // Timed Pressure & Audio Analytics state
  const [elapsedTime, setElapsedTime] = useState(0);
  const [audioStream, setAudioStream] = useState(null);

  const recognitionRef = useRef(null);
  const audioStreamRef = useRef(null);

  // Audio Analyzer hook
  const { volume, frequencyData, fillerStats, pacing, getAnalyticsSnapshot } = useAudioAnalyzer({
    stream: audioStream,
    isRecording: isListening,
    transcriptText: answer,
    elapsedSeconds: elapsedTime
  });

  useEffect(() => {
    fetchCurrentQuestion();

    // Setup speech recognition if available
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onresult = (event) => {
        let interim = '';
        let finalChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const t = event.results[i][0].transcript;
          if (event.results[i].isFinal) finalChunk += t + ' ';
          else interim += t;
        }
        setAnswer(prev => (prev.trim() + ' ' + finalChunk + interim).trim());
      };

      recognition.onerror = (e) => {
        console.warn('Speech recognition error:', e.error);
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
    }

    return () => {
      if (audioStreamRef.current) {
        audioStreamRef.current.getTracks().forEach(t => t.stop());
      }
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
    };
  }, []);

  const fetchCurrentQuestion = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/interview/current', { credentials: 'include' });
      const data = await res.json();
      if (!res.ok || !data.active) {
        navigate('/setup');
        return;
      }
      setSession(data);
      setAnswer('');
      setError(null);
    } catch (err) {
      console.error('Failed to fetch question:', err);
      navigate('/dashboard');
    } finally {
      setLoading(false);
    }
  };

  const toggleSpeech = async () => {
    if (!recognitionRef.current) {
      alert('Speech Recognition is not supported by your browser. You can type your answer directly.');
      return;
    }

    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      try {
        if (!audioStreamRef.current) {
          try {
            const aStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            audioStreamRef.current = aStream;
            setAudioStream(aStream);
          } catch (micErr) {
            console.warn('Microphone access for visualizer:', micErr);
          }
        }
        recognitionRef.current.start();
        setIsListening(true);
      } catch (err) {
        console.error('Recognition start error:', err);
      }
    }
  };

  const handleSubmitAnswer = async (e) => {
    e.preventDefault();
    if (answer.trim().length < 12) {
      setError('Please provide a more complete answer before proceeding (min 12 characters).');
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
    }

    setError(null);
    setSubmitting(true);

    const analytics = getAnalyticsSnapshot();

    try {
      const res = await fetch('/api/interview/answer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          answer,
          timeTakenSeconds: elapsedTime,
          audioAnalytics: analytics
        })
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to submit answer');
      }

      if (data.completed) {
        navigate(`/result/${data.resultId}`);
      } else {
        await fetchCurrentQuestion();
      }
    } catch (err) {
      setError(err.message || 'Error evaluating answer. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuit = async () => {
    if (window.confirm('Are you sure you want to end this interview session? Unsaved progress will be lost.')) {
      try {
        await fetch('/api/interview/quit', { method: 'POST', credentials: 'include' });
      } catch (e) {
        console.error(e);
      }
      navigate('/dashboard');
    }
  };

  if (loading || !session) {
    return (
      <div className="page-shell">
        <div style={{ display: 'grid', placeItems: 'center', minHeight: '60vh' }}>
          <div className="spinner"></div>
        </div>
      </div>
    );
  }

  const { question, currentIndex, count, progress, roleInfo } = session;
  const isLastQuestion = currentIndex + 1 === count;
  const wordCount = answer.trim() ? answer.trim().split(/\s+/).length : 0;

  return (
    <div className="page-shell interview-shell">
      {/* Top Bar with Progress */}
      <div className="interview-top-meta">
        <div className="meta-left">
          <span className="role-tag" style={{ color: roleInfo?.color, borderColor: roleInfo?.borderColor }}>
            {roleInfo?.icon} {roleInfo?.title}
          </span>
          <span className="meta-sep">·</span>
          <span className="level-badge">{session.level}</span>
          <span className="meta-sep">·</span>
          <span className="type-badge">{session.interviewType}</span>
        </div>

        <div className="meta-right">
          <span className="q-counter">
            Question <strong>{currentIndex + 1}</strong> of {count}
          </span>
          <button onClick={handleQuit} className="quit-btn" title="Exit interview">
            ✕ Exit
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${progress}%` }}></div>
      </div>

      {/* TIMED PRESSURE TIMER */}
      <div className="text-pressure-wrapper">
        <PressureTimer
          initialSeconds={session.timerSeconds || 0}
          questionIndex={currentIndex}
          onTick={(el) => setElapsedTime(el)}
          isPaused={submitting}
        />
      </div>

      {/* Main Question Card */}
      <div className="question-card panel">
        <div className="q-badge-row">
          <span className="category-pill">
            {question.category === 'behavioral' ? '🗣 Behavioral Question' : '💻 Technical Question'}
          </span>
          <span className="progress-pct">{progress}% Completed</span>
        </div>

        <h1 className="question-text">{question.question}</h1>

        {question.tip && (
          <div className="coach-tip-box">
            <span className="tip-icon">💡</span>
            <span className="tip-text"><strong>Interviewer Coach Note:</strong> {question.tip}</span>
          </div>
        )}
      </div>

      {/* Answer Form */}
      <form onSubmit={handleSubmitAnswer} className="answer-card panel">
        <div className="answer-header">
          <label htmlFor="interview-answer" className="answer-label">
            Your Response
          </label>
          <div className="answer-tools">
            <button
              type="button"
              onClick={toggleSpeech}
              className={`voice-record-btn ${isListening ? 'listening' : ''}`}
            >
              {isListening ? (
                <>
                  <StopIcon size={14} style={{ marginRight: '6px' }} />
                  <span>Stop Dictation</span>
                </>
              ) : (
                <>
                  <MicIcon size={14} style={{ marginRight: '6px' }} />
                  <span>Voice Dictate</span>
                </>
              )}
            </button>
            <span className="word-count">{wordCount} word{wordCount !== 1 ? 's' : ''}</span>
          </div>
        </div>

        {/* Real-time Audio Visualizer & Metrics */}
        <div className="realtime-audio-bar">
          <AudioWaveVisualizer
            frequencyData={frequencyData}
            volume={volume}
            isActive={isListening}
          />
          <div className="realtime-speech-metrics">
            {fillerStats.totalCount > 0 && (
              <span className="metric-pill filler-alert" title={`Fillers: ${Object.entries(fillerStats.breakdown).map(([k, v]) => `${k} (${v})`).join(', ')}`}>
                ⚠️ {fillerStats.totalCount} filler{fillerStats.totalCount > 1 ? 's' : ''}
              </span>
            )}
            {pacing.wpm > 0 && (
              <span className={`metric-pill pace-${pacing.color}`}>
                ⚡ {pacing.wpm} WPM · {pacing.status}
              </span>
            )}
          </div>
        </div>

        {error && (
          <div className="alert-banner error" style={{ marginBottom: '14px' }}>
            <span>⚠️ {error}</span>
          </div>
        )}

        <textarea
          id="interview-answer"
          rows={9}
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="Articulate your thought process, architecture, key trade-offs, and implementation details here... or use the Voice Dictate button to speak."
          disabled={submitting}
          required
        />

        <div className="answer-actions">
          <button
            type="submit"
            disabled={submitting}
            className="button primary lg"
            style={{ minWidth: '220px' }}
          >
            {submitting
              ? 'Analyzing with AI Evaluation...'
              : isLastQuestion
              ? '✅ Finish & View Diagnostic Report'
              : '➡️ Submit & Next Question'}
          </button>
        </div>
      </form>
    </div>
  );
}
