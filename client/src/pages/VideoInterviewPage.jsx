import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import PressureTimer from '../components/PressureTimer';
import AudioWaveVisualizer from '../components/AudioWaveVisualizer';
import ThemeToggle from '../components/ThemeToggle';
import { useAudioAnalyzer } from '../hooks/useAudioAnalyzer';
import { CameraIcon, CameraOffIcon, MicIcon, MicOffIcon, SpeakerIcon, PhoneOffIcon, StopIcon, BotIcon, SparklesIcon } from '../components/Icons';

export default function VideoInterviewPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState(null);
  const [answer, setAnswer] = useState('');
  const [scratchpad, setScratchpad] = useState('');
  const [activeTab, setActiveTab] = useState('answer'); // 'answer' | 'scratchpad'
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  // Timed Pressure & Audio Analytics state
  const [elapsedTime, setElapsedTime] = useState(0);
  const [audioStream, setAudioStream] = useState(null);

  // Video & Voice states
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [aiCaption, setAiCaption] = useState('AI Interviewer is preparing your question...');

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const audioStreamRef = useRef(null);
  const recognitionRef = useRef(null);

  // Real-time Audio Analyzer hook
  const { volume, frequencyData, fillerStats, pacing, getAnalyticsSnapshot } = useAudioAnalyzer({
    stream: audioStream,
    isRecording: isListening,
    transcriptText: answer,
    elapsedSeconds: elapsedTime
  });

  useEffect(() => {
    fetchCurrentQuestion();

    // Start webcam automatically
    startCamera();

    // Init Speech Recognition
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
      stopCamera();
      if (audioStreamRef.current) {
        audioStreamRef.current.getTracks().forEach(t => t.stop());
      }
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel();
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
      if (!res.ok) {
        navigate('/setup');
        return;
      }
      const text = await res.text();
      if (!text) {
        navigate('/setup');
        return;
      }
      const data = JSON.parse(text);
      if (!data || !data.active) {
        navigate('/setup');
        return;
      }
      setSession(data);
      setAnswer('');
      setError(null);

      // Trigger AI Speech Synthesis
      speakQuestion(data.question.question);
    } catch (err) {
      console.error('Failed to fetch question:', err);
      navigate('/dashboard');
    } finally {
      setLoading(false);
    }
  };

  const attachVideoRef = (node) => {
    videoRef.current = node;
    if (node && streamRef.current && cameraActive) {
      if (node.srcObject !== streamRef.current) {
        node.srcObject = streamRef.current;
      }
      node.play().catch(e => console.warn('Webcam play error:', e));
    }
  };

  const startCamera = async () => {
    try {
      setCameraError(null);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'user'
        },
        audio: false
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(e => console.warn('Webcam play error:', e));
      }
      setCameraActive(true);
    } catch (e) {
      console.warn('Could not access webcam:', e);
      setCameraActive(false);
      setCameraError(e.name === 'NotAllowedError' ? 'Webcam permission denied in browser' : 'Webcam hardware not detected or busy');
    }
  };

  useEffect(() => {
    if (!loading && cameraActive && streamRef.current && videoRef.current) {
      if (videoRef.current.srcObject !== streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
      }
      videoRef.current.play().catch(() => {});
    }
  }, [loading, cameraActive]);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  };

  const toggleCamera = () => {
    if (cameraActive) {
      stopCamera();
    } else {
      startCamera();
    }
  };

  // AI Speech Synthesis
  const speakQuestion = (text) => {
    if (!window.speechSynthesis) {
      setAiCaption(text);
      return;
    }

    window.speechSynthesis.cancel();
    setAiCaption('Reading question aloud...');
    setIsAiSpeaking(true);

    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.95;
    utter.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find(v => v.lang.startsWith('en') && (v.name.includes('Google') || v.name.includes('Natural') || v.name.includes('Samantha')));
    if (preferred) utter.voice = preferred;

    utter.onstart = () => {
      setAiCaption(text);
    };

    utter.onend = () => {
      setIsAiSpeaking(false);
    };

    utter.onerror = () => {
      setIsAiSpeaking(false);
      setAiCaption(text);
    };

    window.speechSynthesis.speak(utter);
  };

  const toggleSpeechRecognition = async () => {
    if (!recognitionRef.current) {
      alert('Speech Recognition is not supported on this browser. You can type in the response area.');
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
            console.warn('Microphone stream access for visualizer:', micErr);
          }
        }
        recognitionRef.current.start();
        setIsListening(true);
      } catch (err) {
        console.error('Recognition error:', err);
      }
    }
  };

  const handleSubmitAnswer = async (e) => {
    e.preventDefault();
    if (answer.trim().length < 12) {
      setError('Please give a more detailed answer (minimum 12 characters).');
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
    }
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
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
        throw new Error(data.error || 'Failed to evaluate answer');
      }

      if (data.completed) {
        stopCamera();
        navigate(`/result/${data.resultId}`);
      } else {
        await fetchCurrentQuestion();
      }
    } catch (err) {
      setError(err.message || 'Evaluation error. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEndInterview = async () => {
    if (window.confirm('End this live interview round? Progress will be lost.')) {
      stopCamera();
      if (window.speechSynthesis) window.speechSynthesis.cancel();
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
      <div className="video-room-loading">
        <div className="spinner"></div>
        <p>Connecting to Live AI Simulation Room...</p>
      </div>
    );
  }

  const { question, currentIndex, count, progress, roleInfo } = session;
  const isLastQuestion = currentIndex + 1 === count;
  const wordCount = answer.trim() ? answer.trim().split(/\s+/).length : 0;

  return (
    <div className="video-room-container modern-sim-room">
      {/* TOP BAR */}
      <header className="vc-topbar">
        <div className="vc-brand">
          <div className="vc-brand-mark">IR</div>
          <span>InterviewRoom</span>
          <span className="vc-room-subtitle">AI Live Simulation</span>
        </div>

        <div className="vc-meta">
          <div className="vc-live-badge">
            <span className="vc-live-dot"></span>
            LIVE SESSION
          </div>
          <span className="vc-badge-track">{roleInfo?.icon} {roleInfo?.title}</span>
          <span className="meta-divider">·</span>
          <span>Question {currentIndex + 1} of {count}</span>
          <span className="meta-divider">·</span>
          <span style={{ textTransform: 'capitalize' }}>{session.level}</span>
          <ThemeToggle className="vc-theme-toggle" />
          <button
            type="button"
            onClick={handleEndInterview}
            className="room-exit-btn"
            title="Exit simulation"
          >
            <PhoneOffIcon size={14} /> Exit
          </button>
        </div>
      </header>

      {/* PROGRESS FILL */}
      <div className="vc-progress-bar">
        <div className="vc-progress-fill" style={{ width: `${progress}%` }}></div>
      </div>

      {/* MAIN BODY: P2P-STYLE SPLIT VIEW */}
      <div className="vc-body p2p-style-body">
        {/* VIDEO COLUMN */}
        <div className="p2p-video-column vc-video-column">
          {/* AI Interviewer Tile */}
          <div className={`p2p-video-tile vc-tile ai-tile ${isAiSpeaking ? 'speaking' : ''}`}>
            <div className="ai-tile-backdrop"></div>

            <div className="vc-ai-avatar">
              <div className={`vc-ai-orb ${isAiSpeaking ? 'speaking-anim' : ''}`}>
                <div className="ai-orb-core">
                  <BotIcon size={32} />
                </div>
                <div className="ai-orb-ring ring-1"></div>
                <div className="ai-orb-ring ring-2"></div>
              </div>
              <span className="vc-ai-label">AI Interviewer</span>
              <span className="vc-ai-status">{isAiSpeaking ? 'Speaking Question...' : 'Listening to Candidate'}</span>
            </div>

            {/* AI Speech Caption */}
            <div className="vc-question-caption">
              <em>{aiCaption}</em>
            </div>

            {/* AI Action Overlay */}
            <div className="ai-action-dock">
              <button
                type="button"
                onClick={() => speakQuestion(question.question)}
                className="ai-action-btn"
                title="Replay Question Audio"
              >
                <SpeakerIcon size={16} />
                <span>Replay</span>
              </button>
            </div>

            <div className="video-tag remote-tag">
              <SparklesIcon size={12} style={{ display: 'inline', marginRight: '4px' }} />
              Gemini AI Technical Interviewer
            </div>
          </div>

          {/* User Video Tile */}
          <div className="p2p-video-tile vc-tile user-tile">
            {!cameraActive ? (
              <div className="vc-cam-off-placeholder">
                <CameraOffIcon size={38} />
                <p style={{ fontWeight: 600, fontSize: '13px', margin: '4px 0 2px' }}>
                  {cameraError ? 'Webcam Unavailable' : 'Camera is Paused'}
                </p>
                {cameraError && (
                  <p style={{ fontSize: '11px', color: 'rgba(255, 255, 255, 0.5)', maxWidth: '220px', textAlign: 'center' }}>
                    {cameraError}
                  </p>
                )}
                <button
                  type="button"
                  onClick={startCamera}
                  className="button secondary sm"
                  style={{ marginTop: '8px' }}
                >
                  <CameraIcon size={14} style={{ marginRight: '6px' }} /> Turn On Webcam
                </button>
              </div>
            ) : (
              <video
                ref={attachVideoRef}
                autoPlay
                playsInline
                muted
                className="p2p-video-stream vc-user-video"
                onLoadedMetadata={(e) => {
                  e.target.play().catch(() => {});
                }}
              />
            )}
            <div className="video-tag local-tag">You ({user?.username || 'Candidate'})</div>

            {/* FLOATING MEDIA ACTIONS DOCK (MODERN SVGS) */}
            <div className="p2p-media-actions vc-floating-dock">
              <button
                type="button"
                onClick={toggleCamera}
                className={`p2p-media-btn ${!cameraActive ? 'off' : ''}`}
                title={cameraActive ? 'Turn Off Camera' : 'Turn On Camera'}
              >
                {cameraActive ? <CameraIcon size={18} /> : <CameraOffIcon size={18} />}
              </button>

              <button
                type="button"
                onClick={toggleSpeechRecognition}
                className={`p2p-media-btn ${isListening ? 'active-mic' : ''}`}
                title={isListening ? 'Stop Voice Recording' : 'Start Voice Dictation'}
              >
                {isListening ? <StopIcon size={16} /> : <MicIcon size={18} />}
              </button>

              <button
                type="button"
                onClick={handleEndInterview}
                className="p2p-media-btn hangup-btn"
                title="End Interview"
              >
                <PhoneOffIcon size={18} />
              </button>
            </div>
          </div>
        </div>

        {/* WORKSPACE COLUMN */}
        <aside className="p2p-workspace-column vc-workspace-column">
          {/* ACTIVE QUESTION BANNER WITH PRESSURE TIMER */}
          <div className="p2p-active-q-banner">
            <div className="active-q-header">
              <div className="q-badge-meta">
                <span className="q-cat-tag">
                  {question.category === 'behavioral' ? '🗣 Behavioral Round' : '💻 Technical Round'} · {session.level}
                </span>
                <span className="q-index-pill">Question {currentIndex + 1} of {count}</span>
              </div>
              <div className="header-timer-wrap">
                <PressureTimer
                  initialSeconds={session.timerSeconds || 0}
                  questionIndex={currentIndex}
                  onTick={(el) => setElapsedTime(el)}
                  isPaused={submitting}
                />
              </div>
            </div>

            <h2 className="active-q-title">{question.question}</h2>

            {question.tip && (
              <div className="coach-tip-box" style={{ marginTop: '10px' }}>
                <span className="tip-icon">💡</span>
                <span className="tip-text"><strong>Coach Advice:</strong> {question.tip}</span>
              </div>
            )}
          </div>

          {/* TABS BAR */}
          <div className="p2p-tabs-bar">
            <button
              type="button"
              className={`p2p-tab ${activeTab === 'answer' ? 'active' : ''}`}
              onClick={() => setActiveTab('answer')}
            >
              📝 Verbal & Written Response
            </button>
            <button
              type="button"
              className={`p2p-tab ${activeTab === 'scratchpad' ? 'active' : ''}`}
              onClick={() => setActiveTab('scratchpad')}
            >
              💻 Code & Architecture Scratchpad
            </button>
          </div>

          {/* TAB 1: ANSWER WORKSPACE */}
          {activeTab === 'answer' && (
            <form onSubmit={handleSubmitAnswer} className="vc-answer-form p2p-tab-pane">
              {/* REAL-TIME AUDIO ANALYSIS & METRICS BAR */}
              <div className="realtime-audio-bar">
                <AudioWaveVisualizer
                  frequencyData={frequencyData}
                  volume={volume}
                  isActive={isListening}
                />
                <div className="realtime-speech-metrics">
                  {fillerStats.totalCount > 0 && (
                    <span className="metric-pill filler-alert" title={`Detected Fillers: ${Object.entries(fillerStats.breakdown).map(([k, v]) => `${k} (${v})`).join(', ')}`}>
                      ⚠️ {fillerStats.totalCount} filler{fillerStats.totalCount > 1 ? 's' : ''}
                    </span>
                  )}
                  {pacing.wpm > 0 && (
                    <span className={`metric-pill pace-${pacing.color}`}>
                      ⚡ {pacing.wpm} WPM · {pacing.status}
                    </span>
                  )}
                  <span className="vc-word-count-badge">{wordCount} words</span>
                </div>
              </div>

              {error && (
                <div className="vc-error-banner">⚠️ {error}</div>
              )}

              <div className="textarea-wrapper">
                <textarea
                  className="vc-textarea modern-textarea"
                  rows={8}
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder="Speak your answer with the Microphone button or articulate your thoughts, technical trade-offs, and design details here..."
                  disabled={submitting}
                  required
                />
              </div>

              <div className="vc-form-footer">
                <button
                  type="button"
                  onClick={toggleSpeechRecognition}
                  className={`voice-record-btn-pill ${isListening ? 'recording' : ''}`}
                >
                  {isListening ? (
                    <>
                      <StopIcon size={14} /> Stop Dictation
                    </>
                  ) : (
                    <>
                      <MicIcon size={14} /> Start Voice Dictation
                    </>
                  )}
                </button>

                <button type="submit" disabled={submitting} className="button primary lg vc-submit-action">
                  {submitting
                    ? 'AI is Evaluating...'
                    : isLastQuestion
                    ? '✅ Complete & View Full Report'
                    : '➡️ Submit & Next Question'}
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: SCRATCHPAD */}
          {activeTab === 'scratchpad' && (
            <div className="p2p-tab-pane scratchpad-pane">
              <div className="scratchpad-header">
                <span className="muted">Use this scratchpad to draft algorithms, pseudo-code, database schemas, or system design diagrams.</span>
              </div>
              <textarea
                className="p2p-scratchpad-area"
                value={scratchpad}
                onChange={(e) => setScratchpad(e.target.value)}
                placeholder="// Write code, pseudo-code, API routes, or database schemas here..."
              />
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
