import { useEffect, useRef, useState, useCallback } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { getSocketBaseUrl } from '../utils/socketConfig';
import { supabase } from '../services/supabase';
import { liveAPI } from '../api/liveApi';
import { liveConnectAPI } from '../api';
import { INTERVIEW_CATEGORIES, DIFFICULTY_LEVELS } from '../utils/constants';
import toast from 'react-hot-toast';
import {
  HiOutlineMicrophone,
  HiOutlineVideoCamera,
  HiOutlineArrowRight,
  HiOutlineSparkles,
  HiOutlineUsers,
  HiOutlineCheckCircle,
  HiOutlineDesktopComputer,
  HiOutlinePhoneMissedCall,
  HiOutlineChatAlt2,
  HiOutlineClock,
  HiOutlineExclamationCircle,
  HiOutlineX,
} from 'react-icons/hi';
import Card, { CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';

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
  const queryRoomId = searchParams.get('roomId');
  const queryRole = searchParams.get('role');

  // Mode: 'live_connect' (Flagship On-Demand Recruiter) | 'ai_mock' (AI Simulation)
  const [mode, setMode] = useState(queryRoomId ? 'live_connect' : 'live_connect');
  const [state, setState] = useState(STATES.SETUP);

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
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [remoteParticipant, setRemoteParticipant] = useState(null);
  const [userRoleInRoom, setUserRoleInRoom] = useState(queryRole || 'fresher');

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
  const [graceSecondsLeft, setGraceSecondsLeft] = useState(30);

  const [statusMessage, setStatusMessage] = useState(() =>
    queryRoomId
      ? `Room ID: ${queryRoomId}. Connect your camera and microphone to start.`
      : 'Configure your session or request a live recruiter.'
  );

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const socketRef = useRef(null);
  const pcRef = useRef(null);
  const screenTrackRef = useRef(null);
  const recognitionRef = useRef(null);
  const chatBottomRef = useRef(null);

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

  // In-Room Session Countdown Timer (AC-VID-3)
  useEffect(() => {
    if (state !== STATES.ACTIVE) return;
    const timer = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          toast('Interview session time has elapsed (45 minutes)', { icon: '⏰' });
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
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [peerDisconnected]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (socketRef.current) {
        socketRef.current.emit('leave-room');
        socketRef.current.disconnect();
      }
      if (pcRef.current) pcRef.current.close();
      if (screenTrackRef.current) screenTrackRef.current.stop();
      if (localStream) {
        localStream.getTracks().forEach((track) => track.stop());
      }
      window.speechSynthesis?.cancel();
      if (recognitionRef.current) {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop?.();
      }
    };
  }, [localStream]);

  // Polling for active on-demand matching request (Phase 6)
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
        toast.success('Recruiter accepted! You can now join the Live Video Room.');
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
      toast.error('Please specify a target role');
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
      toast.success('Live Connect request created! Scanning recruiter queue.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit live connect request');
      setIsMatching(false);
    }
  };

  const handleCancelLiveRequest = async () => {
    if (!activeRequest?.requestId) return;
    try {
      await liveConnectAPI.cancelRequest(activeRequest.requestId);
      toast('Live connect request cancelled', { icon: 'ℹ️' });
      setIsMatching(false);
      setActiveRequest(null);
      setMatchStatusMsg('');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to cancel request');
    }
  };

  // --- Handlers: AI Mock Interview Session ---
  const handleCreateSession = async () => {
    if (!setup.category || !setup.role.trim()) {
      toast.error('Please select a category and provide a role.');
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
      toast.error(error.response?.data?.message || 'Unable to create live session');
      setState(STATES.SETUP);
    }
  };

  // ==========================================
  // WEBRTC PEER CONNECTION & SIGNALING (AC-VID-2, AC-VID-4)
  // ==========================================
  const initializePeerConnection = async (stream) => {
    if (!window.RTCPeerConnection) {
      setStatusMessage('WebRTC is not supported in this browser.');
      toast.error('WebRTC not supported in this browser');
      return null;
    }

    // Fetch configured STUN/TURN servers (AC-VID-4)
    let iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];
    try {
      const iceRes = await liveAPI.getIceServers();
      if (iceRes.data?.data?.iceServers) {
        iceServers = iceRes.data.data.iceServers;
      }
    } catch {
      // Fallback to Google public STUN
    }

    const pc = new RTCPeerConnection({ iceServers });
    pcRef.current = pc;

    // Attach remote stream when received
    pc.ontrack = (event) => {
      if (event.streams && event.streams[0]) {
        setRemoteStream(event.streams[0]);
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
    stream.getTracks().forEach((track) => pc.addTrack(track, stream));

    return pc;
  };

  const connectSocket = async (_pc) => {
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
      toast.error('Authentication required to join live interview');
      return;
    }
    if (!session?.roomId) return;

    setStatusMessage('Connecting to live room signaling server...');

    const socket = io(SOCKET_BASE_URL, {
      auth: { token },
      transports: ['websocket'],
    });

    socket.on('connect', () => {
      setSocketConnected(true);
      // Join room with authorization check on backend (AC-VID-1)
      socket.emit('join-room', { roomId: session.roomId });
    });

    socket.on('joined-room', ({ role, existingPeers }) => {
      setUserRoleInRoom(role);
      setStatusMessage('Joined room successfully. Waiting for other participant...');
      if (existingPeers && existingPeers.length > 0) {
        setRemoteParticipant(existingPeers[0].user);
      }
    });

    // Handle authorization errors (AC-VID-1)
    socket.on('room-error', ({ message }) => {
      toast.error(message || 'Access Denied: You are not authorized for this interview room');
      setStatusMessage(`Room Error: ${message}`);
      setState(STATES.SETUP);
      socket.disconnect();
    });

    socket.on('socket-error', (msg) => {
      toast.error(typeof msg === 'string' ? msg : msg?.message || 'Socket connection error');
    });

    // When an existing peer discovers a new participant joining -> initiate offer (AC-VID-2)
    socket.on('peer-joined', async ({ user, socketId }) => {
      setRemoteParticipant(user);
      setStatusMessage(`${user.name} (${user.role}) joined the interview room!`);
      toast.success(`${user.name} joined! Establishing peer connection...`);

      if (pcRef.current) {
        try {
          const offer = await pcRef.current.createOffer();
          await pcRef.current.setLocalDescription(offer);
          socket.emit('signal-offer', { offer, targetId: socketId });
        } catch (err) {
          console.error('WebRTC offer error:', err);
        }
      }
    });

    // Handle incoming offer (AC-VID-2)
    socket.on('signal-offer', async ({ offer, senderId, user }) => {
      if (user) setRemoteParticipant(user);
      if (!pcRef.current) return;
      try {
        await pcRef.current.setRemoteDescription(new RTCSessionDescription(offer));
        const answer = await pcRef.current.createAnswer();
        await pcRef.current.setLocalDescription(answer);
        socket.emit('signal-answer', { answer, targetId: senderId });
      } catch (err) {
        console.error('WebRTC answer error:', err);
      }
    });

    // Handle incoming answer (AC-VID-2)
    socket.on('signal-answer', async ({ answer }) => {
      if (!pcRef.current) return;
      try {
        await pcRef.current.setRemoteDescription(new RTCSessionDescription(answer));
      } catch (err) {
        console.error('WebRTC setRemoteDescription error:', err);
      }
    });

    // Handle incoming ICE candidate (AC-VID-2)
    socket.on('signal-candidate', async ({ candidate }) => {
      if (!pcRef.current || !candidate) return;
      try {
        await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.warn('WebRTC ICE candidate error:', err);
      }
    });

    // Peer media toggle indicators
    socket.on('peer-media-toggled', ({ type, enabled }) => {
      setRemoteMediaStatus((prev) => ({ ...prev, [type]: enabled }));
    });

    // In-room chat messages
    socket.on('receive-chat-message', (msg) => {
      setChatMessages((prev) => [...prev, msg]);
      if (!chatOpen) {
        setUnreadChatCount((prev) => prev + 1);
      }
    });

    // Interview ended by peer
    socket.on('interview-ended', ({ endedBy }) => {
      toast(`${endedBy || 'The other participant'} has ended the interview session.`, { icon: '🏁' });
      handleTeardownAndExit();
    });

    // Reconnection Grace Period Handling (AC-VID-5)
    socket.on('peer-disconnected', ({ name, graceSeconds = 30 }) => {
      setPeerDisconnected(true);
      setGraceSecondsLeft(graceSeconds);
      toast.error(`${name || 'Participant'} lost connection. Waiting up to ${graceSeconds}s to reconnect...`);
    });

    socket.on('peer-reconnected', ({ name }) => {
      setPeerDisconnected(false);
      toast.success(`${name || 'Participant'} reconnected to the room!`);
    });

    socket.on('peer-left', ({ name, reason }) => {
      setPeerDisconnected(false);
      setRemoteStream(null);
      setRemoteParticipant(null);
      toast(`${name || 'Participant'} left the room (${reason === 'intentional_leave' ? 'completed' : 'disconnected'}).`, { icon: '🚪' });
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
      setStatusMessage('Disconnected from live room.');
    });

    socketRef.current = socket;
  };

  const handleStartLiveInterview = async () => {
    if (!session?.roomId) {
      toast.error('No active room ID found. Create or accept an interview first.');
      return;
    }

    setState(STATES.PREPARING);
    setStatusMessage('Initializing camera, microphone, and secure room...');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      setLocalStream(stream);
      const pc = await initializePeerConnection(stream);
      await connectSocket(pc);

      // If in AI Mock mode, fetch first question; if Human Recruiter, open video room
      if (mode === 'ai_mock') {
        const response = await liveAPI.startSession(session.roomId);
        setCurrentQuestion(response.data.data.currentQuestion);
        speakText(response.data.data.currentQuestion.questionText);
      }

      setState(STATES.ACTIVE);
      setStatusMessage('Live room connected. Interview is now in session.');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to start live room media. Ensure camera/mic permissions are granted.');
      setState(STATES.SETUP);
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
    toast(nextState ? 'Microphone muted' : 'Microphone unmuted', {
      icon: nextState ? '🔇' : '🎙️',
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
    toast(nextState ? 'Camera stopped' : 'Camera resumed', {
      icon: nextState ? '📷' : '📹',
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
        toast.success('Screen sharing started');

        // Automatically restore camera when user stops sharing via browser bar
        screenTrack.onended = () => {
          handleStopScreenShare();
        };
      } catch (err) {
        if (err.name !== 'NotAllowedError') {
          toast.error('Failed to initiate screen share');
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
    toast('Screen sharing stopped', { icon: '🖥️' });
  };

  const handleSendChatMessage = (e) => {
    e?.preventDefault();
    if (!chatInput.trim() || !socketRef.current) return;
    socketRef.current.emit('send-chat-message', { text: chatInput.trim() });
    setChatInput('');
  };

  const handleTeardownAndExit = () => {
    if (socketRef.current) {
      socketRef.current.emit('end-interview');
      socketRef.current.emit('leave-room');
      socketRef.current.disconnect();
    }
    if (pcRef.current) pcRef.current.close();
    if (screenTrackRef.current) screenTrackRef.current.stop();
    if (localStream) localStream.getTracks().forEach((t) => t.stop());

    setEndModalOpen(false);
    setState(STATES.COMPLETE);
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
      toast.error('Voice transcription is not supported in this browser. Please type your answer.');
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
      toast.error('Please provide an answer before submitting.');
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
      toast.error(error.response?.data?.message || 'Failed to submit response');
      setState(STATES.ACTIVE);
    }
  };

  // ==========================================
  // RENDER: SETUP VIEW
  // ==========================================
  const renderSetup = () => (
    <div className="max-w-5xl mx-auto space-y-8 animate-fade-in pb-16">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-surface-200 dark:border-surface-800 pb-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Badge variant="primary" size="sm">Phase 7 Ready</Badge>
            <Badge variant="success" size="sm">Real-Time WebRTC</Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-surface-900 dark:text-white tracking-tight">
            MaVi Live Connect & Video Room
          </h1>
          <p className="text-sm text-surface-500 dark:text-surface-400 mt-1 max-w-xl">
            Connect instantly with an available, verified industry recruiter for a 1-on-1 mock interview, or rehearse with AI.
          </p>
        </div>

        {/* Mode Selector */}
        {!queryRoomId && (
          <div className="flex bg-surface-100 dark:bg-surface-800 p-1 rounded-xl self-start">
            <button
              onClick={() => setMode('live_connect')}
              className={`flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all ${
                mode === 'live_connect'
                  ? 'bg-white dark:bg-surface-900 text-surface-900 dark:text-white shadow-sm'
                  : 'text-surface-600 dark:text-surface-400 hover:text-surface-900'
              }`}
            >
              <HiOutlineUsers className="w-4 h-4 text-primary-500" /> Human Recruiter (On-Demand)
            </button>
            <button
              onClick={() => setMode('ai_mock')}
              className={`flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-all ${
                mode === 'ai_mock'
                  ? 'bg-white dark:bg-surface-900 text-surface-900 dark:text-white shadow-sm'
                  : 'text-surface-600 dark:text-surface-400 hover:text-surface-900'
              }`}
            >
              <HiOutlineSparkles className="w-4 h-4 text-emerald-500" /> AI Practice Room
            </button>
          </div>
        )}
      </div>

      {/* Recruiter / Direct Room Access Banner */}
      {queryRoomId && (
        <Card className="border-indigo-200 dark:border-indigo-800 bg-indigo-50/30 dark:bg-indigo-950/20">
          <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Badge variant="primary" dot size="sm">Assigned Room Ready</Badge>
                {queryRole === 'recruiter' && <Badge variant="success" size="sm">Recruiter Mode</Badge>}
              </div>
              <p className="text-lg font-bold text-surface-900 dark:text-white mt-1">
                Room: <span className="font-mono text-primary-600 dark:text-primary-400">{queryRoomId}</span>
              </p>
              <p className="text-xs text-surface-500 mt-0.5">
                Click below to initialize your camera, microphone, and join the secure WebRTC conference.
              </p>
            </div>
            <Button
              variant="primary"
              size="lg"
              onClick={handleStartLiveInterview}
              className="shrink-0"
            >
              <HiOutlineVideoCamera className="w-5 h-5 mr-2" /> Join Video Interview
            </Button>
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
                    className="w-full px-4 py-2.5 rounded-lg border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-surface-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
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
                              ? 'border-primary-500 bg-primary-50 dark:bg-primary-950/40 text-primary-700 dark:text-primary-300 font-semibold shadow-xs'
                              : 'border-surface-200 dark:border-surface-700 text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800'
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
                      className="w-full px-4 py-2 rounded-lg border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-surface-900 dark:text-white text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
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
                    className="w-full p-3 rounded-lg border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-surface-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 font-sans"
                  />
                </div>

                {/* Match Status Card when Searching */}
                {isMatching && (
                  <div className="p-5 rounded-xl border border-primary-200 dark:border-primary-800 bg-primary-50/50 dark:bg-primary-950/30 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="relative w-4 h-4">
                          <span className="absolute inset-0 rounded-full bg-primary-400 animate-ping opacity-75" />
                          <span className="relative block w-4 h-4 rounded-full bg-primary-600" />
                        </div>
                        <span className="text-sm font-semibold text-primary-900 dark:text-primary-100">
                          {matchStatusMsg || 'Scanning available recruiters...'}
                        </span>
                      </div>
                      <Badge variant="primary" size="sm">Live Matching</Badge>
                    </div>

                    <div className="text-xs text-primary-700 dark:text-primary-300">
                      We rank online recruiters by skill relevance, availability, and reliability. Once accepted, your video room will launch immediately.
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleCancelLiveRequest}
                      className="border-primary-300 text-primary-700 hover:bg-primary-100 dark:hover:bg-primary-900"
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
                      onClick={handleStartLiveInterview}
                      className="w-full justify-center bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      <HiOutlineVideoCamera className="w-5 h-5 mr-2" /> Enter Video Interview Room
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">How Live Connect Works</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 text-xs text-surface-600 dark:text-surface-400">
                <div className="flex items-start gap-3">
                  <span className="w-5 h-5 rounded-full bg-primary-100 dark:bg-primary-900/40 text-primary-600 dark:text-primary-400 flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">1</span>
                  <p><strong className="text-surface-900 dark:text-white">Submit target role:</strong> Specify your target tech stack and interview difficulty.</p>
                </div>
                <div className="flex items-start gap-3">
                  <span className="w-5 h-5 rounded-full bg-primary-100 dark:bg-primary-900/40 text-primary-600 dark:text-primary-400 flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">2</span>
                  <p><strong className="text-surface-900 dark:text-white">Instant Matching:</strong> Our algorithm queries active recruiters online right now.</p>
                </div>
                <div className="flex items-start gap-3">
                  <span className="w-5 h-5 rounded-full bg-primary-100 dark:bg-primary-900/40 text-primary-600 dark:text-primary-400 flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">3</span>
                  <p><strong className="text-surface-900 dark:text-white">Live WebRTC Video:</strong> Join a secure 1-on-1 video call with real-time controls and screen sharing.</p>
                </div>
                <div className="flex items-start gap-3">
                  <span className="w-5 h-5 rounded-full bg-primary-100 dark:bg-primary-900/40 text-primary-600 dark:text-primary-400 flex items-center justify-center font-bold text-[10px] shrink-0 mt-0.5">4</span>
                  <p><strong className="text-surface-900 dark:text-white">Structured Feedback:</strong> Receive senior recruiter evaluation rubric and actionable improvement notes.</p>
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
                        ? 'border-primary-500 bg-primary-50 dark:bg-primary-950/40 text-primary-700 dark:text-primary-300 font-semibold'
                        : 'border-surface-200 dark:border-surface-700 text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800'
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
                className="w-full px-4 py-2.5 rounded-lg border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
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
                        ? 'border-primary-500 bg-primary-50 dark:bg-primary-950/40 text-primary-700 dark:text-primary-300 font-semibold'
                        : 'border-surface-200 dark:border-surface-700 text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800'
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
              <div className="p-4 rounded-xl border border-surface-200 dark:border-surface-700 bg-surface-50 dark:bg-surface-800/60 space-y-3">
                <p className="text-xs text-surface-500">
                  Room Ready: <span className="font-mono font-bold text-surface-900 dark:text-white">{session.roomId}</span>
                </p>
                <Button onClick={handleStartLiveInterview} className="w-full justify-center">
                  <HiOutlineVideoCamera className="w-4 h-4 mr-2" /> Launch Camera & Start
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );

  // ==========================================
  // RENDER: ACTIVE LIVE ROOM VIEW (PHASE 7)
  // ==========================================
  const renderActive = () => (
    <div className="max-w-7xl mx-auto space-y-4 animate-fade-in pb-16">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-2xl border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <Badge variant={socketConnected ? 'success' : 'warning'} dot size="sm">
            {socketConnected ? 'Live Connected' : 'Reconnecting...'}
          </Badge>
          <span className="text-xs font-mono font-semibold px-2 py-1 rounded bg-surface-100 dark:bg-surface-800 text-surface-700 dark:text-surface-300">
            Room: {session?.roomId?.substring(0, 13)}...
          </span>
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-50 dark:bg-primary-950/60 border border-primary-200 dark:border-primary-800 text-xs font-semibold text-primary-700 dark:text-primary-300">
            <HiOutlineClock className="w-4 h-4" />
            <span>{formatCountdown(secondsRemaining)} remaining</span>
          </div>
          {userRoleInRoom === 'recruiter' ? (
            <Badge variant="primary" size="sm">Interviewer Role</Badge>
          ) : (
            <Badge variant="neutral" size="sm">Candidate Role</Badge>
          )}
        </div>

        <div className="flex items-center gap-3">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setChatOpen(!chatOpen)}
            className="relative"
          >
            <HiOutlineChatAlt2 className="w-4 h-4 mr-1.5" />
            Chat
            {unreadChatCount > 0 && !chatOpen && (
              <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-primary-600 text-white">
                {unreadChatCount}
              </span>
            )}
          </Button>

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

      {/* Reconnection Grace Period Warning Banner (AC-VID-5) */}
      {peerDisconnected && (
        <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 flex items-center justify-between text-amber-900 dark:text-amber-200 text-xs sm:text-sm animate-pulse">
          <div className="flex items-center gap-2 font-medium">
            <HiOutlineExclamationCircle className="w-5 h-5 text-amber-600 shrink-0" />
            <span>Participant disconnected. Automatic reconnection active ({graceSecondsLeft}s remaining)...</span>
          </div>
          <Badge variant="warning" size="sm">30s Grace Window</Badge>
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
                  <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-black/60 backdrop-blur-xs text-white">
                    You ({userRoleInRoom === 'recruiter' ? 'Interviewer' : 'Candidate'})
                  </span>
                  {isScreenSharing && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-600 text-white">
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
                      <span className="absolute inset-0 rounded-full bg-primary-500/20 animate-ping" />
                      <div className="relative w-12 h-12 rounded-full bg-surface-800 flex items-center justify-center">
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
                  <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-black/60 backdrop-blur-xs text-white">
                    {remoteParticipant?.name || (userRoleInRoom === 'recruiter' ? 'Candidate' : 'Interviewer')}
                  </span>
                  {remoteMediaStatus.screen && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-600 text-white">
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
          <div className="p-3 sm:p-4 rounded-2xl border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 flex items-center justify-center gap-3 sm:gap-4 shadow-md">
            {/* Mic Toggle */}
            <button
              onClick={handleToggleAudio}
              className={`p-3.5 rounded-full transition-all shadow-sm ${
                isAudioMuted
                  ? 'bg-red-500 hover:bg-red-600 text-white'
                  : 'bg-surface-100 hover:bg-surface-200 dark:bg-surface-800 dark:hover:bg-surface-700 text-surface-800 dark:text-surface-200'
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
                  : 'bg-surface-100 hover:bg-surface-200 dark:bg-surface-800 dark:hover:bg-surface-700 text-surface-800 dark:text-surface-200'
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
                  ? 'bg-indigo-600 hover:bg-indigo-700 text-white ring-2 ring-indigo-400'
                  : 'bg-surface-100 hover:bg-surface-200 dark:bg-surface-800 dark:hover:bg-surface-700 text-surface-800 dark:text-surface-200'
              }`}
              title={isScreenSharing ? 'Stop screen sharing' : 'Share screen'}
            >
              <HiOutlineDesktopComputer className="w-5 h-5" />
            </button>

            {/* Chat Drawer Toggle */}
            <button
              onClick={() => {
                setChatOpen(!chatOpen);
                setUnreadChatCount(0);
              }}
              className={`relative p-3.5 rounded-full transition-all shadow-sm ${
                chatOpen
                  ? 'bg-primary-600 text-white'
                  : 'bg-surface-100 hover:bg-surface-200 dark:bg-surface-800 dark:hover:bg-surface-700 text-surface-800 dark:text-surface-200'
              }`}
              title="Toggle chat"
            >
              <HiOutlineChatAlt2 className="w-5 h-5" />
              {unreadChatCount > 0 && !chatOpen && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-primary-600 text-white text-[10px] font-bold flex items-center justify-center">
                  {unreadChatCount}
                </span>
              )}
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

          {/* AI Mock Mode Controls (if rehearsing with AI) */}
          {mode === 'ai_mock' && currentQuestion && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <Badge variant="primary" size="sm">AI Question {currentQuestion.questionNumber}</Badge>
                  <span className="text-xs text-surface-500">STAR Method Analysis</span>
                </div>
                <CardTitle className="text-lg mt-2">{currentQuestion.questionText}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <textarea
                  rows={3}
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  placeholder="Speak aloud into your microphone or type your response here..."
                  className="w-full p-3 rounded-xl border border-surface-200 dark:border-surface-700 bg-surface-50 dark:bg-surface-800 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 font-sans"
                />
                <div className="flex items-center justify-between gap-3">
                  <Button
                    variant={listening ? 'danger' : 'secondary'}
                    size="sm"
                    onClick={handleStartListening}
                  >
                    <HiOutlineMicrophone className="w-4 h-4 mr-2" /> {listening ? 'Listening...' : 'Transcribe Voice'}
                  </Button>
                  <Button size="sm" onClick={handleSubmitAnswer}>
                    Submit Answer <HiOutlineArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* IN-ROOM CHAT DRAWER */}
        {chatOpen && (
          <div className="lg:col-span-1">
            <Card className="h-full flex flex-col min-h-[460px]">
              <CardHeader className="py-3 px-4 border-b border-surface-200 dark:border-surface-800 flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-sm font-semibold">In-Room Chat</CardTitle>
                  <CardDescription className="text-[11px]">Messages are visible to participants</CardDescription>
                </div>
                <button
                  onClick={() => setChatOpen(false)}
                  className="text-surface-400 hover:text-surface-600"
                >
                  <HiOutlineX className="w-4 h-4" />
                </button>
              </CardHeader>

              {/* Chat Message List */}
              <div className="flex-1 p-3 space-y-3 overflow-y-auto max-h-[380px] text-xs">
                {chatMessages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center p-6 text-surface-400 space-y-1">
                    <HiOutlineChatAlt2 className="w-8 h-8 text-surface-300 dark:text-surface-700" />
                    <p>No messages yet.</p>
                    <p className="text-[10px]">Send questions, links, or code snippets here.</p>
                  </div>
                ) : (
                  chatMessages.map((msg) => (
                    <div key={msg.id} className="space-y-1">
                      <div className="flex items-center justify-between text-[10px] text-surface-400">
                        <span className="font-semibold text-surface-700 dark:text-surface-300">
                          {msg.senderName} ({msg.senderRole || 'User'})
                        </span>
                        <span>{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                      <div className="p-2.5 rounded-lg bg-surface-100 dark:bg-surface-800 text-surface-900 dark:text-surface-100 text-xs">
                        {msg.text}
                      </div>
                    </div>
                  ))
                )}
                <div ref={chatBottomRef} />
              </div>

              {/* Chat Input Box */}
              <form onSubmit={handleSendChatMessage} className="p-3 border-t border-surface-200 dark:border-surface-800 flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Type a message..."
                  className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-surface-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-primary-500"
                />
                <Button size="sm" type="submit" disabled={!chatInput.trim()}>
                  Send
                </Button>
              </form>
            </Card>
          </div>
        )}
      </div>

      {/* END INTERVIEW CONFIRMATION MODAL */}
      {endModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in">
          <div className="max-w-md w-full bg-white dark:bg-surface-900 rounded-2xl p-6 shadow-2xl border border-surface-200 dark:border-surface-800 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-950/60 flex items-center justify-center text-red-600">
                <HiOutlinePhoneMissedCall className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-surface-900 dark:text-white">End Interview Session?</h3>
                <p className="text-xs text-surface-500">This will disconnect your audio, video, and complete the room.</p>
              </div>
            </div>

            <p className="text-xs text-surface-600 dark:text-surface-400">
              {userRoleInRoom === 'recruiter'
                ? 'Ending the session will save this interview record and open the candidate evaluation rubric for your feedback.'
                : 'Ending the session will save your interview history and direct you to rate your interviewer.'}
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setEndModalOpen(false)}
              >
                Continue Interview
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={handleTeardownAndExit}
              >
                Yes, End Session
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-surface-50 dark:bg-surface-950 p-4 sm:p-6 lg:p-8">
      {state === STATES.SETUP && renderSetup()}
      {state === STATES.PREPARING && (
        <div className="py-20 text-center space-y-4">
          <div className="w-12 h-12 border-4 border-primary-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold text-surface-700 dark:text-surface-300">{statusMessage}</p>
        </div>
      )}
      {(state === STATES.ACTIVE || state === STATES.EVALUATING) && renderActive()}
      {state === STATES.COMPLETE && (
        <div className="max-w-2xl mx-auto p-8 rounded-2xl border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 text-center space-y-6 shadow-sm">
          <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/60 flex items-center justify-center text-emerald-600 mx-auto">
            <HiOutlineCheckCircle className="w-10 h-10" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-surface-900 dark:text-white">Interview Completed</h2>
            <p className="text-sm text-surface-500 mt-1">
              Your 1-on-1 interview session has been concluded and logged successfully.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-surface-200 dark:border-surface-800 bg-surface-50 dark:bg-surface-800/40 text-xs text-surface-600 dark:text-surface-400 space-y-2">
            <div className="flex justify-between">
              <span>Interview Mode:</span>
              <span className="font-semibold text-surface-900 dark:text-white capitalize">{mode.replace('_', ' ')}</span>
            </div>
            <div className="flex justify-between">
              <span>Room ID:</span>
              <span className="font-mono text-surface-900 dark:text-white">{session?.roomId || 'Completed'}</span>
            </div>
            <div className="flex justify-between">
              <span>Status:</span>
              <span className="font-semibold text-emerald-600">Saved to Cloud</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            {activeRequest?.requestId && (
              <Button
                variant="primary"
                onClick={() => navigate(`/reports/${activeRequest.requestId}`)}
                className="bg-primary-600 text-white"
              >
                {userRoleInRoom === 'recruiter' ? 'Submit Candidate Evaluation' : 'Rate Interviewer & View Report'} &rarr;
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => {
                setState(STATES.SETUP);
                setSession(null);
                setRemoteStream(null);
              }}
            >
              Start Another Session
            </Button>
            <Button
              variant="secondary"
              onClick={() => navigate('/dashboard')}
            >
              Return to Dashboard
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
