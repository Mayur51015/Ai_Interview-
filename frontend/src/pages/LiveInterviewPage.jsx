import { useEffect, useRef, useState, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { getSocketBaseUrl } from '../utils/socketConfig';
import { supabase } from '../services/supabase';
import { liveAPI } from '../api/liveApi';
import { liveConnectAPI } from '../api';
import { INTERVIEW_CATEGORIES, DIFFICULTY_LEVELS } from '../utils/constants';
import {
  HiOutlineMicrophone,
  HiOutlineVideoCamera,
  HiOutlineSparkles,
  HiOutlineUsers,
  HiOutlineCheckCircle,
  HiOutlinePhoneMissedCall,
  HiOutlineChatAlt2,
  HiOutlineClock,
  HiOutlineExclamationCircle,
  HiOutlineX,
  HiOutlineArrowLeft,
  HiOutlineDocumentText,
  HiOutlineQuestionMarkCircle,
  HiOutlineSave,
  HiOutlineClipboardCheck,
  HiOutlinePaperAirplane,
} from 'react-icons/hi';
import Card, { CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import PageHeader from '../components/layout/PageHeader';
import notifyError, { notifySuccess, notifyInfo } from '../utils/liveNotifications';

const STATES = {
  SETUP: 'setup',
  PREPARING: 'preparing',
  ACTIVE: 'active',
  EVALUATING: 'evaluating',
  COMPLETE: 'complete',
};

const getSpeechRecognition = () => {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
};

const SOCKET_BASE_URL = getSocketBaseUrl();

const speakText = (text) => {
  if (!window?.speechSynthesis || !text) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.rate = 1;
  utterance.pitch = 1;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
};

export default function LiveInterviewPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  // Support both canonical ?room= and ?roomId= query parameters
  const queryRoomId = searchParams.get('roomId') || searchParams.get('room');
  const queryRole = searchParams.get('role');

  // Mode: 'live_connect' (Recruiter 1-on-1) | 'ai_mock' (AI Simulation)
  const [mode, setMode] = useState(queryRoomId ? 'live_connect' : 'live_connect');
  const [state, setState] = useState(STATES.SETUP);

  // Room Metadata & Authorization State
  const [roomMetadata, setRoomMetadata] = useState(null);
  const [loadingMetadata, setLoadingMetadata] = useState(false);
  const [metadataError, setMetadataError] = useState(null);
  const [metadataErrorKind, setMetadataErrorKind] = useState(null); // 'forbidden' | 'not_found' | 'transient'

  // AI Mock Setup State
  const [setup, setSetup] = useState({ category: '', role: '', difficulty: 'beginner', totalQuestions: 5 });
  const [session, setSession] = useState(() => (queryRoomId ? { roomId: queryRoomId } : null));
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [answer, setAnswer] = useState('');
  const [_evaluation, setEvaluation] = useState(null);
  const [_summary, setSummary] = useState(null);
  const [listening, setListening] = useState(false);

  // Live Connect On-Demand Matching State
  const [targetRole, setTargetRole] = useState('Full Stack Engineer');
  const [difficulty, setDifficulty] = useState('intermediate');
  const [skillsInput, setSkillsInput] = useState('React, Node.js, System Design');
  const [notes, setNotes] = useState('');
  const [isMatching, setIsMatching] = useState(false);
  const [activeRequest, setActiveRequest] = useState(null);
  const [matchStatusMsg, setMatchStatusMsg] = useState('');

  // WebRTC & Audio/Video State
  const [socketConnected, setSocketConnected] = useState(false);
  const [networkInterrupted, setNetworkInterrupted] = useState(false);
  const [roomSocket, setRoomSocket] = useState(null);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [remoteParticipant, setRemoteParticipant] = useState(null);
  const [userRoleInRoom, setUserRoleInRoom] = useState(queryRole || 'fresher');

  // Live Room UI Lifecycle States
  // 'CONNECTING' | 'WAITING_FOR_PARTICIPANT' | 'CONNECTED' | 'PARTICIPANT_DISCONNECTED' | 'RECONNECTED' | 'UNABLE_TO_RECONNECT' | 'COMPLETED'
  const [roomLifecycleState, setRoomLifecycleState] = useState('CONNECTING');

  // In-Room Video Controls State (AC-VID-3)
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [remoteMediaStatus, setRemoteMediaStatus] = useState({ audio: true, video: true, screen: false });
  const [secondsRemaining, setSecondsRemaining] = useState(45 * 60); // 45-minute countdown
  const [endModalOpen, setEndModalOpen] = useState(false);

  // In-Room Chat State
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  // Reconnection & Disconnection Grace State (AC-VID-5)
  const [peerDisconnected, setPeerDisconnected] = useState(false);
  const [graceSecondsLeft, setGraceSecondsLeft] = useState(60);

  // In-Room Interviewer Console State (Phase 6.3)
  const [interviewerConsoleOpen, setInterviewerConsoleOpen] = useState(true);
  const [consoleTab, setConsoleTab] = useState('questions'); // 'questions' | 'notes' | 'timer'
  const [activePushedQuestion, setActivePushedQuestion] = useState(null);
  const [suggestedQuestions, setSuggestedQuestions] = useState([]);
  const [privateNotes, setPrivateNotes] = useState('');
  const [notesSaveStatus, setNotesSaveStatus] = useState('saved'); // 'saved' | 'saving' | 'unsaved'
  const [lastNotesSavedAt, setLastNotesSavedAt] = useState(null);
  const [customQuestionText, setCustomQuestionText] = useState('');
  const notesAutosaveTimerRef = useRef(null);

  // Single-flight join/reconnect protection. Prevents duplicate sockets,
  // duplicate join-room emissions and duplicate notifications from repeated clicks.
  const [isJoining, setIsJoining] = useState(false);
  const joinInFlightRef = useRef(false);
  const hasJoinedRef = useRef(false);
  const intentionalDisconnectRef = useRef(false);

  const [statusMessage, setStatusMessage] = useState(() =>
    queryRoomId
      ? `Room ID: ${queryRoomId}. Connect camera and microphone to enter or rejoin.`
      : 'Configure your session or request a live recruiter.'
  );

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const socketRef = useRef(null);
  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const screenTrackRef = useRef(null);
  const recognitionRef = useRef(null);
  const chatBottomRef = useRef(null);

  const stopLocalMedia = () => {
    if (screenTrackRef.current) {
      try { screenTrackRef.current.stop(); } catch { /* ignore */ }
      screenTrackRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        try { track.stop(); } catch { /* ignore */ }
      });
      localStreamRef.current = null;
    }
    setLocalStream(null);
    setRemoteStream(null);
    setIsScreenSharing(false);
  };

  const teardownConnections = (emitLeave = false) => {
    intentionalDisconnectRef.current = true;
    if (socketRef.current) {
      try {
        if (emitLeave) socketRef.current.emit('leave-room');
        socketRef.current.removeAllListeners();
        socketRef.current.disconnect();
      } catch {
        // Ignore cleanup errors
      }
      socketRef.current = null;
      setRoomSocket(null);
      setSocketConnected(false);
    }
    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {
        // Ignore peer connection close failure
      }
      pcRef.current = null;
    }
  };

  // Apply a fresh, backend-authoritative session response. The backend decision
  // (status + sessionStatus + reentryStatus + windowValidity) always overrides cached UI state.
  const applySessionData = useCallback((data) => {
    if (!data) return;

    setRoomMetadata(data);
    setMetadataError(null);
    setMetadataErrorKind(null);
    setSession({ roomId: data.roomId });

    if (data.type === 'ai_practice') {
      setMode('ai_mock');
    } else {
      setMode('live_connect');
    }

    if (data.userRole) setUserRoleInRoom(data.userRole);
    if (data.otherParticipant) setRemoteParticipant(data.otherParticipant);

    if (data.durationMinutes) {
      setSecondsRemaining(data.durationMinutes * 60);
    }
    if (data.sessionNotes || data.recruiterNotes) {
      setPrivateNotes(data.sessionNotes || data.recruiterNotes);
      setLastNotesSavedAt('Loaded');
    }

    const effectiveStatus = data.sessionStatus || data.status;
    const reentryAuthorized = data.reentry?.authorized === true || (data.reentryStatus === 'AUTHORIZED' && data.canReenter === true);

    if (data.status === 'COMPLETED' || effectiveStatus === 'COMPLETED') {
      setState(STATES.COMPLETE);
      setStatusMessage('This interview session has concluded.');
    } else if (data.status === 'CANCELLED' || effectiveStatus === 'CANCELLED') {
      setStatusMessage(data.reentry?.reason || 'This interview session was cancelled.');
    } else if (!reentryAuthorized) {
      setStatusMessage(data.reentry?.reason || 'Re-entry is not authorized for this interview.');
    } else if (effectiveStatus === 'ACTIVE') {
      setStatusMessage(`Active session ready for re-entry with ${data.otherParticipant?.name || 'participant'}.`);
    } else {
      setStatusMessage(`Ready to join ${data.targetRole || 'interview'} with ${data.otherParticipant?.name || 'participant'}.`);
    }
    window.dispatchEvent(new CustomEvent('live-session-updated', { detail: data }));
  }, []);

  const refreshSessionMetadata = useCallback(async (roomId) => {
    const targetRoomId = roomId || session?.roomId || queryRoomId;
    if (!targetRoomId) return null;
    const res = await liveAPI.getSession(targetRoomId);
    const data = res.data?.data;
    if (data) applySessionData(data);
    return data;
  }, [applySessionData, queryRoomId, session?.roomId]);

  const handleRefreshStatus = useCallback(async () => {
    const roomId = session?.roomId || queryRoomId;
    if (!roomId) return;
    try {
      const fresh = await refreshSessionMetadata(roomId);
      if (fresh && fresh.reentry && !fresh.reentry.authorized) {
        setStatusMessage(fresh.reentry.reason || 'Re-entry is not authorized for this interview.');
      } else if (fresh) {
        setStatusMessage('Session status updated.');
      }
    } catch (error) {
      notifyError(
        error.response?.data?.message || 'Unable to refresh session status.',
        { key: 'refresh-status' }
      );
    }
  }, [refreshSessionMetadata, session?.roomId, queryRoomId]);

  // 1. Fetch Room Metadata & Verify Authorization on Mount / Query Param Change
  useEffect(() => {
    if (!queryRoomId) {
      let cancelled = false;
      Promise.resolve().then(() => {
        if (!cancelled) {
          setRoomMetadata(null);
          setMetadataError(null);
        }
      });
      return () => {
        cancelled = true;
      };
    }

    let isMounted = true;
    async function loadRoomDetails() {
      setLoadingMetadata(true);
      setMetadataError(null);
      try {
        const res = await liveAPI.getSession(queryRoomId);
        if (!isMounted) return;
        const data = res.data?.data;
        if (data) {
          applySessionData(data);

          // If current user is interviewer/recruiter, load suggested questions
          if (data.userRole === 'recruiter' || data.userRole === 'admin') {
            liveAPI.getSuggestedQuestions(queryRoomId).then((resQ) => {
              if (isMounted && resQ.data?.data?.questions) {
                setSuggestedQuestions(resQ.data.data.questions);
              }
            }).catch(() => {});
          }
        }
      } catch (err) {
        if (!isMounted) return;
        const status = err.response?.status;
        if (status === 403) {
          setMetadataErrorKind('forbidden');
          setMetadataError('Access Denied: You are not an assigned participant for this interview room.');
        } else if (status === 404) {
          setMetadataErrorKind('not_found');
          setMetadataError('Interview room not found or session has expired.');
        } else {
          setMetadataErrorKind('transient');
          setMetadataError(err.response?.data?.message || 'Unable to retrieve interview room information.');
        }
      } finally {
        if (isMounted) setLoadingMetadata(false);
      }
    }

    loadRoomDetails();

    return () => {
      isMounted = false;
    };
  }, [queryRoomId, applySessionData]);

  // Keep the setup banner/server decision fresh while the user is waiting.
  // Background refreshes update authoritative metadata without firing toast
  // notifications; focus also forces an immediate check.
  useEffect(() => {
    if (!queryRoomId || state !== STATES.SETUP || isJoining) return undefined;

    let cancelled = false;

    const refresh = () => {
      if (cancelled) return;
      refreshSessionMetadata(queryRoomId)
        .then((fresh) => {
          // A successful authoritative refresh must not leave a stale error
          // banner visible when the backend now authorizes the session.
          if (fresh?.reentry?.authorized || fresh?.canReenter === true) {
            setMetadataError(null);
          }
        })
        .catch(() => {
          // Background failures must not spam toasts; the next poll/focus retries.
        });
    };

    const interval = setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);

    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener('focus', refresh);
    };
  }, [queryRoomId, state, isJoining, refreshSessionMetadata]);

  // Keep localStreamRef in sync
  useEffect(() => {
    localStreamRef.current = localStream;
  }, [localStream]);

  // Attach local stream to video tag
  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream, isScreenSharing]);

  // Attach remote stream to video tag
  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  // Scroll chat to bottom when messages arrive
  useEffect(() => {
    if (chatOpen && chatBottomRef.current) {
      chatBottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, chatOpen]);

  // In-Room Session Countdown Timer
  useEffect(() => {
    if (state !== STATES.ACTIVE) return;
    const timer = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          notifyInfo('Interview session time has elapsed.', { icon: '⏰', key: 'session-timer-elapsed' });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [state]);

  // Peer Disconnection Grace Period Countdown (AC-VID-5)
  useEffect(() => {
    if (!peerDisconnected) return;
    const timer = setInterval(() => {
      setGraceSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          setRoomLifecycleState('UNABLE_TO_RECONNECT');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [peerDisconnected]);

  // Cleanup on genuinely unmounting the component
  useEffect(() => {
    return () => {
      intentionalDisconnectRef.current = true;
      if (notesAutosaveTimerRef.current) {
        clearTimeout(notesAutosaveTimerRef.current);
      }
      if (socketRef.current) {
        try {
          socketRef.current.emit('leave-room');
          socketRef.current.removeAllListeners();
          socketRef.current.disconnect();
        } catch {
          // Ignore cleanup errors on unmount
        }
        socketRef.current = null;
      }
      if (pcRef.current) {
        try {
          pcRef.current.close();
        } catch {
          // Ignore cleanup errors on unmount
        }
        pcRef.current = null;
      }
      if (screenTrackRef.current) {
        try { screenTrackRef.current.stop(); } catch { /* ignore */ }
        screenTrackRef.current = null;
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          try { track.stop(); } catch { /* ignore */ }
        });
        localStreamRef.current = null;
      }
      window.speechSynthesis?.cancel();
      if (recognitionRef.current) {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop?.();
      }
    };
  }, []);

  // Polling for active on-demand matching request
  const pollRequestStatus = useCallback(async (reqId) => {
    try {
      const res = await liveConnectAPI.getRequestStatus(reqId);
      const reqData = res.data?.data;
      setActiveRequest(reqData);

      if (reqData.status === 'matching') {
        setMatchStatusMsg('Matching Engine ranking online verified recruiters (Skill 40%, Recency 25%, Workload 15%)...');
      } else if (reqData.status === 'offered') {
        setMatchStatusMsg('Sequential offer dispatched to verified senior recruiter. Awaiting acceptance (60s window)...');
      } else if (reqData.status === 'accepted') {
        setMatchStatusMsg(`Matched with ${reqData.recruiter?.name || 'Recruiter'} from ${reqData.recruiter?.company || 'Top Tech'}!`);
        setIsMatching(false);
        setSession({ roomId: reqData.roomId });
        notifySuccess('Recruiter accepted! You can now join the Live Video Room.', { key: `match-accepted-${reqData.roomId}` });
      } else if (reqData.status === 'no_match') {
        setMatchStatusMsg('No verified recruiters are currently online. Please try again shortly or practice with AI.');
        setIsMatching(false);
      } else if (reqData.status === 'cancelled') {
        setIsMatching(false);
        setActiveRequest(null);
      }
    } catch {
      // Ignore background poll errors
    }
  }, []);

  useEffect(() => {
    if (!isMatching || !activeRequest?.requestId) return;
    const interval = setInterval(() => {
      pollRequestStatus(activeRequest.requestId);
    }, 3000);
    return () => clearInterval(interval);
  }, [isMatching, activeRequest, pollRequestStatus]);

  // --- Handlers: Live Connect Matching ---
  const handleRequestLiveRecruiter = async () => {
    if (!targetRole.trim()) {
      notifyError('Please specify a target role');
      return;
    }

    const parsedSkills = skillsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setIsMatching(true);
    setMatchStatusMsg('Submitting on-demand live connect request...');

    try {
      const res = await liveConnectAPI.createRequest({
        targetRole: targetRole.trim(),
        difficulty,
        skillsRequired: parsedSkills,
        notes: notes.trim(),
      });

      const data = res.data?.data;
      setActiveRequest({ requestId: data.requestId, status: data.status });
      setMatchStatusMsg('Request submitted. Scanning online verified recruiters...');
      notifySuccess('Live Connect request created! Scanning recruiter queue.', { key: 'live-connect-created' });
    } catch (err) {
      notifyError(err.response?.data?.message || 'Failed to submit live connect request', { key: 'live-connect-create-err' });
      setIsMatching(false);
    }
  };

  const handleCancelLiveRequest = async () => {
    if (!activeRequest?.requestId) return;
    try {
      await liveConnectAPI.cancelRequest(activeRequest.requestId);
      notifyInfo('Live connect request cancelled', { icon: 'ℹ️', key: 'live-connect-cancelled' });
      setIsMatching(false);
      setActiveRequest(null);
      setMatchStatusMsg('');
    } catch (err) {
      notifyError(err.response?.data?.message || 'Failed to cancel request');
    }
  };

  // --- Handlers: AI Mock Interview Session ---
  const handleCreateSession = async () => {
    if (!setup.category || !setup.role.trim()) {
      notifyError('Please select a category and provide a role.');
      return;
    }

    setState(STATES.PREPARING);
    setStatusMessage('Creating your live interview room...');

    try {
      const response = await liveAPI.createSession(setup);
      setSession(response.data.data.session);
      setState(STATES.SETUP);
      setStatusMessage('Room created. Connect your camera and microphone to begin.');
    } catch (error) {
      notifyError(error.response?.data?.message || 'Unable to create live session');
      setState(STATES.SETUP);
    }
  };

  // ==========================================
  // WEBRTC PEER CONNECTION & SIGNALING
  // ==========================================
  const initializePeerConnection = async (stream) => {
    if (!window.RTCPeerConnection) {
      setStatusMessage('WebRTC is not supported in this browser.');
      notifyError('WebRTC not supported in this browser');
      return null;
    }

    // Clean up existing peer connection if present
    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch {
        // Ignore stale peer connection close failure
      }
      pcRef.current = null;
    }

    // Fetch configured STUN/TURN servers
    let iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];
    try {
      const iceRes = await liveAPI.getIceServers();
      if (iceRes.data?.data?.iceServers) {
        iceServers = iceRes.data.data.iceServers;
      }
    } catch {
      // Fallback to Google STUN
    }

    const pc = new RTCPeerConnection({
      iceServers,
      iceCandidatePoolSize: 10,
    });
    pcRef.current = pc;
    pendingCandidatesRef.current = [];

    // Track ICE connection state for live UI feedback
    pc.oniceconnectionstatechange = () => {
      const iceState = pc.iceConnectionState;
      if (iceState === 'connected' || iceState === 'completed') {
        setRoomLifecycleState('CONNECTED');
        setStatusMessage('Two-way live audio/video connection established.');
        setPeerDisconnected(false);
      } else if (iceState === 'checking') {
        setRoomLifecycleState('CONNECTING');
        setStatusMessage('Negotiating live audio/video connection...');
      } else if (iceState === 'disconnected') {
        setRoomLifecycleState('PARTICIPANT_DISCONNECTED');
        setStatusMessage('Media connection lost. Attempting automatic reconnection...');
      } else if (iceState === 'failed') {
        setRoomLifecycleState('UNABLE_TO_RECONNECT');
        setStatusMessage('Connection failed. Attempting ICE restart...');
      }
    };

    // Attach remote stream when received
    pc.ontrack = (event) => {
      if (event.streams && event.streams[0]) {
        setRemoteStream(event.streams[0]);
        setRoomLifecycleState('CONNECTED');
        setStatusMessage('Two-way live audio/video connection established.');
      }
    };

    // Forward ICE candidates to peers
    pc.onicecandidate = (event) => {
      if (event.candidate && socketRef.current) {
        socketRef.current.emit('signal-candidate', { candidate: event.candidate });
      }
    };

    // Add local media tracks
    if (stream) {
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
    }

    return pc;
  };

  const connectSocket = async (targetRoomId) => {
    const activeRoomId = targetRoomId || session?.roomId;
    let token = localStorage.getItem('accessToken');
    if (!token) {
      try {
        const { data: { session: supaSession } } = await supabase.auth.getSession();
        token = supaSession?.access_token;
      } catch {
        // Fall through
      }
    }
    if (!token) {
      throw new Error('Authentication required to join live interview');
    }
    if (!activeRoomId) {
      throw new Error('Valid room ID is required to connect.');
    }

    // Tear down any previous socket so a retried/rejoined session cannot
    // register duplicate listeners or emit duplicate join-room events.
    if (socketRef.current) {
      intentionalDisconnectRef.current = true;
      try { socketRef.current.emit('leave-room'); } catch { /* ignore */ }
      socketRef.current.removeAllListeners();
      socketRef.current.disconnect();
      socketRef.current = null;
      setRoomSocket(null);
    }

    intentionalDisconnectRef.current = false;
    setRoomLifecycleState('CONNECTING');
    setStatusMessage('Connecting to live room signaling server...');

    return new Promise((resolve, reject) => {
      let handshakeSettled = false;

      const socket = io(SOCKET_BASE_URL, {
        auth: { token },
        transports: ['websocket'],
        reconnection: true,
        reconnectionAttempts: 4,
        reconnectionDelay: 1500,
      });

      const cleanupFailedHandshake = (errMessage, isAuthDenied = false) => {
        if (handshakeSettled) return;
        handshakeSettled = true;
        intentionalDisconnectRef.current = true;
        try {
          socket.removeAllListeners();
          socket.disconnect();
        } catch {
          // Ignore disconnect errors
        }
        if (socketRef.current === socket) {
          socketRef.current = null;
          setRoomSocket(null);
          setSocketConnected(false);
        }
        const err = new Error(errMessage);
        err.isRoomRejection = isAuthDenied;
        reject(err);
      };

      const handshakeTimer = setTimeout(() => {
        cleanupFailedHandshake('Connection to the live room timed out. Please retry.');
      }, 12000);

      socket.on('connect', () => {
        setSocketConnected(true);
        socket.emit('join-room', { roomId: activeRoomId });
      });

      socket.on('joined-room', (payload) => {
        const { role, existingPeers } = payload || {};
        clearTimeout(handshakeTimer);
        setUserRoleInRoom(role);
        setNetworkInterrupted(false);

        const isAutoReconnect = handshakeSettled && hasJoinedRef.current;
        hasJoinedRef.current = true;

        setRoomLifecycleState(isAutoReconnect ? 'RECONNECTED' : 'WAITING_FOR_PARTICIPANT');

        if (isAutoReconnect) {
          setStatusMessage('Successfully reconnected to the live interview.');
          notifySuccess('Successfully reconnected to the live interview.', { key: `reconnect-${activeRoomId}` });
        } else {
          setStatusMessage('Joined room successfully. Waiting for other participant...');
        }

        if (existingPeers && existingPeers.length > 0) {
          setRemoteParticipant(existingPeers[0].user);
        }

        if (!handshakeSettled) {
          handshakeSettled = true;
          resolve(payload);
        }
      });

      // Room rejection is a single join decision. Show it once, clean up socket/media,
      // and reconcile UI state with fresh backend truth.
      const handleRoomFailure = (payload) => {
        clearTimeout(handshakeTimer);
        const message = typeof payload === 'string'
          ? payload
          : payload?.message || payload?.error || 'Access Denied: You are not authorized for this interview room';

        setRoomLifecycleState('UNABLE_TO_RECONNECT');
        setNetworkInterrupted(false);

        if (!handshakeSettled) {
          cleanupFailedHandshake(message, true);
          return;
        }

        intentionalDisconnectRef.current = true;
        notifyError(message, { key: `join-${activeRoomId}` });
        setStatusMessage(`Room Error: ${message}`);

        try {
          socket.removeAllListeners();
          socket.disconnect();
        } catch {
          // Ignore disconnect errors
        }
        if (socketRef.current === socket) {
          socketRef.current = null;
          setRoomSocket(null);
          setSocketConnected(false);
        }
        stopLocalMedia();
        setState(STATES.SETUP);

        refreshSessionMetadata(activeRoomId)
          .then((fresh) => {
            if (fresh && !fresh.reentry?.authorized) {
              setStatusMessage(fresh.reentry?.reason || message);
            }
          })
          .catch(() => {
            setMetadataErrorKind('transient');
            setMetadataError(message);
          });
      };

      socket.on('room-error', (payload) => handleRoomFailure(payload));

      // Non-join socket errors (timer, notes, console actions) should not tear
      // down the room; deduplicated by centralized notification helper.
      socket.on('socket-error', (msg) => {
        const message = typeof msg === 'string' ? msg : msg?.message || 'Socket operation failed';
        notifyError(message, { key: `socket-${activeRoomId}:${message}` });
      });

      socket.on('connect_error', (err) => {
        const errMessage = err?.message || 'Unable to connect to the live room.';
        if (!handshakeSettled) {
          clearTimeout(handshakeTimer);
          cleanupFailedHandshake(errMessage);
          return;
        }
        setNetworkInterrupted(true);
        setRoomLifecycleState('RECONNECTING');
        notifyError(errMessage, { key: `connect-${activeRoomId}` });
      });

      // When an existing peer discovers a new participant joining -> initiate offer (AC-VID-2)
      socket.on('peer-joined', async ({ user, socketId }) => {
        setRemoteParticipant(user);
        setPeerDisconnected(false);
        setRoomLifecycleState('CONNECTING');
        setStatusMessage(`${user.name} (${user.role}) joined the interview room!`);
        notifySuccess(`${user.name} joined! Establishing peer connection...`, { key: `peer-join-${user.id}` });

        let pc = pcRef.current;
        if (!pc || pc.connectionState === 'closed' || pc.connectionState === 'failed') {
          pc = await initializePeerConnection(localStreamRef.current);
        }

        if (pc) {
          try {
            const offer = await pc.createOffer({ iceRestart: true });
            await pc.setLocalDescription(offer);
            socket.emit('signal-offer', { offer, targetId: socketId });
          } catch (err) {
            console.error('WebRTC offer error on peer-joined:', err);
          }
        }
      });

      // When a participant returns from a temporary disconnect within the grace period (AC-VID-5)
      socket.on('peer-reconnected', async ({ name, socketId }) => {
        setPeerDisconnected(false);
        setRoomLifecycleState('RECONNECTED');
        setStatusMessage(`${name || 'Participant'} reconnected to the room!`);
        notifySuccess(`${name || 'Participant'} reconnected to the room!`, { key: `peer-reconnect-${activeRoomId}` });

        let pc = pcRef.current;
        if (!pc || pc.connectionState === 'closed' || pc.connectionState === 'failed') {
          pc = await initializePeerConnection(localStreamRef.current);
        }

        if (pc) {
          try {
            const offer = await pc.createOffer({ iceRestart: true });
            await pc.setLocalDescription(offer);
            socket.emit('signal-offer', { offer, targetId: socketId });
          } catch (err) {
            console.error('WebRTC offer error on peer-reconnected:', err);
          }
        }
      });

      // Handle incoming offer (AC-VID-2)
      socket.on('signal-offer', async ({ offer, senderId, user }) => {
        if (user) setRemoteParticipant(user);

        let pc = pcRef.current;
        if (!pc || pc.connectionState === 'closed' || pc.connectionState === 'failed') {
          pc = await initializePeerConnection(localStreamRef.current);
        }
        if (!pc) return;

        try {
          await pc.setRemoteDescription(new RTCSessionDescription(offer));
          while (pendingCandidatesRef.current.length > 0) {
            const cand = pendingCandidatesRef.current.shift();
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit('signal-answer', { answer, targetId: senderId });
        } catch (err) {
          console.error('WebRTC answer error:', err);
        }
      });

      // Handle incoming answer (AC-VID-2)
      socket.on('signal-answer', async ({ answer }) => {
        const pc = pcRef.current;
        if (!pc) return;
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(answer));
          while (pendingCandidatesRef.current.length > 0) {
            const cand = pendingCandidatesRef.current.shift();
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }
        } catch (err) {
          console.error('WebRTC setRemoteDescription error:', err);
        }
      });

      // Handle incoming ICE candidate (AC-VID-2)
      socket.on('signal-candidate', async ({ candidate }) => {
        const pc = pcRef.current;
        if (!candidate) return;
        if (pc && pc.remoteDescription && pc.remoteDescription.type) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          } catch (err) {
            console.warn('WebRTC addIceCandidate error:', err);
          }
        } else {
          pendingCandidatesRef.current.push(candidate);
        }
      });

      socket.on('peer-media-toggled', ({ type, enabled }) => {
        setRemoteMediaStatus((prev) => ({ ...prev, [type]: enabled }));
      });

      socket.on('receive-chat-message', (msg) => {
        setChatMessages((prev) => [...prev, msg]);
        if (!chatOpen) {
          setUnreadChatCount((prev) => prev + 1);
        }
      });

      socket.on('question-pushed', (question) => {
        setActivePushedQuestion(question);
        notifySuccess(`Interviewer pushed Question #${question.questionNumber}: ${question.topic || question.category}`, {
          key: `question-pushed-${question.questionNumber}`,
        });
      });

      socket.on('timer-synced', ({ remainingSeconds }) => {
        if (typeof remainingSeconds === 'number') {
          setSecondsRemaining(remainingSeconds);
          notifyInfo('Meeting timer synced by interviewer', { icon: '⏱️', key: 'timer-synced' });
        }
      });

      socket.on('notes-saved', () => {
        setNotesSaveStatus('saved');
        setLastNotesSavedAt(new Date().toLocaleTimeString());
      });

      socket.on('notes-save-failed', (err) => {
        setNotesSaveStatus('failed');
        notifyError(err?.error || 'Notes save failed. Click Save to retry.', { key: `notes-save-fail-${activeRoomId}` });
      });

      socket.on('timer-extended', ({ additionalMinutes, totalExtensionMinutes, extendedBy }) => {
        setSecondsRemaining((prev) => prev + additionalMinutes * 60);
        notifySuccess(`Meeting extended by +${additionalMinutes}m (total: ${totalExtensionMinutes}m) by ${extendedBy}`, {
          key: `timer-extended-${totalExtensionMinutes}`,
        });
      });

      socket.on('interview-ended', ({ endedBy }) => {
        notifyInfo(`${endedBy || 'The other participant'} has ended the interview session.`, { icon: '🏁', key: `ended-${activeRoomId}` });
        setRoomLifecycleState('COMPLETED');
        handleTeardownAndExit();
      });

      socket.on('peer-disconnected', ({ name, graceSeconds = 60 }) => {
        setPeerDisconnected(true);
        setGraceSecondsLeft(graceSeconds);
        setRoomLifecycleState('PARTICIPANT_DISCONNECTED');
        notifyError(`${name || 'Participant'} lost connection. Waiting up to ${graceSeconds}s to reconnect...`, {
          key: `peer-disc-${activeRoomId}`,
        });
      });

      socket.on('peer-left', ({ name, reason }) => {
        setPeerDisconnected(false);
        setRemoteStream(null);
        setRemoteParticipant(null);
        setRoomLifecycleState('WAITING_FOR_PARTICIPANT');
        notifyInfo(
          `${name || 'Participant'} left the room (${
            reason === 'temporary_navigation' ? 'temporarily stepped out' : reason === 'grace_period_expired' ? 'grace expired' : 'concluded'
          }).`,
          { icon: '🚪', key: `peer-left-${activeRoomId}-${reason}` }
        );
      });

      socket.on('disconnect', () => {
        setSocketConnected(false);
        if (!intentionalDisconnectRef.current) {
          setNetworkInterrupted(true);
          setRoomLifecycleState('RECONNECTING');
          setStatusMessage('Connection interrupted. Attempting authorized recovery while preserving your session state...');
        }
      });

      socketRef.current = socket;
      setRoomSocket(socket);
    });
  };

  const handleStartLiveInterview = async () => {
    if (joinInFlightRef.current) return;

    const roomId = session?.roomId || queryRoomId;
    if (!roomId) {
      notifyError('No active room ID found. Create or accept an interview first.');
      return;
    }

    const wasActiveSession = (roomMetadata?.sessionStatus || roomMetadata?.status) === 'ACTIVE' || hasJoinedRef.current;

    // Always validate the current session before establishing WebRTC. The
    // backend decision is authoritative and prevents stale cached UI data from
    // authorizing a join.
    joinInFlightRef.current = true;
    setIsJoining(true);
    setRoomLifecycleState('CONNECTING');
    setStatusMessage(wasActiveSession ? 'Reconnecting to your interview room...' : 'Validating your session and re-entry authorization...');

    try {
      const validation = await liveAPI.validateJoin(roomId);
      const payload = validation.data?.data;
      const fresh = payload?.session;

      if (fresh) applySessionData(fresh);

      if (!payload?.allowed) {
        const deniedReason = payload?.reason || 'Re-entry is not authorized for this interview.';
        notifyError(deniedReason, { key: `join-${roomId}` });
        setStatusMessage(deniedReason);
        if (fresh?.status === 'COMPLETED' || payload?.decision?.sessionStatus === 'COMPLETED') {
          setState(STATES.COMPLETE);
        } else {
          setState(STATES.SETUP);
        }
        setRoomLifecycleState('UNABLE_TO_RECONNECT');
        return;
      }

      setStatusMessage(
        (fresh?.sessionStatus || fresh?.status) === 'ACTIVE'
          ? 'Reconnecting to your interview room...'
          : 'Connecting to your interview room...'
      );

      let stream = localStreamRef.current;
      const hasLiveTracks = Boolean(stream && stream.getTracks().some((t) => t.readyState === 'live'));
      if (!hasLiveTracks) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
          localStreamRef.current = stream;
          setLocalStream(stream);
        } catch (mediaErr) {
          const mediaMsg = mediaErr?.name === 'NotAllowedError'
            ? 'Camera and microphone permissions are required to join the live room.'
            : 'Unable to access your camera or microphone. Please check device permissions and retry.';
          notifyError(mediaMsg, { key: `media-${roomId}` });
          setStatusMessage(mediaMsg);
          setState(STATES.SETUP);
          setRoomLifecycleState('UNABLE_TO_RECONNECT');
          return;
        }
      }

      await initializePeerConnection(stream);
      await connectSocket(roomId);

      // Refresh authoritative status now that socket join transitioned accepted -> in_progress
      refreshSessionMetadata(roomId).catch(() => {});

      // If in AI Mock mode, start session when pending
      if (mode === 'ai_mock' && fresh?.rawStatus === 'pending') {
        const response = await liveAPI.startSession(roomId);
        setCurrentQuestion(response.data.data.currentQuestion);
        speakText(response.data.data.currentQuestion.questionText);
      }

      const isRejoinSuccess = wasActiveSession || (fresh?.sessionStatus || fresh?.status) === 'ACTIVE';
      hasJoinedRef.current = true;
      setNetworkInterrupted(false);
      setState(STATES.ACTIVE);
      setRoomLifecycleState(isRejoinSuccess ? 'RECONNECTED' : 'WAITING_FOR_PARTICIPANT');
      setStatusMessage(
        isRejoinSuccess
          ? 'Successfully reconnected to the live interview.'
          : 'Live room connected. Interview is now in session.'
      );
      if (isRejoinSuccess) {
        notifySuccess('Successfully reconnected to the live interview.', { key: `join-success-${roomId}` });
      }
    } catch (error) {
      const status = error.response?.status;
      let message = error.response?.data?.message || error.message || 'Failed to validate or join the live room.';

      if (status === 403) {
        message = 'Access Denied: You are not an assigned participant for this interview room.';
      } else if (status === 404) {
        message = 'Interview room not found or session has expired.';
      } else if (status === 401) {
        message = 'Your session has expired. Please sign in again.';
      }

      notifyError(message, { key: `join-${roomId}` });
      teardownConnections(false);
      stopLocalMedia();

      // Reconcile with authoritative backend state so expired/completed
      // sessions are not left showing a stale active or rejoin state.
      try {
        const freshRes = await liveAPI.getSession(roomId);
        const freshData = freshRes.data?.data;
        if (freshData) {
          applySessionData(freshData);
        }
      } catch (refreshErr) {
        const rStatus = refreshErr.response?.status;
        if (rStatus === 403 || rStatus === 404) {
          setMetadataErrorKind(rStatus === 403 ? 'forbidden' : 'not_found');
          setMetadataError(message);
        } else {
          setMetadataErrorKind('transient');
          setMetadataError(message);
        }
      }

      setState(STATES.SETUP);
      setRoomLifecycleState('UNABLE_TO_RECONNECT');
    } finally {
      joinInFlightRef.current = false;
      setIsJoining(false);
    }
  };

  // ==========================================
  // IN-ROOM CONTROLS (AC-VID-3)
  // ==========================================
  const handleToggleAudio = () => {
    if (!localStream) return;
    const audioTracks = localStream.getAudioTracks();
    if (audioTracks.length === 0) return;

    const nextState = !isAudioMuted;
    audioTracks.forEach((t) => {
      t.enabled = !nextState;
    });
    setIsAudioMuted(nextState);

    if (socketRef.current) {
      socketRef.current.emit('media-toggle', { type: 'audio', enabled: !nextState });
    }
    notifyInfo(nextState ? 'Microphone muted' : 'Microphone unmuted', {
      icon: nextState ? '🔇' : '🎙️',
      key: 'media-mic-toggle',
    });
  };

  const handleToggleVideo = () => {
    if (!localStream) return;
    const videoTracks = localStream.getVideoTracks();
    if (videoTracks.length === 0) return;

    const nextState = !isVideoMuted;
    videoTracks.forEach((t) => {
      t.enabled = !nextState;
    });
    setIsVideoMuted(nextState);

    if (socketRef.current) {
      socketRef.current.emit('media-toggle', { type: 'video', enabled: !nextState });
    }
    notifyInfo(nextState ? 'Camera stopped' : 'Camera resumed', {
      icon: nextState ? '📷' : '📹',
      key: 'media-video-toggle',
    });
  };

  const handleToggleScreenShare = async () => {
    if (!isScreenSharing) {
      try {
        const screenStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: false,
        });
        const screenTrack = screenStream.getVideoTracks()[0];
        screenTrackRef.current = screenTrack;

        // Replace track in peer connection
        if (pcRef.current) {
          const senders = pcRef.current.getSenders();
          const videoSender = senders.find((s) => s.track && s.track.kind === 'video');
          if (videoSender) {
            await videoSender.replaceTrack(screenTrack);
          }
        }

        // Update local preview
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = screenStream;
        }

        setIsScreenSharing(true);
        if (socketRef.current) {
          socketRef.current.emit('media-toggle', { type: 'screen', enabled: true });
        }
        notifySuccess('Screen sharing started', { key: 'media-screen-start' });

        screenTrack.onended = () => {
          handleStopScreenShare();
        };
      } catch (err) {
        if (err.name !== 'NotAllowedError') {
          notifyError('Failed to initiate screen share');
        }
      }
    } else {
      handleStopScreenShare();
    }
  };

  const handleStopScreenShare = async () => {
    if (screenTrackRef.current) {
      screenTrackRef.current.stop();
      screenTrackRef.current = null;
    }

    if (localStream) {
      const cameraTrack = localStream.getVideoTracks()[0];
      if (pcRef.current && cameraTrack) {
        const senders = pcRef.current.getSenders();
        const videoSender = senders.find((s) => s.track && s.track.kind === 'video');
        if (videoSender) {
          await videoSender.replaceTrack(cameraTrack);
        }
      }
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = localStream;
      }
    }

    setIsScreenSharing(false);
    if (socketRef.current) {
      socketRef.current.emit('media-toggle', { type: 'screen', enabled: false });
    }
    notifyInfo('Screen sharing stopped', { icon: '🖥️', key: 'media-screen-stop' });
  };

  const handleSendChatMessage = (e) => {
    e?.preventDefault();
    if (!chatInput.trim() || !socketRef.current) return;
    socketRef.current.emit('send-chat-message', { text: chatInput.trim() });
    setChatInput('');
  };

  // --- Handlers: In-Room Console (Phase 6.3) ---
  const handlePushQuestion = useCallback((q) => {
    if (!roomSocket || !q) return;
    roomSocket.emit('push-question', {
      questionText: q.questionText,
      questionNumber: q.questionNumber,
      category: q.category,
      topic: q.topic,
      difficulty: q.difficulty,
    });
    setActivePushedQuestion(q);
    notifySuccess(`Question #${q.questionNumber} pushed to candidate!`, { key: `push-q-${q.questionNumber}` });
  }, [roomSocket]);

  const handlePushCustomQuestion = (e) => {
    e?.preventDefault();
    if (!customQuestionText.trim()) return;
    const nextNum = (activePushedQuestion?.questionNumber || 0) + 1;
    const customQ = {
      questionNumber: nextNum,
      questionText: customQuestionText.trim(),
      category: 'Custom Question',
      topic: 'In-Room Interviewer Prompt',
      difficulty: 'intermediate',
    };
    handlePushQuestion(customQ);
    setCustomQuestionText('');
  };

  const handleNotesChange = (text) => {
    setPrivateNotes(text);
    setNotesSaveStatus('unsaved');

    if (notesAutosaveTimerRef.current) {
      clearTimeout(notesAutosaveTimerRef.current);
    }

    notesAutosaveTimerRef.current = setTimeout(async () => {
      await saveNotesToBackend(text);
    }, 1200);
  };

  const saveNotesToBackend = async (text, attempt = 1) => {
    if (!session?.roomId) return;
    setNotesSaveStatus(attempt > 1 ? 'retrying' : 'saving');
    try {
      await liveAPI.saveNotes(session.roomId, text);
      if (socketRef.current) {
        socketRef.current.emit('save-notes', { notes: text });
      }
      setNotesSaveStatus('saved');
      setLastNotesSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } catch {
      if (attempt < 3) {
        setNotesSaveStatus('retrying');
        setTimeout(() => {
          saveNotesToBackend(text, attempt + 1);
        }, 1200);
      } else {
        setNotesSaveStatus('failed');
      }
    }
  };

  const handleSaveNotesNow = async () => {
    if (notesAutosaveTimerRef.current) {
      clearTimeout(notesAutosaveTimerRef.current);
    }
    await saveNotesToBackend(privateNotes);
    notifySuccess('Private notes saved securely!', { key: 'notes-saved-manual' });
  };

  const handleSyncTimer = (secs) => {
    setSecondsRemaining(secs);
    if (socketRef.current) {
      socketRef.current.emit('sync-timer', {
        remainingSeconds: secs,
        status: 'running',
      });
    }
    notifySuccess(`Timer synchronized to ${formatCountdown(secs)}`, { key: 'timer-sync-manual' });
  };

  // Leave room temporarily (returns to dashboard without terminating interview)
  const handleLeaveTemporarily = () => {
    teardownConnections(true);
    stopLocalMedia();
    setState(STATES.SETUP);
    notifyInfo('You stepped out of the room. The interview remains active and can be rejoined at any time.', {
      icon: '🚪',
      duration: 5000,
      key: 'stepped-out-room',
    });
    navigate(userRoleInRoom === 'recruiter' ? '/recruiter/dashboard' : '/candidate/dashboard');
  };

  // Conclude interview (authoritative completion)
  const handleTeardownAndExit = async () => {
    if (session?.roomId) {
      try {
        await liveAPI.completeSession(session.roomId);
      } catch (err) {
        console.warn('Session complete API call error:', err);
      }
    }
    if (socketRef.current) {
      try { socketRef.current.emit('end-interview'); } catch { /* ignore */ }
    }
    teardownConnections(true);
    stopLocalMedia();

    setEndModalOpen(false);
    setState(STATES.COMPLETE);
    setRoomLifecycleState('COMPLETED');
  };

  const formatCountdown = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // --- Voice Transcription for AI Practice Mode ---
  const handleStartListening = () => {
    const SpeechRecognition = getSpeechRecognition();
    if (!SpeechRecognition) {
      notifyError('Voice transcription is not supported in this browser. Please type your answer.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((result) => result[0].transcript)
        .join(' ');
      setAnswer(transcript);
    };

    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const handleSubmitAnswer = async () => {
    if (!answer.trim()) {
      notifyError('Please provide an answer before submitting.');
      return;
    }

    setState(STATES.EVALUATING);
    try {
      const response = await liveAPI.submitResponse(session.roomId, {
        answerText: answer,
        inputMethod: listening ? 'voice' : 'text',
      });

      const { isComplete, nextQuestion, evaluation, sessionSummary } = response.data.data;
      setEvaluation(evaluation);

      if (isComplete) {
        setSummary(sessionSummary);
        setState(STATES.COMPLETE);
        speakText('Your practice session is complete. Great job!');
      } else {
        setCurrentQuestion(nextQuestion);
        setAnswer('');
        setState(STATES.ACTIVE);
        speakText(nextQuestion.questionText);
      }
    } catch (error) {
      notifyError(error.response?.data?.message || 'Failed to submit response');
      setState(STATES.ACTIVE);
    }
  };

  // RENDER: SETUP VIEW & RE-ENTRY BANNER
  // ==========================================
  const reentry = roomMetadata?.reentry || null;
  const sessionStatusLabel = roomMetadata?.sessionStatus || roomMetadata?.status || 'SCHEDULED';
  const reentryStatusLabel = roomMetadata?.reentryStatus || reentry?.status || (reentry?.authorized ? 'AUTHORIZED' : 'NOT_AUTHORIZED');
  const connectionStatusLabel = roomMetadata?.connectionStatus || null;
  const isExpiredSession =
    roomMetadata?.status === 'EXPIRED' ||
    reentryStatusLabel === 'EXPIRED' ||
    ['WINDOW_EXPIRED', 'SESSION_EXPIRED'].includes(reentry?.code);
  const canRejoin = Boolean(roomMetadata && reentry?.authorized === true && !isExpiredSession && !metadataError);
  const reentryBlocked = Boolean(roomMetadata && !canRejoin);
  const reentryReason = reentry?.reason || 'Unable to determine re-entry authorization. Please refresh to try again.';
  const reentryTitle = reentry?.code === 'INTERVIEW_COMPLETED' || sessionStatusLabel === 'COMPLETED'
    ? 'Interview completed'
    : reentry?.code === 'INTERVIEW_CANCELLED' || sessionStatusLabel === 'CANCELLED'
      ? 'Interview cancelled'
      : isExpiredSession
        ? 'Interview session expired'
        : reentry?.code === 'INTERVIEW_NOT_STARTED'
          ? 'Interview not open yet'
          : reentry
            ? 'Re-entry not authorized'
            : 'Session status unavailable';

  const renderSetup = () => (
    <div className="max-w-5xl mx-auto space-y-6 pb-16">
      <PageHeader
        title="Live Connect & Video Room"
        subtitle="Connect with an available, verified industry interviewer for a 1-on-1 mock interview, or rehearse with AI."
        badge="Real-Time WebRTC"
        actions={
          !queryRoomId && (
            <div className="inline-flex bg-[var(--bg-subtle)] border border-[var(--border-color)] p-1 rounded-lg self-start">
              <button
                type="button"
                onClick={() => setMode('live_connect')}
                className={`flex items-center gap-2 px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-md transition-colors ${
                  mode === 'live_connect'
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <HiOutlineUsers className="w-4 h-4" /> Human Interviewer
              </button>
              <button
                type="button"
                onClick={() => setMode('ai_mock')}
                className={`flex items-center gap-2 px-3.5 py-1.5 text-xs sm:text-sm font-semibold rounded-md transition-colors ${
                  mode === 'ai_mock'
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <HiOutlineSparkles className="w-4 h-4 text-emerald-500" /> AI Practice Room
              </button>
            </div>
          )
        }
      />

      {/* Error state for invalid / forbidden room */}
      {metadataError && (
        <Card className="border-rose-300 dark:border-rose-800 bg-rose-50/50 dark:bg-rose-950/20">
          <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <HiOutlineExclamationCircle className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-base font-bold text-rose-900 dark:text-rose-100">
                  {metadataError}
                </h3>
                <p className="text-xs text-rose-700 dark:text-rose-300 mt-1">
                  Only assigned candidates and authorized recruiters can access active interview rooms.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              {metadataErrorKind === 'transient' && (
                <Button
                  variant="outline"
                  onClick={handleStartLiveInterview}
                  disabled={isJoining}
                  className="shrink-0"
                >
                  {isJoining ? 'Reconnecting...' : 'Retry'}
                </Button>
              )}
              <Button
                variant="outline"
                onClick={() => navigate('/dashboard')}
                className="shrink-0"
              >
                Return to Dashboard
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recruiter / Direct Room Access & Re-entry Banner */}
      {queryRoomId && !metadataError && roomMetadata && (
        <Card className="glass-surface-strong">
          <CardContent className="p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <Badge
                    variant={
                      isExpiredSession
                        ? 'danger'
                        : sessionStatusLabel === 'ACTIVE'
                          ? 'success'
                          : sessionStatusLabel === 'COMPLETED' || sessionStatusLabel === 'CANCELLED'
                            ? 'neutral'
                            : 'primary'
                    }
                    dot
                    size="sm"
                  >
                    {isExpiredSession ? 'EXPIRED' : sessionStatusLabel}
                  </Badge>
                  {userRoleInRoom === 'recruiter' ? (
                    <Badge variant="success" size="sm">Recruiter / Interviewer Mode</Badge>
                  ) : (
                    <Badge variant="neutral" size="sm">Candidate Mode</Badge>
                  )}
                  {canRejoin ? (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                      Re-entry: AUTHORIZED
                    </span>
                  ) : (
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                        isExpiredSession
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                      }`}
                    >
                      Re-entry: {reentryStatusLabel}
                    </span>
                  )}
                  {sessionStatusLabel === 'ACTIVE' && connectionStatusLabel && (
                    <Badge variant="neutral" size="sm">
                      Connection: {connectionStatusLabel}
                    </Badge>
                  )}
                </div>

                <p className="text-lg font-bold text-surface-900 dark:text-white mt-2">
                  {roomMetadata.targetRole || 'Live 1-on-1 Mock Interview'}
                </p>

                {roomMetadata.otherParticipant && (
                  <p className="text-xs text-surface-600 dark:text-surface-300 mt-1 flex items-center gap-1.5">
                    <span className="font-semibold">With:</span>
                    <span>{roomMetadata.otherParticipant.name}</span>
                    {roomMetadata.otherParticipant.company && (
                      <span className="text-surface-400">({roomMetadata.otherParticipant.company})</span>
                    )}
                  </p>
                )}

                <p className="text-xs text-surface-500 font-mono mt-1">
                  Room ID: {queryRoomId}
                </p>

                {reentryBlocked && (
                  <div className="mt-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-4">
                    <div className="flex items-start gap-3">
                      <HiOutlineExclamationCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-bold text-rose-900 dark:text-rose-100">
                          {reentryTitle}
                        </p>
                        <p className="text-xs text-rose-700 dark:text-rose-300 mt-1">
                          {reentryReason}
                        </p>
                        {roomMetadata.windowValidity?.windowEnd && isExpiredSession && (
                          <p className="text-[11px] text-rose-700/80 dark:text-rose-300/80 mt-1">
                            Scheduled join window ended: {new Date(roomMetadata.windowValidity.windowEnd).toLocaleString()}
                          </p>
                        )}
                        {roomMetadata.sessionWindow?.sessionDeadline && (
                          <p className="text-[11px] text-rose-700/80 dark:text-rose-300/80 mt-1">
                            Session deadline: {new Date(roomMetadata.sessionWindow.sessionDeadline).toLocaleString()}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {!['INTERVIEW_COMPLETED', 'INTERVIEW_CANCELLED'].includes(reentry?.code) && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={handleRefreshStatus}
                          disabled={isJoining}
                        >
                          {isJoining ? 'Refreshing...' : 'Refresh Status'}
                        </Button>
                      )}
                      {isExpiredSession && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => navigate('/candidate/interviewers')}
                        >
                          Book Another Session
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate('/dashboard')}
                      >
                        Return to Dashboard
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              <div className="shrink-0 flex flex-col items-stretch sm:items-end gap-2">
                {canRejoin ? (
                  <Button
                    variant="primary"
                    size="lg"
                    disabled={loadingMetadata || isJoining}
                    onClick={handleStartLiveInterview}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white"
                  >
                    <HiOutlineVideoCamera className="w-5 h-5 mr-2" />
                    {isJoining ? (
                      <>
                        <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                        Reconnecting to your interview room...
                      </>
                    ) : (
                      sessionStatusLabel === 'ACTIVE' ? 'Rejoin Live Room' : 'Join Video Interview'
                    )}
                  </Button>
                ) : (
                  <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
                    <p className="font-bold">Rejoin unavailable</p>
                    <p className="text-xs mt-0.5">{reentryTitle}</p>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* MODE 1: ON-DEMAND RECRUITER MATCHING (PHASE 6 FLAGSHIP) */}
      {!queryRoomId && mode === 'live_connect' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Request Instant 1-on-1 Mock Interview</CardTitle>
                <CardDescription>
                  Our weighted matching engine pairs you with verified industry recruiters who are currently online and available.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-surface-500 dark:text-surface-400 mb-2">
                    Target Role
                  </label>
                  <input
                    type="text"
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    disabled={isMatching}
                    placeholder="e.g. Full Stack Engineer, Frontend Engineer"
                    className="input-field"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-surface-500 dark:text-surface-400 mb-2">
                      Difficulty Level
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {['beginner', 'intermediate', 'advanced'].map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          disabled={isMatching}
                          onClick={() => setDifficulty(lvl)}
                          className={`py-2 text-xs font-medium capitalize rounded-lg border transition-all ${
                            difficulty === lvl
                              ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-transparent font-semibold shadow-xs'
                              : 'glass-surface text-[var(--text-secondary)]'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-surface-500 dark:text-surface-400 mb-2">
                      Required Technical Skills
                    </label>
                    <input
                      type="text"
                      value={skillsInput}
                      onChange={(e) => setSkillsInput(e.target.value)}
                      disabled={isMatching}
                      placeholder="e.g. React, Node.js, SQL"
                      className="input-field !py-2 !text-xs sm:!text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-surface-500 dark:text-surface-400 mb-2">
                    Optional Notes for Recruiter
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    disabled={isMatching}
                    placeholder="e.g. Would love specific focus on distributed system design and API trade-offs."
                    className="input-field !p-3 font-sans"
                  />
                </div>

                {/* Match Status Card when Searching */}
                {isMatching && (
                  <div className="p-5 rounded-xl glass-surface border-[var(--glass-border-strong)] space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="relative w-4 h-4">
                          <span className="absolute inset-0 rounded-full bg-[var(--text-primary)] animate-ping opacity-40" />
                          <span className="relative block w-4 h-4 rounded-full bg-[var(--text-primary)]" />
                        </div>
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {matchStatusMsg || 'Scanning available recruiters...'}
                        </span>
                      </div>
                      <Badge variant="primary" size="sm">Live Matching</Badge>
                    </div>

                    <div className="text-xs text-[var(--text-secondary)]">
                      We rank online recruiters by skill relevance, availability, and reliability. Once accepted, your video room will launch immediately.
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleCancelLiveRequest}
                    >
                      Cancel Search
                    </Button>
                  </div>
                )}

                {!isMatching && !session && (
                  <Button
                    onClick={handleRequestLiveRecruiter}
                    size="lg"
                    className="w-full justify-center"
                  >
                    <HiOutlineUsers className="w-5 h-5 mr-2" /> Find Available Recruiter Now
                  </Button>
                )}

                {/* When Match is Accepted and Room is Ready */}
                {session && (
                  <div className="p-5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200">
                        <HiOutlineCheckCircle className="w-5 h-5 text-emerald-600" />
                        <span className="font-semibold text-sm">Recruiter Found & Assigned!</span>
                      </div>
                      <Badge variant="success" size="sm">Room Ready</Badge>
                    </div>
                    <p className="text-xs text-emerald-700 dark:text-emerald-300 font-mono">
                      Room ID: {session.roomId}
                    </p>
                    <Button
                      variant="primary"
                      size="lg"
                      disabled={isJoining}
                      onClick={handleStartLiveInterview}
                      className="w-full justify-center bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      <HiOutlineVideoCamera className="w-5 h-5 mr-2" />
                      {isJoining ? 'Reconnecting to your interview room...' : 'Enter Video Interview Room'}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right Rail: How It Works */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>How Live Connect Works</CardTitle>
                <CardDescription>Instant peer-to-peer interview preparation</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 text-xs text-surface-600 dark:text-surface-400">
                <div className="flex items-start gap-3">
                  <span className="w-5 h-5 rounded-full glass-surface-subtle text-[var(--text-primary)] flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">1</span>
                  <p><strong className="text-[var(--text-primary)]">Role Matching:</strong> We discover online verified recruiters matching your target domain.</p>
                </div>
                <div className="flex items-start gap-3">
                  <span className="w-5 h-5 rounded-full glass-surface-subtle text-[var(--text-primary)] flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">2</span>
                  <p><strong className="text-[var(--text-primary)]">60s Recruiter Window:</strong> Sequential dispatch guarantees immediate attention without spamming.</p>
                </div>
                <div className="flex items-start gap-3">
                  <span className="w-5 h-5 rounded-full glass-surface-subtle text-[var(--text-primary)] flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">3</span>
                  <p><strong className="text-[var(--text-primary)]">Live WebRTC Video:</strong> Join a secure 1-on-1 video call with real-time controls and screen sharing.</p>
                </div>
                <div className="flex items-start gap-3">
                  <span className="w-5 h-5 rounded-full glass-surface-subtle text-[var(--text-primary)] flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">4</span>
                  <p><strong className="text-[var(--text-primary)]">Structured Feedback:</strong> Receive senior recruiter evaluation rubric and actionable improvement notes.</p>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* MODE 2: AI PRACTICE INTERVIEW ROOM */}
      {!queryRoomId && mode === 'ai_mock' && (
        <Card className="max-w-2xl mx-auto">
          <CardHeader>
            <CardTitle>AI Practice Interview Configuration</CardTitle>
            <CardDescription>Rehearse with live camera preview and Gemini evaluation.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-surface-500 mb-2">Category</label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {INTERVIEW_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSetup({ ...setup, category: cat })}
                    className={`px-3 py-2 text-xs font-medium rounded-lg border transition-all ${
                      setup.category === cat
                        ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-transparent font-semibold'
                        : 'glass-surface text-[var(--text-secondary)]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-surface-500 mb-2">Target Role</label>
              <input
                value={setup.role}
                onChange={(e) => setSetup({ ...setup, role: e.target.value })}
                placeholder="e.g. Frontend Engineer"
                className="input-field"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-surface-500 mb-2">Difficulty</label>
              <div className="grid grid-cols-3 gap-2">
                {DIFFICULTY_LEVELS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSetup({ ...setup, difficulty: opt.value })}
                    className={`py-2 text-xs font-medium capitalize rounded-lg border transition-all ${
                      setup.difficulty === opt.value
                        ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-transparent font-semibold'
                        : 'glass-surface text-[var(--text-secondary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <Button onClick={handleCreateSession} size="lg" className="w-full justify-center">
              <HiOutlineSparkles className="w-4 h-4 mr-2" /> Create AI Practice Room
            </Button>

            {session && (
              <div className="p-4 rounded-xl glass-surface-subtle space-y-3">
                <p className="text-xs text-surface-500">
                  Room Ready: <span className="font-mono font-bold text-surface-900 dark:text-white">{session.roomId}</span>
                </p>
                <Button
                  onClick={handleStartLiveInterview}
                  disabled={isJoining}
                  className="w-full justify-center"
                >
                  <HiOutlineVideoCamera className="w-4 h-4 mr-2" />
                  {isJoining ? 'Reconnecting to your interview room...' : 'Launch Camera & Start'}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );

  // Helper to render room lifecycle status pill
  const renderLifecycleBadge = () => {
    switch (roomLifecycleState) {
      case 'CONNECTING':
        return (
          <Badge variant="warning" dot size="sm">
            Connecting...
          </Badge>
        );
      case 'WAITING_FOR_PARTICIPANT':
        return (
          <Badge variant="primary" dot size="sm">
            Waiting for participant...
          </Badge>
        );
      case 'CONNECTED':
        return (
          <Badge variant="success" dot size="sm">
            Active Video Connected
          </Badge>
        );
      case 'PARTICIPANT_DISCONNECTED':
        return (
          <Badge variant="danger" dot size="sm">
            Participant disconnected ({graceSecondsLeft}s)
          </Badge>
        );
      case 'RECONNECTED':
        return (
          <Badge variant="success" dot size="sm">
            Reconnected successfully
          </Badge>
        );
      case 'UNABLE_TO_RECONNECT':
        return (
          <Badge variant="danger" dot size="sm">
            Unable to reconnect
          </Badge>
        );
      case 'COMPLETED':
        return (
          <Badge variant="neutral" size="sm">
            Interview completed
          </Badge>
        );
      default:
        return (
          <Badge variant="primary" size="sm">
            Live Room
          </Badge>
        );
    }
  };

  // ==========================================
  // RENDER: ACTIVE LIVE ROOM VIEW
  // ==========================================
  const renderActive = () => (
    <div className="max-w-7xl mx-auto space-y-4 animate-fade-in pb-16">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl glass-card">
        <div className="flex flex-wrap items-center gap-3">
          {renderLifecycleBadge()}

          <span className="text-xs font-mono font-semibold px-2 py-1 rounded glass-surface-subtle text-[var(--text-secondary)]">
            Room: {session?.roomId?.substring(0, 13)}...
          </span>

          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full glass-surface-subtle text-xs font-semibold text-[var(--text-primary)]">
            <HiOutlineClock className="w-4 h-4" />
            <span>{formatCountdown(secondsRemaining)} remaining</span>
          </div>

          {userRoleInRoom === 'recruiter' ? (
            <Badge variant="primary" size="sm">Interviewer Role</Badge>
          ) : (
            <Badge variant="neutral" size="sm">Candidate Role</Badge>
          )}
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          {userRoleInRoom === 'recruiter' && (
            <Button
              size="sm"
              variant={interviewerConsoleOpen ? 'primary' : 'outline'}
              onClick={() => setInterviewerConsoleOpen(!interviewerConsoleOpen)}
              className="text-xs"
            >
              <HiOutlineDocumentText className="w-4 h-4 mr-1.5" />
              {interviewerConsoleOpen ? 'Hide Console' : 'Interviewer Console'}
            </Button>
          )}

          <Button
            size="sm"
            variant="outline"
            onClick={() => setChatOpen(!chatOpen)}
            className="relative"
          >
            <HiOutlineChatAlt2 className="w-4 h-4 mr-1.5" />
            Chat
            {unreadChatCount > 0 && !chatOpen && (
              <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]">
                {unreadChatCount}
              </span>
            )}
          </Button>

          {/* Leave Temporarily Button (AC-VID-1, AC-VID-5) */}
          <Button
            size="sm"
            variant="outline"
            onClick={handleLeaveTemporarily}
            title="Step out of the interview room temporarily. The interview stays active and you can rejoin at any time."
          >
            <HiOutlineArrowLeft className="w-4 h-4 mr-1.5" />
            Leave Temporarily
          </Button>

          {/* Authoritative End Interview Button */}
          <Button
            size="sm"
            variant="danger"
            onClick={() => setEndModalOpen(true)}
          >
            <HiOutlinePhoneMissedCall className="w-4 h-4 mr-1.5" />
            End Interview
          </Button>
        </div>
      </div>

      {/* Network Interruption & Authorized Recovery Banner (Case E) */}
      {(networkInterrupted || !socketConnected) && roomLifecycleState !== 'CONNECTING' && (
        <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-900 dark:text-amber-200 text-xs sm:text-sm">
          <div className="flex items-center gap-2 font-medium">
            <HiOutlineExclamationCircle className="w-5 h-5 text-amber-600 shrink-0" />
            <span>
              Network connection interrupted. Your session messages and notes are preserved — attempting authorized recovery.
            </span>
          </div>
          <Button
            size="sm"
            variant="outline"
            disabled={isJoining}
            onClick={handleStartLiveInterview}
            className="shrink-0"
          >
            {isJoining ? 'Reconnecting...' : 'Reconnect Room'}
          </Button>
        </div>
      )}

      {/* Reconnection Grace Period Warning Banner (AC-VID-5) */}
      {peerDisconnected && (
        <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 flex items-center justify-between text-amber-900 dark:text-amber-200 text-xs sm:text-sm animate-pulse">
          <div className="flex items-center gap-2 font-medium">
            <HiOutlineExclamationCircle className="w-5 h-5 text-amber-600 shrink-0" />
            <span>Participant temporarily disconnected. Grace window: {graceSecondsLeft}s remaining...</span>
          </div>
          <Badge variant="warning" size="sm">{graceSecondsLeft}s Reconnection Window</Badge>
        </div>
      )}

      {/* Active Pushed Question from Interviewer (Phase 6.3) */}
      {activePushedQuestion && (
        <div className="p-4 sm:p-5 rounded-2xl glass-surface-strong space-y-2 animate-fade-in">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge variant="primary" size="sm">
                Active Question #{activePushedQuestion.questionNumber}
              </Badge>
              {activePushedQuestion.category && (
                <Badge variant="neutral" size="sm">{activePushedQuestion.category}</Badge>
              )}
              {activePushedQuestion.topic && (
                <span className="text-xs font-semibold text-primary-700 dark:text-primary-300">
                  • {activePushedQuestion.topic}
                </span>
              )}
            </div>
            <span className="text-[11px] text-surface-500 dark:text-surface-400">
              Pushed live by {activePushedQuestion.pushedBy || 'Interviewer'}
            </span>
          </div>
          <p className="text-sm sm:text-base font-semibold text-surface-900 dark:text-white leading-relaxed">
            {activePushedQuestion.questionText}
          </p>
        </div>
      )}

      {/* Main Grid: Video Feeds + Optional Chat Drawer */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Video Area (3 or 4 columns) */}
        <div className={`${chatOpen ? 'lg:col-span-3' : 'lg:col-span-4'} space-y-4`}>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Local Video Card */}
            <Card className="overflow-hidden bg-surface-950 border-surface-800 shadow-lg">
              <div className="relative aspect-video bg-surface-900 flex items-center justify-center">
                {isVideoMuted && !isScreenSharing ? (
                  <div className="text-center p-6 space-y-2">
                    <div className="w-16 h-16 rounded-full bg-surface-800 flex items-center justify-center text-xl font-bold text-surface-400 mx-auto">
                      You
                    </div>
                    <p className="text-xs text-surface-400">Camera is turned off</p>
                  </div>
                ) : (
                  <video
                    ref={localVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                )}

                {/* Overlays */}
                <div className="absolute top-3 left-3 flex items-center gap-1.5">
                  <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-black/75 text-white">
                    You ({userRoleInRoom === 'recruiter' ? 'Interviewer' : 'Candidate'})
                  </span>
                  {isScreenSharing && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white/90 text-[#050505]">
                      Screen Sharing
                    </span>
                  )}
                </div>

                <div className="absolute bottom-3 left-3 flex items-center gap-1.5">
                  {isAudioMuted && (
                    <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-red-600/90 text-white">
                      Muted
                    </span>
                  )}
                </div>
              </div>
            </Card>

            {/* Remote Video Card */}
            <Card className="overflow-hidden bg-surface-950 border-surface-800 shadow-lg">
              <div className="relative aspect-video bg-surface-900 flex items-center justify-center">
                {remoteStream ? (
                  <video
                    ref={remoteVideoRef}
                    autoPlay
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="text-center p-8 space-y-3">
                    <div className="relative w-12 h-12 mx-auto">
                      <div className="w-12 h-12 rounded-full bg-surface-800 border border-surface-700 flex items-center justify-center">
                        <HiOutlineUsers className="w-6 h-6 text-surface-400" />
                      </div>
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-surface-300">
                        {remoteParticipant ? `${remoteParticipant.name} is connecting...` : 'Waiting for participant to join...'}
                      </p>
                      <p className="text-xs text-surface-500 mt-1">
                        WebRTC peer connection will establish automatically
                      </p>
                    </div>
                  </div>
                )}

                {/* Overlays */}
                <div className="absolute top-3 left-3 flex items-center gap-1.5">
                  <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-black/75 text-white">
                    {remoteParticipant?.name || (userRoleInRoom === 'recruiter' ? 'Candidate' : 'Interviewer')}
                  </span>
                  {remoteMediaStatus.screen && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-white/90 text-[#050505]">
                      Sharing Screen
                    </span>
                  )}
                </div>

                <div className="absolute bottom-3 left-3 flex items-center gap-1.5">
                  {!remoteMediaStatus.audio && (
                    <span className="px-2 py-0.5 rounded text-[11px] font-medium bg-red-600/90 text-white">
                      Peer Muted
                    </span>
                  )}
                </div>
              </div>
            </Card>
          </div>

          {/* DOCKED IN-ROOM CONTROLS BAR (AC-VID-3) */}
          <div className="p-3 sm:p-4 rounded-2xl glass-surface-strong border border-[var(--glass-border-strong)] flex items-center justify-center gap-3 sm:gap-4 shadow-glass flex-wrap">
            {/* Mic Toggle */}
            <button
              onClick={handleToggleAudio}
              className={`p-3.5 rounded-full transition-all shadow-sm ${
                isAudioMuted
                  ? 'bg-red-500 hover:bg-red-600 text-white'
                  : 'glass-surface text-[var(--text-primary)]'
              }`}
              title={isAudioMuted ? 'Unmute microphone' : 'Mute microphone'}
            >
              <HiOutlineMicrophone className="w-5 h-5" />
            </button>

            {/* Video Toggle */}
            <button
              onClick={handleToggleVideo}
              className={`p-3.5 rounded-full transition-all shadow-sm ${
                isVideoMuted
                  ? 'bg-red-500 hover:bg-red-600 text-white'
                  : 'glass-surface text-[var(--text-primary)]'
              }`}
              title={isVideoMuted ? 'Start camera' : 'Stop camera'}
            >
              <HiOutlineVideoCamera className="w-5 h-5" />
            </button>

            {/* Screen Share Toggle */}
            <button
              onClick={handleToggleScreenShare}
              className={`p-3.5 rounded-full transition-all shadow-sm ${
                isScreenSharing
                  ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                  : 'glass-surface text-[var(--text-primary)]'
              }`}
              title={isScreenSharing ? 'Stop screen sharing' : 'Share screen'}
            >
              <span className="font-bold text-xs">Share</span>
            </button>

            {/* Leave Temporarily Button */}
            <button
              onClick={handleLeaveTemporarily}
              className="glass-button px-4 py-2.5 rounded-full text-xs font-semibold"
              title="Leave room temporarily. The session remains active."
            >
              Step Out
            </button>

            {/* End Call Button */}
            <button
              onClick={() => setEndModalOpen(true)}
              className="p-3.5 rounded-full bg-red-600 hover:bg-red-700 text-white transition-all shadow-sm"
              title="End interview session"
            >
              <HiOutlinePhoneMissedCall className="w-5 h-5" />
            </button>
          </div>

          {/* AI Mock Interview Q&A Section (Only visible in AI practice mode) */}
          {mode === 'ai_mock' && currentQuestion && (
            <Card className="border-primary-100 dark:border-primary-950">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <Badge variant="primary">
                    Question {currentQuestion.questionNumber} of {currentQuestion.totalQuestions}
                  </Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => speakText(currentQuestion.questionText)}
                  >
                    Repeat Question
                  </Button>
                </div>
                <CardTitle className="text-base sm:text-lg mt-2">
                  {currentQuestion.questionText}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <textarea
                  rows={3}
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder="Speak into your microphone or type your answer here..."
                  className="input-field !p-3 font-sans"
                />
                <div className="flex items-center justify-between gap-3">
                  <Button
                    variant={listening ? 'danger' : 'outline'}
                    size="sm"
                    onClick={handleStartListening}
                  >
                    <HiOutlineMicrophone className="w-4 h-4 mr-1.5" />
                    {listening ? 'Listening...' : 'Voice Dictation'}
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleSubmitAnswer}
                    disabled={!answer.trim()}
                  >
                    Submit Answer
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* IN-ROOM INTERVIEWER CONSOLE (Phase 6.3) */}
          {userRoleInRoom === 'recruiter' && interviewerConsoleOpen && (
            <Card className="border-primary-200 dark:border-primary-800 shadow-xl overflow-hidden animate-fade-in">
              <CardHeader className="glass-surface-subtle pb-3 border-b border-[var(--glass-border)]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-base sm:text-lg flex items-center gap-2">
                      <HiOutlineDocumentText className="w-5 h-5 text-primary-600 dark:text-primary-400" />
                      In-Room Interviewer Console
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Push structured questions, autosave private evaluation scratchpad notes, and sync meeting timers in real time.
                    </CardDescription>
                  </div>
                  {/* Console Tab Switcher */}
                  <div className="flex items-center gap-1.5 p-1 rounded-xl glass-surface text-xs">
                    <button
                      type="button"
                      onClick={() => setConsoleTab('questions')}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all ${
                        consoleTab === 'questions'
                          ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] shadow-xs font-semibold'
                          : 'text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-white'
                      }`}
                    >
                      <HiOutlineQuestionMarkCircle className="w-4 h-4" />
                      Question Bank ({suggestedQuestions.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setConsoleTab('notes')}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all ${
                        consoleTab === 'notes'
                          ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] shadow-xs font-semibold'
                          : 'text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-white'
                      }`}
                    >
                      <HiOutlineDocumentText className="w-4 h-4" />
                      Private Notes
                      {notesSaveStatus === 'saved' && (
                        <span className="w-2 h-2 rounded-full bg-emerald-500" title="Notes saved" />
                      )}
                      {notesSaveStatus === 'retrying' && (
                        <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" title="Retrying notes save..." />
                      )}
                      {notesSaveStatus === 'failed' && (
                        <span className="w-2 h-2 rounded-full bg-rose-500" title="Notes save failed" />
                      )}
                      {notesSaveStatus === 'unsaved' && (
                        <span className="w-2 h-2 rounded-full bg-amber-500" title="Unsaved changes" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConsoleTab('timer')}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all ${
                        consoleTab === 'timer'
                          ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] shadow-xs font-semibold'
                          : 'text-surface-600 dark:text-surface-400 hover:text-surface-900 dark:hover:text-white'
                      }`}
                    >
                      <HiOutlineClock className="w-4 h-4" />
                      Timer & Controls
                    </button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="p-4 sm:p-6 space-y-4">
                {/* TAB 1: QUESTION BANK */}
                {consoleTab === 'questions' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-surface-500">
                        Suggested Questions for {roomMetadata?.targetRole || 'Role'}
                      </span>
                      <span className="text-xs text-surface-400">
                        Click &quot;Push to Candidate&quot; to display in the candidate room
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 max-h-96 overflow-y-auto pr-1">
                      {suggestedQuestions.map((q) => {
                        const isCurrentlyActive = activePushedQuestion?.questionText === q.questionText;
                        return (
                          <div
                            key={q.id || q.questionNumber}
                            className={`p-3.5 rounded-xl border transition-all ${
                              isCurrentlyActive
                                ? 'glass-surface-strong border-[var(--glass-border-strong)] ring-1 ring-[var(--glass-border-strong)]'
                                : 'glass-surface border-[var(--glass-border)] hover:border-[var(--glass-border-strong)]'
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                              <div className="space-y-1.5 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <Badge variant="primary" size="sm">Q{q.questionNumber}</Badge>
                                  <Badge variant="neutral" size="sm">{q.category}</Badge>
                                  {q.topic && (
                                    <span className="text-[11px] font-medium text-surface-500 dark:text-surface-400">
                                      • {q.topic}
                                    </span>
                                  )}
                                  <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded glass-surface-subtle text-[var(--text-secondary)]">
                                    {q.difficulty}
                                  </span>
                                </div>
                                <p className="text-xs sm:text-sm text-surface-900 dark:text-surface-100 font-medium">
                                  {q.questionText}
                                </p>
                              </div>
                              <Button
                                size="sm"
                                variant={isCurrentlyActive ? 'outline' : 'primary'}
                                onClick={() => handlePushQuestion(q)}
                                className="shrink-0"
                              >
                                {isCurrentlyActive ? (
                                  <>
                                    <HiOutlineClipboardCheck className="w-4 h-4 mr-1 text-emerald-600" />
                                    Active
                                  </>
                                ) : (
                                  <>
                                    <HiOutlinePaperAirplane className="w-3.5 h-3.5 mr-1" />
                                    Push to Candidate
                                  </>
                                )}
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Custom Question Push */}
                    <form onSubmit={handlePushCustomQuestion} className="pt-2 border-t border-surface-200 dark:border-surface-800 flex gap-2">
                      <input
                        type="text"
                        value={customQuestionText}
                        onChange={(e) => setCustomQuestionText(e.target.value)}
                        placeholder="Type a custom interview question to push live..."
                        className="input-field !py-2 !text-xs sm:!text-sm flex-1"
                      />
                      <Button type="submit" size="sm" variant="primary" disabled={!customQuestionText.trim()}>
                        <HiOutlinePaperAirplane className="w-3.5 h-3.5 mr-1" /> Push Custom
                      </Button>
                    </form>
                  </div>
                )}

                {/* TAB 2: PRIVATE NOTES SCRATCHPAD */}
                {consoleTab === 'notes' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-surface-700 dark:text-surface-300">
                          Private Evaluation Notes
                        </span>
                        <span className="text-[11px] text-surface-400">
                          (Strictly hidden from candidate)
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {notesSaveStatus === 'saving' && (
                          <span className="text-[11px] text-primary-600 animate-pulse">Saving...</span>
                        )}
                        {notesSaveStatus === 'retrying' && (
                          <span className="text-[11px] text-amber-500 animate-pulse">Retrying...</span>
                        )}
                        {notesSaveStatus === 'failed' && (
                          <span className="text-[11px] text-rose-600 dark:text-rose-400 font-semibold">Save failed</span>
                        )}
                        {notesSaveStatus === 'saved' && (
                          <span className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                            <HiOutlineCheckCircle className="w-3.5 h-3.5" />
                            Saved {lastNotesSavedAt ? `at ${lastNotesSavedAt}` : ''}
                          </span>
                        )}
                        {notesSaveStatus === 'unsaved' && (
                          <span className="text-[11px] text-amber-600">Unsaved changes</span>
                        )}
                        <Button size="xs" variant="outline" onClick={handleSaveNotesNow}>
                          <HiOutlineSave className="w-3.5 h-3.5 mr-1" /> Save
                        </Button>
                      </div>
                    </div>
                    <textarea
                      rows={8}
                      value={privateNotes}
                      onChange={(e) => handleNotesChange(e.target.value)}
                      placeholder="Take private observation notes during the interview: candidate problem decomposition, architectural reasoning, communication clarity, red flags, strengths to highlight in scorecard..."
                      className="input-field !p-3.5 !text-xs sm:!text-sm font-sans"
                    />
                    <p className="text-[11px] text-surface-400">
                      Autosaves automatically every few seconds. These notes will be pre-filled when writing your post-interview scorecard.
                    </p>
                  </div>
                )}

                {/* TAB 3: TIMER & SESSION CONTROLS */}
                {consoleTab === 'timer' && (
                  <div className="space-y-4">
                    <div className="p-4 rounded-xl glass-surface-subtle space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="text-sm font-bold text-surface-900 dark:text-white">Meeting Countdown Timer</h4>
                          <p className="text-xs text-surface-500">Synchronize the remaining duration with the candidate&apos;s screen.</p>
                        </div>
                        <span className="text-xl font-mono font-bold text-primary-600 dark:text-primary-400">
                          {formatCountdown(secondsRemaining)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 flex-wrap pt-1">
                        <Button size="xs" variant="outline" onClick={() => handleSyncTimer(secondsRemaining + 300)}>
                          +5 Minutes
                        </Button>
                        <Button size="xs" variant="outline" onClick={() => handleSyncTimer(secondsRemaining + 600)}>
                          +10 Minutes
                        </Button>
                        <Button size="xs" variant="outline" onClick={() => handleSyncTimer(45 * 60)}>
                          Reset to 45m
                        </Button>
                        <Button size="xs" variant="outline" onClick={() => handleSyncTimer(30 * 60)}>
                          Set to 30m
                        </Button>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl glass-surface flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <h4 className="text-sm font-bold text-surface-900 dark:text-white">Conclude & Open Scorecard</h4>
                        <p className="text-xs text-surface-500">
                          Conclude this video session and proceed to complete the candidate&apos;s evaluation scorecard.
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => setEndModalOpen(true)}
                      >
                        <HiOutlineClipboardCheck className="w-4 h-4 mr-1.5" />
                        Finish Interview & Open Scorecard
                      </Button>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </div>

        {/* Chat Drawer Column */}
        {chatOpen && (
          <div className="lg:col-span-1 h-[600px] flex flex-col rounded-2xl glass-card overflow-hidden animate-slide-left">
            <div className="p-3.5 border-b border-[var(--glass-border)] flex items-center justify-between glass-surface-subtle">
              <span className="text-xs font-bold uppercase tracking-wider text-surface-900 dark:text-white">
                In-Room Chat
              </span>
              <button
                onClick={() => setChatOpen(false)}
                className="text-surface-400 hover:text-surface-600 dark:hover:text-surface-200"
              >
                <HiOutlineX className="w-4 h-4" />
              </button>
            </div>

            {/* Chat Messages Log */}
            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              {chatMessages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-surface-400 text-center">
                  No messages yet. Send a note to the participant!
                </div>
              ) : (
                chatMessages.map((msg) => (
                  <div key={msg.id} className="space-y-0.5">
                    <div className="flex items-center justify-between text-[10px] text-surface-400">
                      <span className="font-semibold text-primary-600 dark:text-primary-400">
                        {msg.senderName} ({msg.senderRole})
                      </span>
                      <span>
                        {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg glass-surface-subtle text-xs text-[var(--text-primary)] break-words">
                      {msg.text}
                    </div>
                  </div>
                ))
              )}
              <div ref={chatBottomRef} />
            </div>

            {/* Chat Input Bar */}
            <form onSubmit={handleSendChatMessage} className="p-2.5 border-t border-surface-200 dark:border-surface-800 flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Type a message..."
                className="input-field !py-1.5 !text-xs flex-1"
              />
              <Button type="submit" size="sm" disabled={!chatInput.trim()}>
                Send
              </Button>
            </form>
          </div>
        )}
      </div>

      {/* End Interview Confirmation Modal */}
      {endModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-[var(--surface-card)] rounded-lg max-w-md w-full p-6 space-y-4 border border-[var(--border-color)] shadow-erp-elevated">
            <h3 className="text-lg font-bold text-[var(--text-primary)]">
              End Interview Session?
            </h3>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
              Are you sure you want to conclude this interview? This will mark the session as completed and disconnect all participants.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <Button variant="outline" size="sm" onClick={() => setEndModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="danger" size="sm" onClick={handleTeardownAndExit}>
                Conclude Interview
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  // ==========================================
  // RENDER: SESSION COMPLETED VIEW
  // ==========================================
  const renderComplete = () => (
    <div className="max-w-2xl mx-auto py-12 text-center space-y-6">
      <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto text-3xl">
        <HiOutlineCheckCircle className="w-10 h-10" />
      </div>
      <div>
        <div className="mb-2">
          <Badge variant="neutral" size="sm">COMPLETED</Badge>
        </div>
        <h2 className="text-2xl font-bold text-[var(--text-primary)]">
          Interview Session Concluded
        </h2>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Thank you for participating. The interview session has ended.
        </p>
      </div>

      <div className="flex items-center justify-center gap-4 pt-4 flex-wrap">
        <Button
          variant="outline"
          onClick={() => navigate(userRoleInRoom === 'recruiter' ? '/recruiter/dashboard' : '/candidate/dashboard')}
        >
          Return to Dashboard
        </Button>
        {userRoleInRoom === 'recruiter' && roomMetadata?.bookingId ? (
          <Button
            variant="primary"
            onClick={() => navigate(`/interviewer/dashboard?booking=${roomMetadata.bookingId}&action=evaluate`)}
          >
            <HiOutlineClipboardCheck className="w-4 h-4 mr-1.5" />
            Proceed to Scorecard
          </Button>
        ) : (
          <Button
            variant="primary"
            onClick={() => navigate('/reports')}
          >
            View Evaluation Reports
          </Button>
        )}
      </div>
    </div>
  );

  return (
    <div className="container mx-auto px-4 py-6">
      {state === STATES.SETUP && renderSetup()}
      {state === STATES.PREPARING && (
        <div className="max-w-md mx-auto py-24 text-center space-y-4">
          <div className="w-8 h-8 border-3 border-primary-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold text-surface-900 dark:text-white">{statusMessage}</p>
        </div>
      )}
      {state === STATES.ACTIVE && renderActive()}
      {state === STATES.EVALUATING && (
        <div className="max-w-md mx-auto py-24 text-center space-y-4">
          <div className="w-8 h-8 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold text-surface-900 dark:text-white">Evaluating response with Gemini AI...</p>
        </div>
      )}
      {state === STATES.COMPLETE && renderComplete()}
    </div>
  );
}
