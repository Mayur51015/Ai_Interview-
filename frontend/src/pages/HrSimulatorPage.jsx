import { useEffect, useRef, useState } from 'react';
import { hrAPI } from '../api';
import LoadingSpinner from '../components/common/LoadingSpinner';
import toast from 'react-hot-toast';
import { HiOutlineMicrophone, HiOutlineSparkles, HiOutlineArrowRight, HiOutlineChatAlt2 } from 'react-icons/hi';

const STATES = {
  SETUP: 'setup',
  READY: 'ready',
  ACTIVE: 'active',
  COMPLETE: 'complete',
};

const getSpeechRecognition = () => {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
};

const speakText = (text) => {
  if (!window?.speechSynthesis) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'en-US';
  utterance.rate = 1;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
};

export default function HrSimulatorPage() {
  const [state, setState] = useState(STATES.SETUP);
  const [role, setRole] = useState('Software Engineer');
  const [difficulty, setDifficulty] = useState('beginner');
  const [sessionId, setSessionId] = useState('');
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [answerText, setAnswerText] = useState('');
  const [transcript, setTranscript] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef(null);

  useEffect(() => {
    return () => {
      window.speechSynthesis?.cancel();
      if (recognitionRef.current) recognitionRef.current.stop?.();
    };
  }, []);

  const handleCreateSession = async () => {
    if (!role.trim()) {
      toast.error('Please enter a target role');
      return;
    }
    setLoading(true);
    try {
      const response = await hrAPI.createSession({ role, difficulty });
      const session = response.data.data;
      setSessionId(session.sessionId);
      setCurrentQuestion(session.currentQuestion);
      setTranscript([
        { speaker: 'system', text: 'HR coach session created. Start when you are ready.' },
        { speaker: 'interviewer', text: session.currentQuestion.questionText },
      ]);
      setState(STATES.READY);
      toast.success('HR round ready. Start the session to begin.');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to create HR session');
    } finally {
      setLoading(false);
    }
  };

  const handleStart = async () => {
    if (!sessionId) return;
    setLoading(true);
    try {
      const response = await hrAPI.startSession(sessionId);
      setCurrentQuestion(response.data.data.currentQuestion);
      setTranscript((prev) => [...prev, { speaker: 'system', text: 'The AI interviewer started the session.' }]);
      setState(STATES.ACTIVE);
      speakText(response.data.data.currentQuestion.questionText);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to start session');
    } finally {
      setLoading(false);
    }
  };

  const handleStartListening = () => {
    const SpeechRecognition = getSpeechRecognition();
    if (!SpeechRecognition) {
      toast.error('Voice capture is not supported in this browser. Please type instead.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onresult = (event) => {
      const transcriptText = Array.from(event.results)
        .map((result) => result[0].transcript)
        .join(' ');
      setAnswerText(transcriptText);
      setListening(false);
    };

    recognition.onerror = (event) => {
      toast.error('Speech recognition error: ' + event.error);
      setListening(false);
    };

    recognition.onend = () => setListening(false);
    recognition.start();
    setListening(true);
  };

  const handleSubmitAnswer = async () => {
    if (!answerText.trim()) {
      toast.error('Please answer the question before submitting.');
      return;
    }

    setLoading(true);
    try {
      const response = await hrAPI.submitAnswer(sessionId, { answerText, inputMethod: 'voice' });
      const result = response.data.data;
      setTranscript((prev) => [
        ...prev,
        { speaker: 'candidate', text: answerText },
        ...(result.nextQuestion ? [{ speaker: 'interviewer', text: result.nextQuestion.questionText }] : []),
      ]);
      setAnswerText('');

      if (result.isComplete) {
        const completeResponse = await hrAPI.completeSession(sessionId);
        setSummary(completeResponse.data.data);
        setState(STATES.COMPLETE);
      } else {
        setCurrentQuestion(result.nextQuestion);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Unable to submit your answer');
    } finally {
      setLoading(false);
    }
  };

  const renderSetup = () => (
    <div className="page-container animate-fade-in">
      <div className="max-w-3xl mx-auto">
        <div className="flex flex-col gap-4 mb-8">
          <h1 className="text-3xl font-display font-bold text-white">HR Round Simulator</h1>
          <p className="text-surface-400">Practice HR interview questions with live AI evaluation and transcript generation.</p>
        </div>

        <div className="glass-card p-8 space-y-6">
          <div>
            <label className="block text-sm font-medium text-surface-300 mb-2">Target Role</label>
            <input
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="input-field w-full"
              placeholder="e.g. Software Engineer"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-surface-300 mb-2">Difficulty</label>
            <div className="flex gap-3 flex-wrap">
              {['beginner', 'intermediate', 'advanced'].map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setDifficulty(level)}
                  className={`rounded-2xl px-4 py-2 text-sm ${difficulty === level ? 'bg-primary-500 text-surface-950' : 'bg-surface-800 text-surface-300 hover:bg-surface-700'}`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>
          <button onClick={handleCreateSession} className="btn-primary w-full py-3">Create HR Practice Session</button>
        </div>
      </div>
    </div>
  );

  const renderReady = () => (
    <div className="page-container animate-fade-in">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="glass-card p-8">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <p className="text-sm text-surface-400 uppercase tracking-[0.24em]">Ready to rehearse</p>
              <h2 className="text-2xl font-semibold text-white">HR interview room ready</h2>
            </div>
            <button onClick={handleStart} disabled={loading} className="btn-primary flex items-center gap-2">
              <HiOutlineSparkles className="w-4 h-4" /> Start Session
            </button>
          </div>
          <p className="text-surface-400">Your first HR question is queued and will be asked when you start.</p>
          <div className="mt-6 rounded-3xl border border-surface-800 bg-surface-900/80 p-5">
            <p className="text-sm text-surface-500">Room ID</p>
            <p className="mt-2 text-white font-medium">{sessionId}</p>
          </div>
        </div>
      </div>
    </div>
  );

  const renderActive = () => (
    <div className="page-container animate-fade-in">
      <div className="max-w-5xl mx-auto grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <div className="glass-card p-8 space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-[0.24em] text-surface-500">Question</p>
              <h2 className="text-2xl font-semibold text-white">{currentQuestion?.questionText}</h2>
            </div>
            <div className="text-sm text-surface-400">HR round · {difficulty}</div>
          </div>

          <div>
            <label className="block text-sm font-medium text-surface-300 mb-2">Your answer</label>
            <textarea
              rows={8}
              value={answerText}
              onChange={(e) => setAnswerText(e.target.value)}
              className="input-field w-full"
              placeholder="Type your answer or use voice capture"
            />
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-3 flex-wrap">
              <button onClick={handleStartListening} disabled={listening} className="btn-secondary flex items-center gap-2">
                <HiOutlineMicrophone className="w-4 h-4" /> {listening ? 'Listening…' : 'Capture voice'}
              </button>
              <button onClick={handleSubmitAnswer} disabled={loading} className="btn-primary flex items-center gap-2">
                <HiOutlineArrowRight className="w-4 h-4" /> Submit Answer
              </button>
            </div>
            <p className="text-xs text-surface-500">Speak naturally and structure answers with STAR where possible.</p>
          </div>
        </div>

        <aside className="space-y-6">
          <div className="glass-card p-6">
            <p className="text-sm uppercase tracking-[0.24em] text-surface-500 mb-3">Live transcript</p>
            <div className="space-y-3 max-h-[360px] overflow-y-auto pr-2">
              {transcript.map((item, index) => (
                <div key={index} className="rounded-3xl p-4 bg-surface-950 border border-surface-800">
                  <p className="text-xs uppercase tracking-[0.18em] text-surface-500 mb-1">{item.speaker}</p>
                  <p className="text-sm text-surface-300">{item.text}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card p-6">
            <p className="text-sm uppercase tracking-[0.24em] text-surface-500 mb-3">Session notes</p>
            <ul className="space-y-2 text-sm text-surface-400">
              <li>Use real examples and quantify results.</li>
              <li>Speak clearly and keep responses concise.</li>
              <li>Answer from your experience and show growth mindset.</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );

  const renderComplete = () => (
    <div className="page-container animate-fade-in">
      <div className="max-w-4xl mx-auto">
        <div className="glass-card p-10 text-center">
          <div className="text-6xl mb-4">✅</div>
          <h1 className="text-3xl font-display font-bold text-white mb-3">HR Round Complete</h1>
          <p className="text-surface-400 mb-6">Your AI interviewer finished the session and generated personalized improvement guidance.</p>
          <div className="grid gap-4 sm:grid-cols-2 mb-6">
            <div className="rounded-3xl bg-surface-950 p-5 border border-surface-800">
              <p className="text-sm text-surface-500 mb-2">Confidence</p>
              <p className="text-4xl font-bold text-primary-400">{summary?.overallScore}/10</p>
            </div>
            <div className="rounded-3xl bg-surface-950 p-5 border border-surface-800">
              <p className="text-sm text-surface-500 mb-2">Clarity</p>
              <p className="text-4xl font-bold text-emerald-400">{summary?.clarityScore}/10</p>
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-3 mb-6">
            <div className="rounded-3xl bg-surface-900 p-5">
              <h3 className="text-sm font-semibold text-white mb-3">Strengths</h3>
              <ul className="space-y-2 text-surface-400">
                {summary?.strengths?.length ? summary.strengths.map((item, index) => <li key={index}>• {item}</li>) : <li>No strengths detected yet.</li>}
              </ul>
            </div>
            <div className="rounded-3xl bg-surface-900 p-5">
              <h3 className="text-sm font-semibold text-white mb-3">Opportunities</h3>
              <ul className="space-y-2 text-surface-400">
                {summary?.weaknesses?.length ? summary.weaknesses.map((item, index) => <li key={index}>• {item}</li>) : <li>No improvement areas found.</li>}
              </ul>
            </div>
            <div className="rounded-3xl bg-surface-900 p-5">
              <h3 className="text-sm font-semibold text-white mb-3">Recommendations</h3>
              <ul className="space-y-2 text-surface-400">
                {summary?.recommendations?.length ? summary.recommendations.map((item, index) => <li key={index}>• {item}</li>) : <li>Keep practicing your story.</li>}
              </ul>
            </div>
          </div>
          <button onClick={() => window.location.reload()} className="btn-primary px-8 py-3">Try another session</button>
        </div>
      </div>
    </div>
  );

  if (state === STATES.SETUP) return renderSetup();
  if (state === STATES.READY) return renderReady();
  if (state === STATES.ACTIVE) return renderActive();
  if (state === STATES.COMPLETE) return renderComplete();

  return null;
}
