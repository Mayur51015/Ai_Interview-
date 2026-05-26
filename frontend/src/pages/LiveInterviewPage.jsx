import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';
import { liveAPI } from '../api/liveApi';
import { INTERVIEW_CATEGORIES, DIFFICULTY_LEVELS, getScoreColor } from '../utils/constants';
import LoadingSpinner from '../components/common/LoadingSpinner';
import toast from 'react-hot-toast';
import { HiOutlineMicrophone, HiOutlineVideoCamera, HiOutlineArrowRight, HiOutlineSparkles } from 'react-icons/hi';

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

const SOCKET_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const speakText = (text) => {
  if (!window?.speechSynthesis) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.rate = 1;
  utterance.pitch = 1;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
};

export default function LiveInterviewPage() {
  const [state, setState] = useState(STATES.SETUP);
  const [setup, setSetup] = useState({ category: '', role: '', difficulty: 'beginner', totalQuestions: 5 });
  const [session, setSession] = useState(null);
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [answer, setAnswer] = useState('');
  const [evaluation, setEvaluation] = useState(null);
  const [summary, setSummary] = useState(null);
  const [listening, setListening] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [statusMessage, setStatusMessage] = useState('Configure your session and start the live practice interview.');

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const socketRef = useRef(null);
  const pcRef = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteStream) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  useEffect(() => {
    return () => {
      if (socketRef.current) socketRef.current.disconnect();
      if (pcRef.current) pcRef.current.close();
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

  const initializePeerConnection = async (stream) => {
    if (!window.RTCPeerConnection) {
      setStatusMessage('WebRTC is not supported in this browser. You may still continue without a live room.');
      return;
    }

    const pc = new RTCPeerConnection();
    pcRef.current = pc;

    pc.ontrack = (event) => {
      setRemoteStream(event.streams[0]);
    };

    pc.onicecandidate = (event) => {
      if (event.candidate && socketRef.current) {
        socketRef.current.emit('signal-candidate', { candidate: event.candidate });
      }
    };

    stream.getTracks().forEach((track) => pc.addTrack(track, stream));
  };

  const connectSocket = async () => {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      toast.error('Authentication required to join live interview');
      return;
    }
    if (!session?.roomId) return;

    setStatusMessage('Connecting to live room...');

    const socket = io(SOCKET_BASE_URL, {
      auth: { token },
      transports: ['websocket'],
    });

    socket.on('connect', () => {
      setSocketConnected(true);
      socket.emit('join-room', { roomId: session.roomId });
      setStatusMessage('Connected to the live room. Starting the interview shortly.');
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
      setStatusMessage('Disconnected from live interview room.');
    });

    socket.on('joined-room', () => {
      setStatusMessage('Joined live interview room successfully.');
    });

    socket.on('peer-joined', ({ user }) => {
      setStatusMessage(`Live peer joined: ${user.name}`);
    });

    socket.on('signal-offer', async ({ offer }) => {
      if (!pcRef.current) return;
      await pcRef.current.setRemoteDescription(offer);
      const answer = await pcRef.current.createAnswer();
      await pcRef.current.setLocalDescription(answer);
      socket.emit('signal-answer', { answer });
    });

    socket.on('signal-answer', async ({ answer }) => {
      if (!pcRef.current) return;
      await pcRef.current.setRemoteDescription(answer);
    });

    socket.on('signal-candidate', async ({ candidate }) => {
      if (!pcRef.current || !candidate) return;
      try {
        await pcRef.current.addIceCandidate(candidate);
      } catch (err) {
        console.warn('Error adding ICE candidate:', err);
      }
    });

    socket.on('socket-error', (message) => {
      toast.error(message);
    });

    socketRef.current = socket;
  };

  const handleStartLiveInterview = async () => {
    if (!session?.roomId) {
      toast.error('Create a session before starting your live interview.');
      return;
    }

    setState(STATES.PREPARING);
    setStatusMessage('Preparing your camera, microphone, and AI interviewer...');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      setLocalStream(stream);
      await initializePeerConnection(stream);
      await connectSocket();
      const response = await liveAPI.startSession(session.roomId);
      setCurrentQuestion(response.data.data.currentQuestion);
      setStatusMessage('AI interviewer is ready. Answer aloud or type your response.');
      speakText(response.data.data.currentQuestion.questionText);
      setState(STATES.ACTIVE);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to start live interview');
      setState(STATES.SETUP);
      setStatusMessage('Unable to start the session. Please try again.');
    }
  };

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
      setListening(false);
    };

    recognition.onend = () => {
      setListening(false);
    };

    recognition.onerror = (event) => {
      toast.error('Voice recognition error: ' + event.error);
      setListening(false);
    };

    recognition.start();
    setListening(true);
    setStatusMessage('Listening... speak clearly into your microphone.');
  };

  const handleSubmitAnswer = async () => {
    if (!answer.trim()) {
      toast.error('Please provide an answer before submitting.');
      return;
    }

    setState(STATES.EVALUATING);
    setStatusMessage('Analyzing your answer with Gemini AI...');

    try {
      const response = await liveAPI.submitResponse(session.roomId, {
        answerText: answer,
        inputMethod: 'voice',
      });
      setEvaluation(response.data.data);
      setAnswer('');

      if (!response.data.data.isLastQuestion) {
        setCurrentQuestion(response.data.data.nextQuestion);
        speakText(response.data.data.nextQuestion.questionText);
        setState(STATES.ACTIVE);
        setStatusMessage('Next question received. You may answer when ready.');
      } else {
        setState(STATES.COMPLETE);
        setStatusMessage('Interview complete. Generating final summary...');
        const completeResponse = await liveAPI.completeSession(session.roomId);
        setSummary(completeResponse.data.data);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to submit your answer');
      setState(STATES.ACTIVE);
      setStatusMessage('Try again or submit a typed response.');
    }
  };

  const renderSetup = () => (
    <div className="page-container animate-fade-in">
      <div className="max-w-3xl mx-auto">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-display font-bold text-white">Live AI Interview Room</h1>
          <p className="text-surface-400 mt-2">Practice with webcam preview, voice transcription, and live Gemini evaluation.</p>
        </div>

        <div className="glass-card p-8 space-y-6">
          <div>
            <label className="block text-sm font-medium text-surface-300 mb-2">Interview Category</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {INTERVIEW_CATEGORIES.map((category) => (
                <button
                  key={category}
                  type="button"
                  onClick={() => setSetup({ ...setup, category })}
                  className={`px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${setup.category === category ? 'bg-primary-600/30 text-primary-300 border border-primary-500/40' : 'bg-surface-800/50 text-surface-400 border border-surface-700/50 hover:border-surface-600'}`}
                >
                  {category}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-surface-300 mb-2">Target Role</label>
            <input
              value={setup.role}
              onChange={(e) => setSetup({ ...setup, role: e.target.value })}
              className="input-field"
              placeholder="e.g. Frontend Developer"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-surface-300 mb-2">Difficulty</label>
            <div className="flex flex-wrap gap-3">
              {DIFFICULTY_LEVELS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setSetup({ ...setup, difficulty: option.value })}
                  className={`px-3 py-2 rounded-xl text-sm font-medium transition-all ${setup.difficulty === option.value ? `${option.bg} ${option.color} border border-current/30` : 'bg-surface-800/50 text-surface-400 border border-surface-700/50 hover:border-surface-600'}`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-surface-300 mb-2">Total Questions: {setup.totalQuestions}</label>
            <input
              type="range"
              min="3"
              max="10"
              value={setup.totalQuestions}
              onChange={(e) => setSetup({ ...setup, totalQuestions: Number(e.target.value) })}
              className="w-full accent-primary-500"
            />
          </div>
          <button
            type="button"
            onClick={handleCreateSession}
            className="btn-primary w-full py-3 text-base flex items-center justify-center gap-2"
          >
            <HiOutlineSparkles /> Create live room
          </button>
          {session && (
            <div className="bg-surface-900/70 p-4 rounded-3xl border border-surface-700">
              <p className="text-sm text-surface-400">Room ready: <span className="text-white font-semibold">{session.roomId}</span></p>
              <button
                type="button"
                onClick={handleStartLiveInterview}
                className="btn-secondary w-full mt-4"
              >
                <HiOutlineVideoCamera /> Start live interview
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const renderActive = () => (
    <div className="page-container animate-fade-in">
      <div className="max-w-5xl mx-auto grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="glass-card p-8 space-y-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm text-surface-400">Room ID</p>
              <p className="font-semibold text-white">{session.roomId}</p>
            </div>
            <div className="space-y-1 text-right">
              <p className="text-xs uppercase tracking-[0.18em] text-surface-500">Status</p>
              <p className="text-white font-semibold">Live practice</p>
            </div>
          </div>

          <div className="bg-surface-950/80 rounded-3xl p-6 border border-surface-800">
            <p className="text-xs uppercase tracking-[0.18em] text-surface-500 mb-3">AI Interviewer</p>
            <h2 className="text-2xl font-display font-semibold text-white leading-tight">{currentQuestion?.questionText}</h2>
            <p className="mt-4 text-surface-400">Speak naturally and use your webcam preview while answering.</p>
          </div>

          <div className="glass-card p-6">
            <label className="block text-sm font-medium text-surface-300 mb-2">Live Answer</label>
            <textarea
              className="input-field min-h-[180px] resize-y"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Your voice transcript will appear here. You can also type directly."
            />
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleStartListening}
                  disabled={listening}
                  className="btn-secondary flex items-center gap-2"
                >
                  <HiOutlineMicrophone /> {listening ? 'Listening...' : 'Start voice capture'}
                </button>
                <button
                  type="button"
                  onClick={handleSubmitAnswer}
                  className="btn-primary flex items-center gap-2"
                >
                  <HiOutlineArrowRight /> Submit response
                </button>
              </div>
              <p className="text-xs text-surface-500">{statusMessage}</p>
            </div>
          </div>

          {evaluation && (
            <div className="glass-card p-6 space-y-4">
              <div className="flex items-center gap-4">
                <span className={`text-5xl font-display font-bold ${getScoreColor(evaluation.evaluation.score)}`}>{evaluation.evaluation.score}/10</span>
                <div>
                  <p className="text-sm uppercase tracking-[0.18em] text-surface-500">Feedback</p>
                  <p className="text-surface-300">{evaluation.evaluation.feedback}</p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {['relevance', 'clarity', 'completeness'].map((metric) => (
                  <div key={metric} className="bg-surface-800/80 rounded-3xl p-4 text-center">
                    <p className="text-xs uppercase tracking-[0.18em] text-surface-500 mb-2">{metric}</p>
                    <p className={`text-2xl font-semibold ${getScoreColor(evaluation.evaluation[metric])}`}>{evaluation.evaluation[metric]}/10</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div className="glass-card p-6">
            <p className="text-sm text-surface-400 mb-4">Live preview</p>
            <div className="grid gap-4">
              <video ref={localVideoRef} autoPlay muted playsInline className="aspect-video w-full rounded-3xl bg-surface-900" />
              {remoteStream && <video ref={remoteVideoRef} autoPlay playsInline className="aspect-video w-full rounded-3xl bg-surface-900" />}
            </div>
          </div>
          <div className="glass-card p-6">
            <p className="text-sm font-semibold text-white mb-2">Session controls</p>
            <div className="grid gap-3">
              <div className="rounded-3xl border border-surface-800 p-4">
                <p className="text-xs uppercase tracking-[0.18em] text-surface-500">Socket status</p>
                <p className={`mt-1 text-sm ${socketConnected ? 'text-emerald-400' : 'text-amber-400'}`}>{socketConnected ? 'Connected' : 'Disconnected'}</p>
              </div>
              <div className="rounded-3xl border border-surface-800 p-4">
                <p className="text-xs uppercase tracking-[0.18em] text-surface-500">Room info</p>
                <p className="mt-1 text-sm text-surface-300">{session?.roomId}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  const renderComplete = () => (
    <div className="page-container animate-fade-in">
      <div className="max-w-3xl mx-auto text-center">
        <div className="text-6xl mb-4">🎯</div>
        <h1 className="text-3xl font-display font-bold text-white mb-3">Live Interview Complete</h1>
        <p className="text-surface-400 mb-8">Your AI interviewer finished the session and generated a short performance summary.</p>

        <div className="glass-card p-8 mb-6 text-left">
          <p className="text-sm uppercase tracking-[0.18em] text-surface-500 mb-3">Overall</p>
          <div className={`text-5xl font-display font-bold ${getScoreColor(summary?.scores?.overall)}`}>{summary?.scores?.overall}/10</div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 mb-6">
          <div className="glass-card p-6">
            <h2 className="font-semibold text-white mb-3">Strengths</h2>
            {summary?.strengths?.length ? (
              <ul className="space-y-2 text-surface-300">{summary.strengths.map((item, index) => <li key={index}>• {item}</li>)}</ul>
            ) : (
              <p className="text-surface-500">No strengths available yet.</p>
            )}
          </div>
          <div className="glass-card p-6">
            <h2 className="font-semibold text-white mb-3">Areas to improve</h2>
            {summary?.weaknesses?.length ? (
              <ul className="space-y-2 text-surface-300">{summary.weaknesses.map((item, index) => <li key={index}>• {item}</li>)}</ul>
            ) : (
              <p className="text-surface-500">No weaknesses available yet.</p>
            )}
          </div>
        </div>

        <button type="button" onClick={() => window.location.reload()} className="btn-primary px-8 py-3">Create another live room</button>
      </div>
    </div>
  );

  if (state === STATES.PREPARING) {
    return <LoadingSpinner size="lg" text={statusMessage} />;
  }

  if (state === STATES.ACTIVE) {
    return renderActive();
  }

  if (state === STATES.COMPLETE) {
    return renderComplete();
  }

  return renderSetup();
}
