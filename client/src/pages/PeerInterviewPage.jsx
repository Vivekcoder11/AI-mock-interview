import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import ThemeToggle from '../components/ThemeToggle';
import { CameraIcon, CameraOffIcon, MicIcon, MicOffIcon, PhoneOffIcon } from '../components/Icons';

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun4.l.google.com:19302' }
  ]
};

export default function PeerInterviewPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Lobby vs In-Room state
  const [inRoom, setInRoom] = useState(false);
  const [roomCode, setRoomCode] = useState(searchParams.get('room') || '');
  const [role, setRole] = useState('interviewer'); // 'interviewer' | 'candidate'
  const [copyCodeSuccess, setCopyCodeSuccess] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [networkIp, setNetworkIp] = useState('');

  useEffect(() => {
    fetch('/api/network-ip')
      .then(res => res.json())
      .then(data => {
        if (data && data.ip) setNetworkIp(data.ip);
      })
      .catch(() => {});
  }, []);

  // Peers & Socket state
  const [peers, setPeers] = useState([]);
  const [selfSocketId, setSelfSocketId] = useState('');

  // Media state
  const [cameraActive, setCameraActive] = useState(true);
  const [micActive, setMicActive] = useState(true);

  // In-Room Panels & Collaboration
  const [activeSideTab, setActiveSideTab] = useState('questions'); // 'questions' | 'scratchpad' | 'chat'
  const [activeQuestion, setActiveQuestion] = useState(null);
  const [sharedNotes, setSharedNotes] = useState('');
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');

  // Questions Bank Browser (for interviewer)
  const [questionBank, setQuestionBank] = useState([]);
  const [selectedRoleTrack, setSelectedRoleTrack] = useState('fullstack');
  const [loadingQuestions, setLoadingQuestions] = useState(false);

  // Peer Scorecard state
  const [scorecard, setScorecard] = useState({
    scores: { technical: 80, communication: 80, problemSolving: 80 },
    overallScore: 80,
    strengths: '',
    improvements: '',
    verdict: 'Pending',
    submitted: false
  });
  const [showScoreModal, setShowScoreModal] = useState(false);

  // Synchronized Room Timer
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);

  // Refs
  const socketRef = useRef(null);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const localStreamRef = useRef(null);
  const pcRef = useRef(null);
  const isInitiatorRef = useRef(false);

  const leaveRoom = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(t => t.stop());
      localStreamRef.current = null;
    }
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setInRoom(false);
    setPeers([]);
  }, []);

  const fetchQuestions = useCallback(async (track) => {
    try {
      setLoadingQuestions(true);
      const res = await fetch(`/api/peer/questions?role=${track}&level=intermediate`);
      if (res.ok) {
        const data = await res.json();
        setQuestionBank(data.questions || []);
      }
    } catch (e) {
      console.warn('Failed to load questions:', e);
    } finally {
      setLoadingQuestions(false);
    }
  }, []);

  // Load question bank for interviewers
  useEffect(() => {
    fetchQuestions(selectedRoleTrack);
  }, [selectedRoleTrack, fetchQuestions]);

  // Timer interval
  useEffect(() => {
    let interval = null;
    if (timerRunning) {
      interval = setInterval(() => {
        setTimerSeconds(s => s + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [timerRunning]);

  // Clean up WebRTC and socket on unmount
  useEffect(() => {
    return () => {
      leaveRoom();
    };
  }, [leaveRoom]);

  const generateRoomCode = () => {
    const code = 'MOCK-' + Math.random().toString(36).substring(2, 6).toUpperCase();
    setRoomCode(code);
  };

  const handleJoinLobby = async (e) => {
    e.preventDefault();
    if (!roomCode.trim()) return;

    setSearchParams({ room: roomCode.trim().toUpperCase() });
    setInRoom(true);

    // Start local media
    await initLocalMedia();

    // Connect Socket.io
    initSocket(roomCode.trim().toUpperCase());
  };

  const initLocalMedia = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: true
      });
      localStreamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
      setCameraActive(true);
      setMicActive(true);
    } catch (err) {
      console.warn('Could not acquire camera/mic stream:', err);
    }
  };

  const initSocket = (roomId) => {
    const socket = io();
    socketRef.current = socket;

    socket.on('connect', () => {
      setSelfSocketId(socket.id);
      socket.emit('join-peer-room', {
        roomId,
        username: user?.username || 'Peer Candidate',
        role
      });
    });

    socket.on('room-state-init', (state) => {
      setSelfSocketId(state.selfId || socket.id);
      setPeers(state.peers || []);
      if (state.sharedNotes) setSharedNotes(state.sharedNotes);
      if (state.activeQuestion) setActiveQuestion(state.activeQuestion);
      if (state.scorecard) setScorecard(state.scorecard);

      const other = (state.peers || []).find(p => p.id !== state.selfId);
      if (other) {
        // We are joining an existing peer, initiate WebRTC connection
        isInitiatorRef.current = true;
        createPeerConnection(other.id);
      }
    });

    socket.on('peer-joined', ({ peerId, peers: updatedPeers }) => {
      setPeers(updatedPeers || []);
      // Other peer joined, prepare peer connection
      createPeerConnection(peerId);
    });

    socket.on('peer-signal', async ({ from, signal }) => {
      if (!pcRef.current) {
        createPeerConnection(from);
      }

      const pc = pcRef.current;
      if (signal.type === 'offer') {
        await pc.setRemoteDescription(new RTCSessionDescription(signal));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('peer-signal', { to: from, signal: answer });
      } else if (signal.type === 'answer') {
        await pc.setRemoteDescription(new RTCSessionDescription(signal));
      } else if (signal.candidate) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
        } catch (e) {
          console.warn('Error adding received ice candidate:', e);
        }
      }
    });

    socket.on('sync-question', ({ question }) => {
      setActiveQuestion(question);
    });

    socket.on('sync-notes', ({ notes }) => {
      setSharedNotes(notes);
    });

    socket.on('sync-scorecard', ({ scorecard: updatedCard }) => {
      setScorecard(updatedCard);
      if (updatedCard.submitted) {
        setShowScoreModal(true);
      }
    });

    socket.on('sync-timer', ({ action }) => {
      if (action === 'start') setTimerRunning(true);
      if (action === 'pause') setTimerRunning(false);
      if (action === 'reset') {
        setTimerRunning(false);
        setTimerSeconds(0);
      }
    });

    socket.on('receive-chat', (message) => {
      setChatMessages(prev => [...prev, message]);
    });

    socket.on('peer-left', ({ peers: updatedPeers }) => {
      setPeers(updatedPeers || []);
      setRemotePeerId(null);
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = null;
      }
    });
  };

  const createPeerConnection = (targetPeerId) => {
    if (pcRef.current) return pcRef.current;

    const pc = new RTCPeerConnection(ICE_SERVERS);
    pcRef.current = pc;

    // Attach local tracks
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => {
        pc.addTrack(track, localStreamRef.current);
      });
    }

    // Handle remote track
    pc.ontrack = (event) => {
      if (remoteVideoRef.current && event.streams && event.streams[0]) {
        remoteVideoRef.current.srcObject = event.streams[0];
      }
    };

    // Handle ICE candidates
    pc.onicecandidate = (event) => {
      if (event.candidate && socketRef.current) {
        socketRef.current.emit('peer-signal', {
          to: targetPeerId,
          signal: { candidate: event.candidate }
        });
      }
    };

    // If initiator, create offer
    if (isInitiatorRef.current) {
      pc.onnegotiationneeded = async () => {
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socketRef.current.emit('peer-signal', {
            to: targetPeerId,
            signal: offer
          });
        } catch (err) {
          console.warn('Negotiation error:', err);
        }
      };
    }

    return pc;
  };

  const toggleCamera = () => {
    if (localStreamRef.current) {
      const track = localStreamRef.current.getVideoTracks()[0];
      if (track) {
        track.enabled = !track.enabled;
        setCameraActive(track.enabled);
      }
    }
  };

  const toggleMic = () => {
    if (localStreamRef.current) {
      const track = localStreamRef.current.getAudioTracks()[0];
      if (track) {
        track.enabled = !track.enabled;
        setMicActive(track.enabled);
      }
    }
  };

  const handleNotesChange = (e) => {
    const val = e.target.value;
    setSharedNotes(val);
    if (socketRef.current) {
      socketRef.current.emit('sync-notes', { notes: val });
    }
  };

  const handlePushQuestion = (q) => {
    setActiveQuestion(q);
    if (socketRef.current) {
      socketRef.current.emit('sync-question', { question: q });
    }
  };

  const handleSendChat = (e) => {
    e.preventDefault();
    if (!chatInput.trim() || !socketRef.current) return;

    socketRef.current.emit('send-chat', {
      message: {
        senderName: user?.username || (role === 'interviewer' ? 'Interviewer' : 'Candidate'),
        text: chatInput.trim()
      }
    });
    setChatInput('');
  };

  const handleTimerAction = (action) => {
    if (action === 'start') setTimerRunning(true);
    if (action === 'pause') setTimerRunning(false);
    if (action === 'reset') {
      setTimerRunning(false);
      setTimerSeconds(0);
    }

    if (socketRef.current) {
      socketRef.current.emit('sync-timer', { action });
    }
  };

  const handleUpdateScorecard = (field, value) => {
    setScorecard(prev => {
      const next = { ...prev };
      if (field in next.scores) {
        next.scores[field] = Number(value);
        const vals = Object.values(next.scores);
        next.overallScore = Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
      } else {
        next[field] = value;
      }
      return next;
    });
  };

  const handleSubmitScorecard = () => {
    const updated = {
      ...scorecard,
      submitted: true,
      verdict: scorecard.overallScore >= 75 ? 'Recommended for Hire' : scorecard.overallScore >= 60 ? 'Lean Hire' : 'Needs Further Practice'
    };
    setScorecard(updated);
    setShowScoreModal(true);

    if (socketRef.current) {
      socketRef.current.emit('sync-scorecard', { scorecard: updated });
    }
  };

  const getNetworkInviteUrl = () => {
    if (networkIp && networkIp !== '127.0.0.1' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      return `${window.location.protocol}//${networkIp}:${window.location.port || '5173'}/peer-interview?room=${roomCode}`;
    }
    return `${window.location.origin}/peer-interview?room=${roomCode}`;
  };

  const copyRoomLink = (target = 'network') => {
    const url = target === 'local'
      ? `${window.location.origin}/peer-interview?room=${roomCode}`
      : getNetworkInviteUrl();
    navigator.clipboard.writeText(url);
    setCopyCodeSuccess(true);
    setTimeout(() => setCopyCodeSuccess(false), 2200);
  };

  const formatTimer = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // ── LOBBY VIEW ─────────────────────────────────────────────────────────────
  if (!inRoom) {
    return (
      <div className="page-shell p2p-lobby-shell">
        <div className="setup-header">
          <div className="eyebrow-badge">
            <span className="dot"></span>
            <span>Real-Time Peer-to-Peer Mock Room</span>
          </div>
          <h1>Live Peer Interview Room</h1>
          <p className="muted">
            Practice live technical & behavioral interviews with peers, friends, or study partners. Real-time video/audio, synchronized question bank, collaborative coding scratchpad, and live grading scorecard.
          </p>
        </div>

        <div className="p2p-lobby-grid">
          {/* CREATE OR JOIN CARD */}
          <div className="panel lobby-card">
            <h2>Join or Create Room</h2>
            <p className="muted" style={{ marginBottom: '20px' }}>
              Create a custom room or enter an invite code shared with you.
            </p>

            <form onSubmit={handleJoinLobby} className="lobby-form">
              <div className="form-group">
                <label>Room Code</label>
                <div className="room-input-group">
                  <input
                    type="text"
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    placeholder="e.g. MOCK-7A2B"
                    required
                    style={{ textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '700' }}
                  />
                  <button
                    type="button"
                    onClick={generateRoomCode}
                    className="button secondary sm"
                  >
                    Generate Code
                  </button>
                </div>
              </div>

              <div className="form-group" style={{ marginTop: '18px' }}>
                <label>Your Initial Role</label>
                <div className="p2p-role-selector">
                  <label className={`role-pill ${role === 'interviewer' ? 'active' : ''}`}>
                    <input
                      type="radio"
                      name="p2p-role"
                      value="interviewer"
                      checked={role === 'interviewer'}
                      onChange={() => setRole('interviewer')}
                    />
                    <span>🧑‍💼 Peer Interviewer</span>
                  </label>
                  <label className={`role-pill ${role === 'candidate' ? 'active' : ''}`}>
                    <input
                      type="radio"
                      name="p2p-role"
                      value="candidate"
                      checked={role === 'candidate'}
                      onChange={() => setRole('candidate')}
                    />
                    <span>🎯 Candidate</span>
                  </label>
                </div>
              </div>

              <button type="submit" className="button primary xl full-width" style={{ marginTop: '24px' }}>
                🚀 Enter Live P2P Room
              </button>
            </form>
          </div>

          {/* HOW IT WORKS HIGHLIGHTS */}
          <div className="panel lobby-guide-card">
            <h3>How Peer-to-Peer Mock Works</h3>
            <ul className="guide-features-list">
              <li>
                <strong>📹 Direct WebRTC Video & Audio:</strong> Low latency, encrypted browser-to-browser streaming without intermediaries.
              </li>
              <li>
                <strong>📋 Synchronized Question Push:</strong> The interviewer browses hundreds of curated tech & behavioral questions and pushes them to the candidate in real-time.
              </li>
              <li>
                <strong>💻 Shared Collaborative Scratchpad:</strong> Live co-editing for coding problems, system architecture notes, or STAR bullet points.
              </li>
              <li>
                <strong>⭐ Live Scorecard & Feedback:</strong> Grade technical depth, communication, and problem-solving to generate an instant post-interview peer report.
              </li>
            </ul>
          </div>
        </div>
      </div>
    );
  }

  // ── IN-ROOM VIEW ───────────────────────────────────────────────────────────
  const otherPeer = peers.find(p => p.id !== selfSocketId);

  return (
    <div className="p2p-room-container">
      {/* TOP BAR */}
      <header className="p2p-topbar">
        <div className="p2p-brand-group">
          <div className="vc-brand-mark">P2P</div>
          <div className="p2p-room-tag">
            <span>Room:</span>
            <strong>{roomCode}</strong>
            <button
              type="button"
              onClick={copyRoomLink}
              className="p2p-copy-btn"
              title="Copy invite link to share with peer"
            >
              {copyCodeSuccess ? '✓ Copied!' : '📋 Copy Link'}
            </button>
            <button
              type="button"
              onClick={() => setShowInviteModal(true)}
              className="p2p-copy-btn"
              style={{ background: '#10b981', color: '#ffffff', fontWeight: 700 }}
              title="Invite instructions for other computers"
            >
              👥 Invite
            </button>
          </div>
        </div>

        {/* TIMER BAR */}
        <div className="p2p-timer-group">
          <span className="p2p-timer-clock">⏱️ {formatTimer(timerSeconds)}</span>
          <div className="p2p-timer-actions">
            {!timerRunning ? (
              <button type="button" onClick={() => handleTimerAction('start')} className="p2p-timer-btn" title="Start Timer">
                ▶
              </button>
            ) : (
              <button type="button" onClick={() => handleTimerAction('pause')} className="p2p-timer-btn" title="Pause Timer">
                ⏸
              </button>
            )}
            <button type="button" onClick={() => handleTimerAction('reset')} className="p2p-timer-btn" title="Reset Timer">
              ↺
            </button>
          </div>
        </div>

        {/* PEER STATUS & CONTROLS */}
        <div className="p2p-top-right">
          <div className="peer-status-pill">
            <span className={`status-dot ${otherPeer ? 'online' : 'waiting'}`} />
            <span>{otherPeer ? `Connected: ${otherPeer.username}` : 'Waiting for peer...'}</span>
          </div>

          <div className="p2p-role-switch">
            <button
              type="button"
              onClick={() => setRole('interviewer')}
              className={`role-switch-btn ${role === 'interviewer' ? 'active' : ''}`}
            >
              Interviewer
            </button>
            <button
              type="button"
              onClick={() => setRole('candidate')}
              className={`role-switch-btn ${role === 'candidate' ? 'active' : ''}`}
            >
              Candidate
            </button>
          </div>

          <ThemeToggle className="p2p-theme-toggle" />

          <button type="button" onClick={leaveRoom} className="room-exit-btn" title="Leave room">
            <PhoneOffIcon size={14} />
            <span>Leave</span>
          </button>
        </div>
      </header>

      {/* MAIN BODY: VIDEO FEEDS + WORKSPACE */}
      <div className="p2p-body">
        {/* VIDEO COLUMN */}
        <div className="p2p-video-column">
          {/* Remote Video Tile */}
          <div className="p2p-video-tile remote-tile">
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              className="p2p-video-stream"
            />
            {!otherPeer && (
              <div className="p2p-waiting-overlay">
                <div className="spinner"></div>
                <p>Waiting for peer to connect...</p>
                <span className="muted" style={{ fontSize: '12px' }}>Share code <strong>{roomCode}</strong> with your partner</span>
              </div>
            )}
            <div className="video-tag remote-tag">
              {otherPeer ? otherPeer.username : 'Peer (Awaiting connection)'}
            </div>
          </div>

          {/* Local Video Tile */}
          <div className="p2p-video-tile local-tile">
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className="p2p-video-stream"
              style={{ display: cameraActive ? 'block' : 'none' }}
            />
            {!cameraActive && (
              <div className="p2p-cam-off-overlay">
                <CameraOffIcon size={32} style={{ color: 'rgba(255, 255, 255, 0.4)', marginBottom: '6px' }} />
                <span>Camera Off</span>
              </div>
            )}
            <div className="video-tag local-tag">
              You ({user?.username}) · {role}
            </div>

            {/* In-tile media controls (Modern SVGs) */}
            <div className="p2p-media-actions">
              <button
                type="button"
                onClick={toggleCamera}
                className={`p2p-media-btn ${!cameraActive ? 'off' : ''}`}
                title={cameraActive ? 'Turn Off Camera' : 'Turn On Camera'}
              >
                {cameraActive ? <CameraIcon size={16} /> : <CameraOffIcon size={16} />}
              </button>
              <button
                type="button"
                onClick={toggleMic}
                className={`p2p-media-btn ${!micActive ? 'off' : ''}`}
                title={micActive ? 'Mute Microphone' : 'Unmute Microphone'}
              >
                {micActive ? <MicIcon size={16} /> : <MicOffIcon size={16} />}
              </button>
            </div>
          </div>
        </div>

        {/* WORKSPACE COLUMN */}
        <div className="p2p-workspace-column">
          {/* ACTIVE QUESTION BANNER */}
          <div className="p2p-active-q-banner">
            <div className="active-q-header">
              <span className="eyebrow">Active Interview Question</span>
              {activeQuestion && (
                <span className="q-cat-tag">{activeQuestion.category} · {activeQuestion.role}</span>
              )}
            </div>
            {activeQuestion ? (
              <div className="active-q-content">
                <h3>{activeQuestion.question}</h3>
                {activeQuestion.tip && (
                  <p className="active-q-tip">💡 <em>Interviewer Tip:</em> {activeQuestion.tip}</p>
                )}
              </div>
            ) : (
              <div className="active-q-empty">
                {role === 'interviewer'
                  ? '👉 Select a question from the question bank below to push to candidate.'
                  : '⏳ Waiting for interviewer to push the first question...'}
              </div>
            )}
          </div>

          {/* WORKSPACE TABS */}
          <div className="p2p-tabs-bar">
            <button
              type="button"
              className={`p2p-tab ${activeSideTab === 'questions' ? 'active' : ''}`}
              onClick={() => setActiveSideTab('questions')}
            >
              📋 Question Bank & Scorecard
            </button>
            <button
              type="button"
              className={`p2p-tab ${activeSideTab === 'scratchpad' ? 'active' : ''}`}
              onClick={() => setActiveSideTab('scratchpad')}
            >
              💻 Shared Scratchpad
            </button>
            <button
              type="button"
              className={`p2p-tab ${activeSideTab === 'chat' ? 'active' : ''}`}
              onClick={() => setActiveSideTab('chat')}
            >
              💬 In-Call Chat ({chatMessages.length})
            </button>
          </div>

          {/* TAB CONTENT 1: QUESTION BANK & SCORECARD */}
          {activeSideTab === 'questions' && (
            <div className="p2p-tab-pane questions-pane">
              {role === 'interviewer' ? (
                <div className="interviewer-console-grid">
                  {/* QUESTION PICKER */}
                  <div className="interviewer-q-box">
                    <div className="q-box-filter">
                      <label>Question Track:</label>
                      <select
                        value={selectedRoleTrack}
                        onChange={(e) => setSelectedRoleTrack(e.target.value)}
                        className="p2p-select"
                      >
                        <option value="fullstack">Full Stack Engineering</option>
                        <option value="backend">Backend & Node.js</option>
                        <option value="frontend">Frontend & React</option>
                        <option value="python">Python & Architecture</option>
                        <option value="systemdesign">System Design</option>
                      </select>
                    </div>

                    <div className="q-bank-scroll">
                      {loadingQuestions ? (
                        <div className="p2p-loading-q">Loading questions...</div>
                      ) : (
                        questionBank.map((q) => (
                          <div key={q.id} className="q-bank-item">
                            <p className="q-item-text">{q.question}</p>
                            <button
                              type="button"
                              onClick={() => handlePushQuestion(q)}
                              className="button primary sm"
                            >
                              Push to Candidate ➔
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* SCORECARD PANEL */}
                  <div className="interviewer-scorecard-box">
                    <h4>Peer Grading Scorecard</h4>
                    <p className="muted" style={{ fontSize: '13px' }}>Rate candidate's responses in real-time:</p>

                    <div className="score-sliders">
                      <div className="slider-group">
                        <label>Technical Competency: <strong>{scorecard.scores.technical}/100</strong></label>
                        <input
                          type="range"
                          min="10"
                          max="100"
                          value={scorecard.scores.technical}
                          onChange={(e) => handleUpdateScorecard('technical', e.target.value)}
                        />
                      </div>

                      <div className="slider-group">
                        <label>Problem Solving & Logic: <strong>{scorecard.scores.problemSolving}/100</strong></label>
                        <input
                          type="range"
                          min="10"
                          max="100"
                          value={scorecard.scores.problemSolving}
                          onChange={(e) => handleUpdateScorecard('problemSolving', e.target.value)}
                        />
                      </div>

                      <div className="slider-group">
                        <label>Communication & Structure: <strong>{scorecard.scores.communication}/100</strong></label>
                        <input
                          type="range"
                          min="10"
                          max="100"
                          value={scorecard.scores.communication}
                          onChange={(e) => handleUpdateScorecard('communication', e.target.value)}
                        />
                      </div>
                    </div>

                    <div className="scorecard-text-group">
                      <label>What Worked Well:</label>
                      <textarea
                        rows={2}
                        value={scorecard.strengths}
                        onChange={(e) => handleUpdateScorecard('strengths', e.target.value)}
                        placeholder="e.g. Good grasp of HTTP lifecycle, clean code structure..."
                      />
                    </div>

                    <div className="scorecard-text-group">
                      <label>Actionable Feedback:</label>
                      <textarea
                        rows={2}
                        value={scorecard.improvements}
                        onChange={(e) => handleUpdateScorecard('improvements', e.target.value)}
                        placeholder="e.g. Mention edge cases, watch for filler words..."
                      />
                    </div>

                    <div className="overall-score-summary">
                      <span>Overall Grade:</span>
                      <strong>{scorecard.overallScore} / 100</strong>
                    </div>

                    <button
                      type="button"
                      onClick={handleSubmitScorecard}
                      className="button primary full-width"
                      style={{ marginTop: '14px' }}
                    >
                      ✅ Finalize & Submit Peer Report
                    </button>
                  </div>
                </div>
              ) : (
                /* CANDIDATE VIEW */
                <div className="candidate-console-panel">
                  <h3>Candidate Evaluation Dashboard</h3>
                  <p className="muted">
                    Your peer interviewer is currently evaluating your answers. Focus on answering thoroughly, explaining your thought process out loud, and using the shared scratchpad for code.
                  </p>
                  {scorecard.submitted && (
                    <div className="scorecard-received-alert">
                      🎉 <strong>Peer Interview Scorecard Received!</strong>
                      <button
                        type="button"
                        onClick={() => setShowScoreModal(true)}
                        className="button primary sm"
                        style={{ marginTop: '8px' }}
                      >
                        View Scorecard ({scorecard.overallScore}/100)
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB CONTENT 2: SHARED SCRATCHPAD */}
          {activeSideTab === 'scratchpad' && (
            <div className="p2p-tab-pane scratchpad-pane">
              <div className="scratchpad-header">
                <span className="muted">Real-time collaborative code & notes. Changes sync instantly to peer.</span>
              </div>
              <textarea
                className="p2p-scratchpad-area"
                value={sharedNotes}
                onChange={handleNotesChange}
                placeholder="// Write code, pseudo-code, or architecture notes here..."
              />
            </div>
          )}

          {/* TAB CONTENT 3: CHAT */}
          {activeSideTab === 'chat' && (
            <div className="p2p-tab-pane chat-pane">
              <div className="p2p-chat-history">
                {chatMessages.length === 0 ? (
                  <p className="empty-chat-hint">No messages yet. Send links, code snippets, or notes here.</p>
                ) : (
                  chatMessages.map(msg => (
                    <div
                      key={msg.id}
                      className={`p2p-chat-msg ${msg.senderId === selfSocketId ? 'self' : 'peer'}`}
                    >
                      <div className="msg-header">
                        <strong>{msg.senderName}</strong>
                        <span className="msg-time">{msg.timestamp}</span>
                      </div>
                      <p className="msg-text">{msg.text}</p>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleSendChat} className="p2p-chat-input-form">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Type a message or paste a snippet..."
                />
                <button type="submit" className="button primary sm">
                  Send
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* SCORECARD MODAL */}
      {showScoreModal && (
        <div className="p2p-modal-overlay">
          <div className="p2p-score-modal panel">
            <h2>Peer Mock Interview Result</h2>
            <div className="modal-score-badge">
              <strong>{scorecard.overallScore}</strong> / 100
            </div>
            <div className="modal-verdict">Verdict: <span>{scorecard.verdict}</span></div>

            <div className="modal-breakdown-list">
              <div className="modal-breakdown-row">
                <span>Technical Depth</span>
                <strong>{scorecard.scores.technical} / 100</strong>
              </div>
              <div className="modal-breakdown-row">
                <span>Problem Solving</span>
                <strong>{scorecard.scores.problemSolving} / 100</strong>
              </div>
              <div className="modal-breakdown-row">
                <span>Communication</span>
                <strong>{scorecard.scores.communication} / 100</strong>
              </div>
            </div>

            {scorecard.strengths && (
              <div className="modal-text-block">
                <h4>✓ Peer Strengths:</h4>
                <p>{scorecard.strengths}</p>
              </div>
            )}

            {scorecard.improvements && (
              <div className="modal-text-block">
                <h4>⚠️ Actionable Feedback:</h4>
                <p>{scorecard.improvements}</p>
              </div>
            )}

            <div className="modal-actions" style={{ marginTop: '20px', display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setShowScoreModal(false)}
                className="button secondary sm"
              >
                Close
              </button>
              <button
                type="button"
                onClick={leaveRoom}
                className="button primary sm"
              >
                Exit to Dashboard
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INVITE CANDIDATE MODAL */}
      {showInviteModal && (
        <div className="p2p-modal-overlay" onClick={() => setShowInviteModal(false)}>
          <div className="p2p-score-modal panel" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '560px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ margin: 0, fontSize: '18px' }}>👥 Invite Candidate / Friend</h3>
              <button
                type="button"
                onClick={() => setShowInviteModal(false)}
                className="p2p-timer-btn"
                style={{ width: '28px', height: '28px' }}
              >
                ✕
              </button>
            </div>

            <p className="muted" style={{ fontSize: '13px', marginBottom: '18px' }}>
              Share your room code or direct link with your friend so they can join this live face-to-face interview session.
            </p>

            {/* ROOM CODE DISPLAY */}
            <div style={{ background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: '8px', padding: '14px', textAlign: 'center', marginBottom: '18px' }}>
              <span style={{ fontSize: '11px', textTransform: 'uppercase', color: '#10b981', fontWeight: 700, letterSpacing: '0.05em' }}>
                Your Room Code
              </span>
              <div style={{ fontSize: '26px', fontWeight: 800, letterSpacing: '0.08em', marginTop: '4px', color: '#10b981' }}>
                {roomCode}
              </div>
            </div>

            {/* DUAL INVITE LINKS */}
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#10b981', marginBottom: '4px' }}>
                👉 1. Link For Friend's Computer / Other Device (Wi-Fi)
              </label>
              <div style={{ display: 'flex', gap: '8px', marginBottom: '12px' }}>
                <input
                  type="text"
                  readOnly
                  value={getNetworkInviteUrl()}
                  style={{ flex: 1, padding: '8px 12px', fontSize: '13px', borderRadius: '6px', fontWeight: 600 }}
                />
                <button
                  type="button"
                  onClick={() => copyRoomLink('network')}
                  className="button primary sm"
                >
                  {copyCodeSuccess ? '✓ Copied!' : '📋 Copy for Friend'}
                </button>
              </div>

              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--muted)', marginBottom: '4px' }}>
                💻 2. Link For This PC (Incognito / 2nd Window Test)
              </label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  readOnly
                  value={`${window.location.origin}/peer-interview?room=${roomCode}`}
                  style={{ flex: 1, padding: '8px 12px', fontSize: '13px', borderRadius: '6px' }}
                />
                <button
                  type="button"
                  onClick={() => copyRoomLink('local')}
                  className="button secondary sm"
                >
                  📋 Copy Local
                </button>
              </div>
            </div>

            {/* THREE SHARING SCENARIOS GUIDE */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '12px' }}>
              <div style={{ padding: '10px 12px', background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)', borderRadius: '6px' }}>
                <strong style={{ color: '#10b981' }}>📶 Friend on Same Wi-Fi / Hotspot:</strong>
                <p style={{ margin: '3px 0 0 0', color: 'var(--ink)' }}>
                  Send them Link #1 above (<strong>{getNetworkInviteUrl()}</strong>). It opens directly on their laptop or mobile phone!
                </p>
              </div>

              <div style={{ padding: '10px 12px', background: 'rgba(255, 255, 255, 0.04)', borderRadius: '6px' }}>
                <strong>🌐 Friend on Another Network / City (Over Internet):</strong>
                <p className="muted" style={{ margin: '3px 0 0 0' }}>
                  Run <code>npm run tunnel</code> in your terminal to get a public <strong>https://</strong> link that works on any phone, Mac, or Windows PC anywhere in the world!
                </p>
              </div>

              <div style={{ padding: '10px 12px', background: 'rgba(255, 255, 255, 0.04)', borderRadius: '6px' }}>
                <strong>💻 Testing on Your Own PC:</strong>
                <p className="muted" style={{ margin: '3px 0 0 0' }}>
                  Open an <strong>Incognito Window</strong>, paste Link #2, choose <em>Candidate</em>, and click Enter!
                </p>
              </div>
            </div>

            <div style={{ marginTop: '20px', textAlign: 'right' }}>
              <button
                type="button"
                onClick={() => setShowInviteModal(false)}
                className="button secondary sm"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
