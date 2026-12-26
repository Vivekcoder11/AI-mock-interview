import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import { useAuth } from '../context/AuthContext';
import ThemeToggle from '../components/ThemeToggle';
import {
  CameraIcon,
  CameraOffIcon,
  MicIcon,
  MicOffIcon,
  PhoneOffIcon,
  ScreenShareIcon
} from '../components/Icons';

const DEFAULT_ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' }
];

export default function PeerInterviewPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  // Lobby vs In-Room state
  const [inRoom, setInRoom] = useState(false);
  const [roomCode, setRoomCode] = useState((searchParams.get('room') || '').toUpperCase());
  const [role, setRole] = useState(searchParams.get('room') ? 'candidate' : 'interviewer');
  const [isHost, setIsHost] = useState(false);
  const [copyCodeSuccess, setCopyCodeSuccess] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [networkIp, setNetworkIp] = useState('');

  // Server config & status
  const [peerConfig, setPeerConfig] = useState({
    loading: true,
    supported: true,
    turnConfigured: false,
    mode: 'embedded'
  });
  const [lobbyError, setLobbyError] = useState('');
  const [joining, setJoining] = useState(false);
  const [mediaError, setMediaError] = useState('');
  const [connectionStatus, setConnectionStatus] = useState('idle'); // idle | connecting | waking | connected | reconnecting | disconnected | ended
  const [rtcState, setRtcState] = useState('new'); // new | connecting | connected | disconnected | failed
  const [roomNotice, setRoomNotice] = useState('');

  // Peers & Socket state
  const [peers, setPeers] = useState([]);
  const [selfSocketId, setSelfSocketId] = useState('');

  // Media state
  const [cameraActive, setCameraActive] = useState(false);
  const [micActive, setMicActive] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);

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
  const screenStreamRef = useRef(null);
  const pcRef = useRef(null);
  const remotePeerIdRef = useRef(null);
  const iceServersRef = useRef(DEFAULT_ICE_SERVERS);
  const pendingCandidatesRef = useRef([]);
  const makingOfferRef = useRef(false);
  const ignoreOfferRef = useRef(false);
  const isPoliteRef = useRef(true);
  const activeRoomRef = useRef('');
  const wakeTimerRef = useRef(null);

  const isLocalHost =
    window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

  useEffect(() => {
    fetch('/api/peer/config', { credentials: 'include' })
      .then((res) => res.json())
      .then((data) => {
        setPeerConfig({
          loading: false,
          supported: Boolean(data?.supported),
          turnConfigured: Boolean(data?.turnConfigured),
          mode: data?.mode || 'embedded'
        });
        if (Array.isArray(data?.iceServers) && data.iceServers.length > 0) {
          iceServersRef.current = data.iceServers;
        }
      })
      .catch(() => {
        setPeerConfig({
          loading: false,
          supported: false,
          turnConfigured: false,
          mode: 'unconfigured'
        });
      });

    if (isLocalHost) {
      fetch('/api/network-ip')
        .then((res) => res.json())
        .then((data) => {
          if (data && data.ip) setNetworkIp(data.ip);
        })
        .catch(() => {});
    }
  }, [isLocalHost]);

  const stopScreenShareTracks = useCallback(() => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    setIsScreenSharing(false);
  }, []);

  const closePeerConnection = useCallback(() => {
    if (pcRef.current) {
      try {
        pcRef.current.onicecandidate = null;
        pcRef.current.ontrack = null;
        pcRef.current.oniceconnectionstatechange = null;
        pcRef.current.onconnectionstatechange = null;
        pcRef.current.onnegotiationneeded = null;
        pcRef.current.close();
      } catch {}
      pcRef.current = null;
    }
    remotePeerIdRef.current = null;
    pendingCandidatesRef.current = [];
    makingOfferRef.current = false;
    ignoreOfferRef.current = false;
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = null;
    }
    setRtcState('new');
  }, []);

  const cleanupSession = useCallback(() => {
    if (wakeTimerRef.current) {
      clearTimeout(wakeTimerRef.current);
      wakeTimerRef.current = null;
    }
    stopScreenShareTracks();
    closePeerConnection();
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setCameraActive(false);
    setMicActive(false);
    setTimerRunning(false);
  }, [closePeerConnection, stopScreenShareTracks]);

  const leaveRoom = useCallback(() => {
    cleanupSession();
    setInRoom(false);
    setPeers([]);
    setSelfSocketId('');
    setActiveQuestion(null);
    setChatMessages([]);
    setSharedNotes('');
    setConnectionStatus('idle');
    setRoomNotice('');
    setMediaError('');
    setShowScoreModal(false);
    setShowInviteModal(false);
  }, [cleanupSession]);

  const fetchQuestions = useCallback(async (track) => {
    try {
      setLoadingQuestions(true);
      const res = await fetch(`/api/peer/questions?role=${encodeURIComponent(track)}&level=intermediate`);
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

  useEffect(() => {
    fetchQuestions(selectedRoleTrack);
  }, [selectedRoleTrack, fetchQuestions]);

  // Attach local stream whenever video element mounts / updates
  useEffect(() => {
    if (inRoom && localVideoRef.current && localStreamRef.current) {
      if (localVideoRef.current.srcObject !== localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      localVideoRef.current.play().catch(() => {});
    }
  }, [inRoom, cameraActive, isScreenSharing]);

  // Timer interval
  useEffect(() => {
    let interval = null;
    if (timerRunning) {
      interval = setInterval(() => {
        setTimerSeconds((s) => s + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [timerRunning]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      cleanupSession();
    };
  }, [cleanupSession]);

  const flushPendingCandidates = useCallback(async (pc) => {
    if (!pc.remoteDescription || pendingCandidatesRef.current.length === 0) return;
    const queued = [...pendingCandidatesRef.current];
    pendingCandidatesRef.current = [];
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        if (!ignoreOfferRef.current) {
          console.warn('Error flushing ICE candidate:', err);
        }
      }
    }
  }, []);

  const createPeerConnection = useCallback((targetPeerId, shouldOffer) => {
    if (pcRef.current && remotePeerIdRef.current === targetPeerId) {
      return pcRef.current;
    }

    closePeerConnection();
    remotePeerIdRef.current = targetPeerId;
    isPoliteRef.current = !shouldOffer;

    const pc = new RTCPeerConnection({ iceServers: iceServersRef.current });
    pcRef.current = pc;

    // Attach local audio/video tracks (or active screen share video track)
    if (localStreamRef.current) {
      const screenVideoTrack = screenStreamRef.current?.getVideoTracks?.()[0];
      localStreamRef.current.getTracks().forEach((track) => {
        if (track.kind === 'video' && screenVideoTrack) {
          pc.addTrack(screenVideoTrack, localStreamRef.current);
        } else {
          pc.addTrack(track, localStreamRef.current);
        }
      });
    }

    pc.ontrack = (event) => {
      if (remoteVideoRef.current && event.streams && event.streams[0]) {
        remoteVideoRef.current.srcObject = event.streams[0];
        remoteVideoRef.current.play().catch(() => {});
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate && socketRef.current && remotePeerIdRef.current) {
        socketRef.current.emit('peer-signal', {
          to: remotePeerIdRef.current,
          signal: { candidate: event.candidate.toJSON ? event.candidate.toJSON() : event.candidate }
        });
      }
    };

    pc.oniceconnectionstatechange = () => {
      const state = pc.iceConnectionState;
      setRtcState(state);
      if (state === 'failed') {
        setRoomNotice('Direct media connection dropped. Attempting ICE recovery...');
        try {
          if (typeof pc.restartIce === 'function') pc.restartIce();
        } catch {}
      } else if (state === 'connected' || state === 'completed') {
        setRoomNotice('');
      }
    };

    pc.onconnectionstatechange = () => {
      const state = pc.connectionState;
      if (state === 'connected' || state === 'connecting' || state === 'disconnected' || state === 'failed') {
        setRtcState(state);
      }
    };

    const sendOffer = async () => {
      if (!socketRef.current || !remotePeerIdRef.current || pc.signalingState !== 'stable') return;
      try {
        makingOfferRef.current = true;
        const offer = await pc.createOffer();
        if (pc.signalingState !== 'stable') return;
        await pc.setLocalDescription(offer);
        socketRef.current.emit('peer-signal', {
          to: remotePeerIdRef.current,
          signal: { type: pc.localDescription.type, sdp: pc.localDescription.sdp }
        });
      } catch (err) {
        console.warn('Negotiation offer error:', err);
      } finally {
        makingOfferRef.current = false;
      }
    };

    pc.onnegotiationneeded = () => {
      if (shouldOffer || pc.connectionState === 'connected') {
        sendOffer();
      }
    };

    if (shouldOffer && !localStreamRef.current) {
      // Ensure signaling handshake still connects even if a user joins without cam/mic.
      pc.addTransceiver('video', { direction: 'recvonly' });
      pc.addTransceiver('audio', { direction: 'recvonly' });
    }

    return pc;
  }, [closePeerConnection]);

  const initLocalMedia = useCallback(async () => {
    setMediaError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: true
      });
      localStreamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        localVideoRef.current.play().catch(() => {});
      }
      setCameraActive(stream.getVideoTracks().length > 0);
      setMicActive(stream.getAudioTracks().length > 0);
    } catch (err) {
      // Retry audio-only if camera is unavailable or busy
      try {
        const audioOnly = await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
        localStreamRef.current = audioOnly;
        setCameraActive(false);
        setMicActive(audioOnly.getAudioTracks().length > 0);
        setMediaError('Camera unavailable — joined with microphone only.');
      } catch {
        localStreamRef.current = null;
        setCameraActive(false);
        setMicActive(false);
        setMediaError(
          err?.name === 'NotAllowedError'
            ? 'Camera/microphone permission denied. You can still use chat, questions, and scratchpad.'
            : 'No camera or microphone detected. You can still collaborate via chat and scratchpad.'
        );
      }
    }
  }, []);

  const connectSignaling = useCallback(({ signalingUrl, token, roomId, selectedRole }) => {
    setConnectionStatus('connecting');
    setRoomNotice('');

    if (wakeTimerRef.current) clearTimeout(wakeTimerRef.current);
    wakeTimerRef.current = setTimeout(() => {
      setConnectionStatus((prev) => (prev === 'connecting' ? 'waking' : prev));
    }, 3500);

    const socketOptions = {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 12,
      reconnectionDelay: 1500,
      reconnectionDelayMax: 5000,
      timeout: 25000
    };

    const socket = signalingUrl ? io(signalingUrl, socketOptions) : io(socketOptions);
    socketRef.current = socket;

    socket.on('connect', () => {
      if (wakeTimerRef.current) {
        clearTimeout(wakeTimerRef.current);
        wakeTimerRef.current = null;
      }
      setSelfSocketId(socket.id);
      setConnectionStatus('connected');
      setRoomNotice('');
    });

    socket.on('connect_error', (err) => {
      const code = err?.data?.code;
      if (code === 'UNAUTHORIZED' || code === 'ROOM_ENDED') {
        if (wakeTimerRef.current) clearTimeout(wakeTimerRef.current);
        setConnectionStatus('ended');
        setRoomNotice(err.message || 'Could not authenticate with signaling server.');
        socket.disconnect();
        return;
      }
      setConnectionStatus('waking');
      setRoomNotice('Connecting to signaling server (free-tier instances can take ~30–60s to wake up)...');
    });

    socket.on('reconnect_attempt', () => {
      setConnectionStatus('reconnecting');
    });

    socket.on('room-error', (payload) => {
      setRoomNotice(payload?.message || 'Room error occurred.');
      if (payload?.code === 'ROOM_FULL' || payload?.code === 'ROOM_ENDED') {
        setConnectionStatus('ended');
      }
    });

    socket.on('room-ended', (payload) => {
      cleanupSession();
      setConnectionStatus('ended');
      setRoomNotice(`This interview was ended by ${payload?.endedBy || 'the host'}.`);
    });

    socket.on('room-state-init', (state) => {
      setSelfSocketId(state.selfId || socket.id);
      setPeers(state.peers || []);
      setIsHost(Boolean(state.isHost));
      if (typeof state.sharedNotes === 'string') setSharedNotes(state.sharedNotes);
      if (state.activeQuestion) setActiveQuestion(state.activeQuestion);
      if (state.scorecard) {
        setScorecard(state.scorecard);
        if (state.scorecard.submitted) setShowScoreModal(true);
      }
      if (Array.isArray(state.chatHistory)) setChatMessages(state.chatHistory);

      const other = (state.peers || []).find((p) => p.id !== (state.selfId || socket.id));
      if (other) {
        // Newly joined peer initiates WebRTC offer to existing peer
        createPeerConnection(other.id, true);
      }
    });

    socket.on('peer-joined', ({ peerId, peers: updatedPeers }) => {
      setPeers(updatedPeers || []);
      if (peerId && peerId !== socket.id) {
        // Existing peer waits politely for the newcomer's offer
        createPeerConnection(peerId, false);
      }
    });

    socket.on('peer-role-updated', ({ peers: updatedPeers }) => {
      setPeers(updatedPeers || []);
    });

    socket.on('peer-signal', async ({ from, signal }) => {
      try {
        if (!pcRef.current || remotePeerIdRef.current !== from) {
          createPeerConnection(from, false);
        }
        const pc = pcRef.current;
        if (!pc) return;

        if (signal.type === 'offer' || signal.type === 'answer') {
          const offerCollision =
            signal.type === 'offer' && (makingOfferRef.current || pc.signalingState !== 'stable');

          ignoreOfferRef.current = !isPoliteRef.current && offerCollision;
          if (ignoreOfferRef.current) return;

          await pc.setRemoteDescription(new RTCSessionDescription(signal));
          await flushPendingCandidates(pc);

          if (signal.type === 'offer') {
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            socket.emit('peer-signal', {
              to: from,
              signal: { type: pc.localDescription.type, sdp: pc.localDescription.sdp }
            });
          }
        } else if (signal.candidate) {
          if (pc.remoteDescription) {
            try {
              await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
            } catch (e) {
              if (!ignoreOfferRef.current) console.warn('ICE add error:', e);
            }
          } else {
            pendingCandidatesRef.current.push(signal.candidate);
          }
        }
      } catch (err) {
        console.warn('WebRTC signaling error:', err);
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
      setChatMessages((prev) => {
        if (prev.some((m) => m.id === message.id)) return prev;
        return [...prev, message];
      });
    });

    socket.on('peer-left', ({ peerId, peers: updatedPeers }) => {
      setPeers(updatedPeers || []);
      if (!peerId || peerId === remotePeerIdRef.current) {
        closePeerConnection();
      }
      setRoomNotice('Your peer disconnected. Waiting for them to rejoin...');
    });

    socket.on('disconnect', (reason) => {
      if (reason !== 'io client disconnect') {
        setConnectionStatus((prev) => (prev === 'ended' ? 'ended' : 'disconnected'));
      }
    });

    // If room token specifies a role, keep it aligned.
    if (selectedRole) {
      activeRoomRef.current = roomId;
    }
  }, [cleanupSession, closePeerConnection, createPeerConnection, flushPendingCandidates]);

  const enterAuthenticatedRoom = async (endpoint, targetRoomCode = '') => {
    setLobbyError('');
    setJoining(true);
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ role })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Failed to enter room (HTTP ${res.status})`);
      }

      const activeCode = data.roomId || targetRoomCode;
      setRoomCode(activeCode);
      setIsHost(Boolean(data.isHost));
      setRole(data.role || role);
      setSearchParams({ room: activeCode });
      setInRoom(true);
      activeRoomRef.current = activeCode;

      await initLocalMedia();
      connectSignaling({
        signalingUrl: data.signalingUrl || '',
        token: data.token,
        roomId: activeCode,
        selectedRole: data.role || role
      });
      if (Array.isArray(data.iceServers) && data.iceServers.length > 0) {
        iceServersRef.current = data.iceServers;
      }
    } catch (err) {
      setLobbyError(err.message || 'Could not enter peer interview room.');
      setInRoom(false);
    } finally {
      setJoining(false);
    }
  };

  const handleCreateRoom = async () => {
    await enterAuthenticatedRoom('/api/peer/rooms');
  };

  const handleJoinLobby = async (e) => {
    e.preventDefault();
    const cleaned = roomCode.trim().toUpperCase();
    if (!cleaned) {
      setLobbyError('Please enter an invite room code or click "Create New Room".');
      return;
    }
    await enterAuthenticatedRoom(`/api/peer/rooms/${encodeURIComponent(cleaned)}/join`, cleaned);
  };

  const handleEndInterview = async () => {
    if (!window.confirm('End this interview for both participants? Nobody will be able to rejoin this room.')) {
      return;
    }
    const targetRoom = activeRoomRef.current || roomCode;
    try {
      if (socketRef.current) {
        socketRef.current.emit('end-interview');
      }
      if (targetRoom) {
        await fetch(`/api/peer/rooms/${encodeURIComponent(targetRoom)}/end`, {
          method: 'POST',
          credentials: 'include'
        });
      }
    } catch (err) {
      console.warn('End interview error:', err);
    } finally {
      leaveRoom();
    }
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

  const toggleScreenShare = async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setMediaError('Screen sharing is not supported in this browser.');
      return;
    }

    if (isScreenSharing) {
      const camTrack = localStreamRef.current?.getVideoTracks?.()[0];
      const sender = pcRef.current?.getSenders?.().find((s) => s.track && s.track.kind === 'video');
      if (sender && camTrack) {
        await sender.replaceTrack(camTrack).catch(() => {});
      }
      stopScreenShareTracks();
      if (localVideoRef.current && localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const screenTrack = displayStream.getVideoTracks()[0];
      screenStreamRef.current = displayStream;

      const sender = pcRef.current?.getSenders?.().find((s) => s.track && s.track.kind === 'video');
      if (sender) {
        await sender.replaceTrack(screenTrack);
      } else if (pcRef.current) {
        pcRef.current.addTrack(screenTrack, displayStream);
      }

      if (localVideoRef.current) {
        localVideoRef.current.srcObject = displayStream;
      }
      setIsScreenSharing(true);

      screenTrack.onended = () => {
        const camTrack = localStreamRef.current?.getVideoTracks?.()[0];
        const currentSender = pcRef.current?.getSenders?.().find((s) => s.track && s.track.kind === 'video');
        if (currentSender && camTrack) {
          currentSender.replaceTrack(camTrack).catch(() => {});
        }
        stopScreenShareTracks();
        if (localVideoRef.current && localStreamRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
        }
      };
    } catch (err) {
      if (err?.name !== 'NotAllowedError') {
        setMediaError('Could not start screen sharing.');
      }
    }
  };

  const handleRoleSwitch = (nextRole) => {
    setRole(nextRole);
    if (socketRef.current) {
      socketRef.current.emit('sync-role', { role: nextRole });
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
    setScorecard((prev) => {
      const next = { ...prev, scores: { ...prev.scores } };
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

  const getPublicInviteUrl = () => `${window.location.origin}/peer-interview?room=${roomCode}`;

  const getNetworkInviteUrl = () => {
    if (isLocalHost && networkIp && networkIp !== '127.0.0.1') {
      return `${window.location.protocol}//${networkIp}:${window.location.port || '5173'}/peer-interview?room=${roomCode}`;
    }
    return getPublicInviteUrl();
  };

  const copyRoomLink = (target = 'public') => {
    const url = target === 'network' ? getNetworkInviteUrl() : getPublicInviteUrl();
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
            Practice live technical & behavioral interviews with peers, friends, or study partners. Direct WebRTC video/audio, screen sharing, synchronized question bank, collaborative coding scratchpad, and live grading scorecard.
          </p>
        </div>

        {!peerConfig.loading && !peerConfig.supported && (
          <div className="alert-banner error" style={{ marginBottom: '20px' }}>
            <span>
              ⚠️ Real-time signaling is not configured on this deployment yet. Set <code>SIGNALING_URL</code> and <code>PEER_TOKEN_SECRET</code> in Vercel and deploy the free Render signaling server.
            </span>
          </div>
        )}

        {lobbyError && (
          <div className="alert-banner error" style={{ marginBottom: '20px' }}>
            <span>⚠️ {lobbyError}</span>
          </div>
        )}

        <div className="p2p-lobby-grid">
          {/* CREATE OR JOIN CARD */}
          <div className="panel lobby-card">
            <h2>Create or Join Room</h2>
            <p className="muted" style={{ marginBottom: '20px' }}>
              Create a secure invite-only room (max 2 participants, 2-hour expiry) or enter an invite code shared with you.
            </p>

            <div className="form-group" style={{ marginBottom: '18px' }}>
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

            <button
              type="button"
              onClick={handleCreateRoom}
              disabled={joining || (!peerConfig.loading && !peerConfig.supported)}
              className="button primary xl full-width"
              style={{ marginBottom: '20px' }}
            >
              {joining ? 'Creating Secure Room...' : '🚀 Create New Interview Room'}
            </button>

            <div style={{ textAlign: 'center', fontSize: '12px', color: 'var(--muted)', marginBottom: '16px' }}>
              — OR JOIN WITH AN INVITE CODE —
            </div>

            <form onSubmit={handleJoinLobby} className="lobby-form">
              <div className="form-group">
                <label>Room Code</label>
                <div className="room-input-group">
                  <input
                    type="text"
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    placeholder="e.g. MOCK-7A2B9C4D1E2F"
                    required
                    style={{ textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: '700' }}
                  />
                  <button
                    type="submit"
                    disabled={joining || (!peerConfig.loading && !peerConfig.supported)}
                    className="button secondary sm"
                  >
                    {joining ? 'Joining...' : 'Join Room'}
                  </button>
                </div>
              </div>
            </form>
          </div>

          {/* HOW IT WORKS HIGHLIGHTS */}
          <div className="panel lobby-guide-card">
            <h3>How Peer-to-Peer Mock Works</h3>
            <ul className="guide-features-list">
              <li>
                <strong>📹 Direct WebRTC Video, Audio & Screen Share:</strong> Low-latency encrypted browser-to-browser streaming with no video relay costs.
              </li>
              <li>
                <strong>🔐 Token-Secured Invite Rooms:</strong> Each room uses a 48-bit random code, authenticated join tokens, and a strict 2-participant limit.
              </li>
              <li>
                <strong>📋 Synchronized Question Push:</strong> Browse curated technical & behavioral questions and push them to your partner in real time.
              </li>
              <li>
                <strong>💻 Shared Scratchpad & Scorecard:</strong> Collaborate on code/notes, chat live, control the synced timer, and submit structured feedback.
              </li>
            </ul>
            {!peerConfig.loading && !peerConfig.turnConfigured && (
              <p className="muted" style={{ fontSize: '12px', marginTop: '14px' }}>
                Note: Uses free public STUN servers. Most home, mobile, and Wi-Fi networks connect directly; some strict corporate firewalls may require optional TURN credentials.
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ── IN-ROOM VIEW ───────────────────────────────────────────────────────────
  const otherPeer = peers.find((p) => p.id !== selfSocketId);

  const statusLabel = (() => {
    if (connectionStatus === 'ended') return 'Room Ended';
    if (connectionStatus === 'waking') return 'Waking signaling server...';
    if (connectionStatus === 'reconnecting') return 'Reconnecting...';
    if (connectionStatus === 'connecting') return 'Connecting...';
    if (otherPeer && rtcState === 'connected') return `Connected: ${otherPeer.username}`;
    if (otherPeer) return `Connecting media: ${otherPeer.username}`;
    return 'Waiting for peer...';
  })();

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
              onClick={() => copyRoomLink('public')}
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
              title="Invite instructions"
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
            <span>{statusLabel}</span>
          </div>

          <div className="p2p-role-switch">
            <button
              type="button"
              onClick={() => handleRoleSwitch('interviewer')}
              className={`role-switch-btn ${role === 'interviewer' ? 'active' : ''}`}
            >
              Interviewer
            </button>
            <button
              type="button"
              onClick={() => handleRoleSwitch('candidate')}
              className={`role-switch-btn ${role === 'candidate' ? 'active' : ''}`}
            >
              Candidate
            </button>
          </div>

          <ThemeToggle className="p2p-theme-toggle" />

          {isHost && (
            <button type="button" onClick={handleEndInterview} className="room-exit-btn" title="End interview for everyone">
              <span>End</span>
            </button>
          )}

          <button type="button" onClick={leaveRoom} className="room-exit-btn" title="Leave room (you can rejoin)">
            <PhoneOffIcon size={14} />
            <span>Leave</span>
          </button>
        </div>
      </header>

      {(roomNotice || mediaError) && (
        <div className="alert-banner error" style={{ margin: '10px 16px 0 16px', padding: '8px 14px', fontSize: '13px' }}>
          <span>{roomNotice || mediaError}</span>
        </div>
      )}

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
                <p>{connectionStatus === 'waking' ? 'Waking up signaling server...' : 'Waiting for peer to connect...'}</p>
                <span className="muted" style={{ fontSize: '12px' }}>Share code <strong>{roomCode}</strong> with your partner</span>
              </div>
            )}
            <div className="video-tag remote-tag">
              {otherPeer ? `${otherPeer.username} · ${otherPeer.role}` : 'Peer (Awaiting connection)'}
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
              style={{ display: cameraActive || isScreenSharing ? 'block' : 'none' }}
            />
            {!cameraActive && !isScreenSharing && (
              <div className="p2p-cam-off-overlay">
                <CameraOffIcon size={32} style={{ color: 'rgba(255, 255, 255, 0.4)', marginBottom: '6px' }} />
                <span>Camera Off</span>
              </div>
            )}
            <div className="video-tag local-tag">
              You ({user?.username}) · {role}{isScreenSharing ? ' · Sharing Screen' : ''}
            </div>

            {/* In-tile media controls */}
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
              <button
                type="button"
                onClick={toggleScreenShare}
                className={`p2p-media-btn ${isScreenSharing ? 'active' : ''}`}
                title={isScreenSharing ? 'Stop Sharing Screen' : 'Share Screen'}
              >
                <ScreenShareIcon size={16} />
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
                <span className="q-cat-tag">{activeQuestion.category}{activeQuestion.role ? ` · ${activeQuestion.role}` : ''}</span>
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
                  chatMessages.map((msg) => (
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
                Exit to Lobby
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INVITE MODAL */}
      {showInviteModal && (
        <div className="p2p-modal-overlay" onClick={() => setShowInviteModal(false)}>
          <div className="p2p-score-modal panel" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '540px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <h3 style={{ margin: 0, fontSize: '18px' }}>👥 Invite Peer to Room</h3>
              <button
                type="button"
                onClick={() => setShowInviteModal(false)}
                className="p2p-timer-btn"
                style={{ width: '28px', height: '28px' }}
              >
                ✕
              </button>
            </div>

            <p className="muted" style={{ fontSize: '13px', marginBottom: '16px' }}>
              Share this private link or room code. Only 2 participants are allowed per room (expires after 2 hours).
            </p>

            <div style={{ background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.3)', borderRadius: '8px', padding: '14px', textAlign: 'center', marginBottom: '18px' }}>
              <span style={{ fontSize: '11px', textTransform: 'uppercase', color: '#10b981', fontWeight: 700, letterSpacing: '0.05em' }}>
                Room Code
              </span>
              <div style={{ fontSize: '22px', fontWeight: 800, letterSpacing: '0.06em', marginTop: '4px', color: '#10b981' }}>
                {roomCode}
              </div>
            </div>

            <div style={{ marginBottom: '14px' }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#10b981', marginBottom: '4px' }}>
                Shareable Invite Link
              </label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  readOnly
                  value={getPublicInviteUrl()}
                  style={{ flex: 1, padding: '8px 12px', fontSize: '13px', borderRadius: '6px', fontWeight: 600 }}
                />
                <button
                  type="button"
                  onClick={() => copyRoomLink('public')}
                  className="button primary sm"
                >
                  {copyCodeSuccess ? '✓ Copied!' : '📋 Copy Link'}
                </button>
              </div>
            </div>

            {isLocalHost && networkIp && networkIp !== '127.0.0.1' && (
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--muted)', marginBottom: '4px' }}>
                  Local Wi-Fi Link (Dev Only)
                </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="text"
                    readOnly
                    value={getNetworkInviteUrl()}
                    style={{ flex: 1, padding: '8px 12px', fontSize: '13px', borderRadius: '6px' }}
                  />
                  <button
                    type="button"
                    onClick={() => copyRoomLink('network')}
                    className="button secondary sm"
                  >
                    📋 Copy LAN
                  </button>
                </div>
              </div>
            )}

            <div style={{ marginTop: '18px', textAlign: 'right' }}>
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
