import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Mic,
  MicOff,
  Volume2,
  Sparkles,
  ArrowRight,
  RotateCcw,
  Clock,
  History,
  CheckCircle2,
  XCircle,
  HelpCircle,
  TrendingUp,
  FileText,
  Compass,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { hrAPI } from '../api';
import Card, { CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';

const STATES = {
  SETUP: 'setup',
  ACTIVE: 'active',
  COMPLETE: 'complete',
};

const ROLE_PRESETS = [
  'Full Stack Engineer',
  'Frontend Engineer',
  'Backend Engineer',
  'Software Engineer',
  'Product Manager',
  'Data Analyst',
];

const COMPETENCY_OPTIONS = [
  { id: 'comprehensive', label: 'Comprehensive (All Competencies)' },
  { id: 'behavioral', label: 'Problem Solving & Adaptability' },
  { id: 'conflict', label: 'Conflict Resolution & Teamwork' },
  { id: 'leadership', label: 'Leadership & Technical Ownership' },
];

export default function HrSimulatorPage() {
  const navigate = useNavigate();

  // Navigation & Session State
  const [activeTab, setActiveTab] = useState('new_session'); // 'new_session' | 'history'
  const [state, setState] = useState(STATES.SETUP);
  const [loading, setLoading] = useState(false);

  // Setup Form State
  const [role, setRole] = useState('Full Stack Engineer');
  const [difficulty, setDifficulty] = useState('intermediate');
  const [category, setCategory] = useState('comprehensive');
  const [questionCount, setQuestionCount] = useState(3);
  const [useResume, setUseResume] = useState(true);

  // Active Session State
  const [sessionId, setSessionId] = useState('');
  const [sessionData, setSessionData] = useState(null);
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [answerText, setAnswerText] = useState('');
  const [transcript, setTranscript] = useState([]);
  const [lastEvaluation, setLastEvaluation] = useState(null);
  const [isAwaitingFollowUp, setIsAwaitingFollowUp] = useState(false);
  const [summary, setSummary] = useState(null);

  // Timer & Speech Recognition State
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef(null);

  // Session History State
  const [historyList, setHistoryList] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const fetchHistory = async () => {
    setLoadingHistory(true);
    try {
      const res = await hrAPI.getHistory({ limit: 15 });
      const rawList = res.data?.data || [];
      const normalized = rawList.map((item, idx) => ({
        ...item,
        sessionId: item.sessionId || item._id || item.id || `hr-session-${idx}`,
        id: item.sessionId || item._id || item.id || `hr-session-${idx}`,
      }));
      setHistoryList(normalized);
    } catch {
      toast.error('Unable to load session history');
    } finally {
      setLoadingHistory(false);
    }
  };

  // Cleanup speech synthesis & recognition on unmount
  useEffect(() => {
    return () => {
      window.speechSynthesis?.cancel();
      if (recognitionRef.current) {
        recognitionRef.current.stop?.();
      }
    };
  }, []);

  // Timer interval for active session
  useEffect(() => {
    if (state !== STATES.ACTIVE) return;
    const interval = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [state]);

  const speakText = (text) => {
    if (!window?.speechSynthesis || !text) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    window.speechSynthesis.speak(utterance);
  };

  const handleStartListening = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition || null;
    if (!SpeechRecognition) {
      toast.error('Voice recognition is not supported in this browser. Please type your response.');
      return;
    }

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onresult = (event) => {
        const text = Array.from(event.results)
          .map((r) => r[0].transcript)
          .join(' ');
        setAnswerText(text);
      };

      recognition.onerror = (e) => {
        if (e.error !== 'no-speech') {
          toast.error(`Voice capture error: ${e.error}`);
        }
        setListening(false);
      };

      recognition.onend = () => setListening(false);

      recognition.start();
      setListening(true);
      toast.success('Listening... speak your STAR response naturally.');
    } catch {
      toast.error('Failed to initialize microphone');
      setListening(false);
    }
  };

  // Launch dynamic session
  const handleCreateAndStartSession = async () => {
    if (!role.trim()) {
      toast.error('Please enter or select a target role');
      return;
    }

    setLoading(true);
    try {
      const createRes = await hrAPI.createSession({
        role: role.trim(),
        difficulty,
        category,
        questionCount: Number(questionCount),
        useResume,
      });

      const sData = createRes.data?.data;
      const validSessionId = sData?.sessionId || sData?.id || sData?._id;
      if (!validSessionId) {
        throw new Error('Failed to retrieve session identifier from server');
      }
      setSessionId(validSessionId);
      setSessionData(sData);

      // Start immediately
      const startRes = await hrAPI.startSession(validSessionId);
      const activeQ = startRes.data?.data?.currentQuestion;

      setCurrentQuestion(activeQ);
      setTranscript([
        {
          id: `sys-${Date.now()}`,
          speaker: 'system',
          text: `AI HR Simulator ready for ${role}. Questions evaluate Situation, Task, Action, and Result (STAR).`,
        },
        {
          id: `q-1-${Date.now()}`,
          speaker: 'interviewer',
          text: activeQ?.questionText,
        },
      ]);

      setState(STATES.ACTIVE);
      setElapsedSeconds(0);
      setLastEvaluation(null);
      setIsAwaitingFollowUp(false);
      toast.success('Interview session started! Listen or read the first question.');

      // Automatically speak the first question
      speakText(activeQ.questionText);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to start HR interview session');
    } finally {
      setLoading(false);
    }
  };

  // Submit answer
  const handleSubmitAnswer = async () => {
    if (!answerText.trim() || answerText.trim().length < 5) {
      toast.error('Please provide a substantive answer (at least 5 characters).');
      return;
    }

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
    }

    setLoading(true);
    try {
      const res = await hrAPI.submitAnswer(sessionId, {
        answerText: answerText.trim(),
        inputMethod: listening ? 'voice' : 'text',
      });

      const data = res.data?.data;
      const evaluation = data.evaluation;
      setLastEvaluation(evaluation);

      // Add candidate answer to transcript
      setTranscript((prev) => [
        ...prev,
        {
          id: `ans-${prev.length}-${Date.now()}`,
          speaker: 'candidate',
          text: answerText.trim(),
          isFollowUp: Boolean(isAwaitingFollowUp),
          evaluation,
        },
      ]);
      setAnswerText('');

      // Check if AI generated an adaptive follow-up
      if (data.needsFollowUp && data.followUpQuestion) {
        setIsAwaitingFollowUp(true);
        setCurrentQuestion({
          questionNumber: currentQuestion?.questionNumber,
          questionText: data.followUpQuestion,
          category: currentQuestion?.category,
          isFollowUp: true,
        });

        setTranscript((prev) => [
          ...prev,
          {
            id: `fu-${prev.length}-${Date.now()}`,
            speaker: 'interviewer',
            text: data.followUpQuestion,
            isFollowUp: true,
          },
        ]);

        speakText(data.followUpQuestion);
        toast('Adaptive Follow-up: Please address the missing STAR detail.', {
          icon: '💡',
        });
      } else if (data.isComplete) {
        // Automatically complete and generate scorecard
        await handleCompleteSession();
      } else if (data.nextQuestion) {
        // Advance to next core question
        setIsAwaitingFollowUp(false);
        setCurrentQuestion(data.nextQuestion);

        setTranscript((prev) => [
          ...prev,
          {
            id: `q-${data.nextQuestion?.questionNumber || prev.length}-${Date.now()}`,
            speaker: 'interviewer',
            text: data.nextQuestion.questionText,
          },
        ]);

        speakText(data.nextQuestion.questionText);
        toast.success('Great job! Moving to the next question.');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit answer');
    } finally {
      setLoading(false);
    }
  };

  // Finalize interview session
  const handleCompleteSession = async () => {
    setLoading(true);
    try {
      const res = await hrAPI.completeSession(sessionId);
      setSummary(res.data?.data?.summary);
      setState(STATES.COMPLETE);
      toast.success('Interview completed! Behavioral scorecard generated.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to complete interview session');
    } finally {
      setLoading(false);
    }
  };

  const formatTimer = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // ==========================================
  // RENDER: SETUP VIEW
  // ==========================================
  const renderSetup = () => (
    <div className="max-w-6xl mx-auto space-y-8 animate-fade-in pb-16">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-surface-200 dark:border-surface-800 pb-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Badge variant="primary" size="sm">
              Phase 5
            </Badge>
            <Badge variant="success" size="sm">
              STAR Method Active
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-surface-900 dark:text-white tracking-tight">
            AI HR Behavioral Interview Simulator
          </h1>
          <p className="text-sm text-surface-500 dark:text-surface-400 mt-1 max-w-2xl">
            Rehearse real behavioral and situational interviews with dynamic Gemini AI questions,
            adaptive follow-ups, and live STAR scoring (Situation, Task, Action, Result).
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex bg-surface-100 dark:bg-surface-800 p-1 rounded-xl self-start">
          <button
            onClick={() => setActiveTab('new_session')}
            className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-all ${
              activeTab === 'new_session'
                ? 'bg-white dark:bg-surface-900 text-surface-900 dark:text-white shadow-sm'
                : 'text-surface-600 dark:text-surface-400 hover:text-surface-900'
            }`}
          >
            New Practice Session
          </button>
          <button
            onClick={() => {
              setActiveTab('history');
              fetchHistory();
            }}
            className={`flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-all ${
              activeTab === 'history'
                ? 'bg-white dark:bg-surface-900 text-surface-900 dark:text-white shadow-sm'
                : 'text-surface-600 dark:text-surface-400 hover:text-surface-900'
            }`}
          >
            <History className="w-3.5 h-3.5" /> Past Scorecards
          </button>
        </div>
      </div>

      {/* Tab 1: New Practice Session Form */}
      {activeTab === 'new_session' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Session Configuration</CardTitle>
                <CardDescription>
                  Configure your interview simulation parameters. AI questions are dynamically
                  tailored to your target role and experience level.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Target Role */}
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-surface-500 dark:text-surface-400 mb-2">
                    Target Role
                  </label>
                  <input
                    type="text"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    placeholder="e.g. Full Stack Engineer, Product Manager"
                    className="w-full px-4 py-2.5 rounded-lg border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-surface-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                  {/* Preset Pills */}
                  <div className="flex flex-wrap gap-2 mt-2">
                    {ROLE_PRESETS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setRole(p)}
                        className={`text-xs px-2.5 py-1 rounded-md transition-colors ${
                          role === p
                            ? 'bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300 font-semibold'
                            : 'bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-400 hover:bg-surface-200 dark:hover:bg-surface-700'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Difficulty & Question Count */}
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
                      Interview Length
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {[3, 4, 5].map((count) => (
                        <button
                          key={count}
                          type="button"
                          onClick={() => setQuestionCount(count)}
                          className={`py-2 text-xs font-medium rounded-lg border transition-all ${
                            questionCount === count
                              ? 'border-primary-500 bg-primary-50 dark:bg-primary-950/40 text-primary-700 dark:text-primary-300 font-semibold shadow-xs'
                              : 'border-surface-200 dark:border-surface-700 text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800'
                          }`}
                        >
                          {count} Questions
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Competency Focus */}
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-surface-500 dark:text-surface-400 mb-2">
                    Competency Focus
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-lg border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-surface-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  >
                    {COMPETENCY_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Resume Context Integration Checkbox */}
                <div className="flex items-start gap-3 p-4 rounded-xl border border-surface-200 dark:border-surface-800 bg-surface-50 dark:bg-surface-900/50">
                  <input
                    type="checkbox"
                    id="useResumeCheck"
                    checked={useResume}
                    onChange={(e) => setUseResume(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded border-surface-300 text-primary-600 focus:ring-primary-500 cursor-pointer"
                  />
                  <div>
                    <label
                      htmlFor="useResumeCheck"
                      className="text-sm font-semibold text-surface-900 dark:text-white cursor-pointer"
                    >
                      Contextualize with my Uploaded Resume
                    </label>
                    <p className="text-xs text-surface-500 dark:text-surface-400 mt-0.5">
                      The AI will ground scenario questions in your real projects and technical skills.
                    </p>
                  </div>
                </div>

                {/* Launch Button */}
                <Button
                  onClick={handleCreateAndStartSession}
                  disabled={loading}
                  size="lg"
                  className="w-full justify-center"
                >
                  {loading ? (
                    'Generating Dynamic AI Questions...'
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 mr-2" /> Launch HR Interview Simulation
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          </div>

          {/* Right Guide Column */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">The STAR Evaluation Rubric</CardTitle>
                <CardDescription>
                  Your responses are evaluated turn-by-turn against these 4 pillars:
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="p-3 rounded-lg bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700">
                  <div className="flex items-center gap-2 font-semibold text-xs text-surface-900 dark:text-white">
                    <span className="w-5 h-5 rounded-full bg-primary-100 dark:bg-primary-900/60 text-primary-700 dark:text-primary-300 flex items-center justify-center text-xs">
                      S
                    </span>
                    Situation (20%)
                  </div>
                  <p className="text-xs text-surface-500 dark:text-surface-400 mt-1 pl-7">
                    Set the scene, background, and specific challenge in 1–2 clear sentences.
                  </p>
                </div>

                <div className="p-3 rounded-lg bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700">
                  <div className="flex items-center gap-2 font-semibold text-xs text-surface-900 dark:text-white">
                    <span className="w-5 h-5 rounded-full bg-primary-100 dark:bg-primary-900/60 text-primary-700 dark:text-primary-300 flex items-center justify-center text-xs">
                      T
                    </span>
                    Task (10%)
                  </div>
                  <p className="text-xs text-surface-500 dark:text-surface-400 mt-1 pl-7">
                    State your exact role, assignment, and the goal you had to achieve.
                  </p>
                </div>

                <div className="p-3 rounded-lg bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700">
                  <div className="flex items-center gap-2 font-semibold text-xs text-surface-900 dark:text-white">
                    <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center text-xs">
                      A
                    </span>
                    Action (50%)
                  </div>
                  <p className="text-xs text-surface-500 dark:text-surface-400 mt-1 pl-7">
                    Describe concrete steps YOU personally took using active verbs (&ldquo;I analyzed&rdquo;, &ldquo;I implemented&rdquo;).
                  </p>
                </div>

                <div className="p-3 rounded-lg bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700">
                  <div className="flex items-center gap-2 font-semibold text-xs text-surface-900 dark:text-white">
                    <span className="w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 flex items-center justify-center text-xs">
                      R
                    </span>
                    Result (20%)
                  </div>
                  <p className="text-xs text-surface-500 dark:text-surface-400 mt-1 pl-7">
                    Conclude with measurable outcomes, percentages, metrics, or core lessons learned.
                  </p>
                </div>

                <div className="pt-2 border-t border-surface-200 dark:border-surface-800">
                  <p className="text-xs text-amber-600 dark:text-amber-400 flex items-center gap-1.5 font-medium">
                    <HelpCircle className="w-4 h-4 shrink-0" /> Adaptive Follow-up Engine
                  </p>
                  <p className="text-xs text-surface-500 dark:text-surface-400 mt-1">
                    If your answer is missing Action or Result details, the AI interviewer will automatically ask a probing follow-up.
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Tab 2: Past Sessions History */}
      {activeTab === 'history' && (
        <Card>
          <CardHeader>
            <CardTitle>Interview History & Past Behavioral Reports</CardTitle>
            <CardDescription>
              Review your previous practice rounds, track STAR adherence trends, and view detailed coaching summaries.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loadingHistory ? (
              <div className="py-12 text-center text-surface-500 text-sm">
                Loading practice history...
              </div>
            ) : historyList.length === 0 ? (
              <div className="py-12 text-center space-y-3">
                <Compass className="w-10 h-10 mx-auto text-surface-400" />
                <p className="text-sm font-semibold text-surface-700 dark:text-surface-300">
                  No practice sessions recorded yet
                </p>
                <p className="text-xs text-surface-500 max-w-sm mx-auto">
                  Launch a new practice session above to rehearse behavioral questions and generate your first STAR scorecard.
                </p>
                <Button onClick={() => setActiveTab('new_session')} size="sm">
                  Start First Session
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-surface-200 dark:divide-surface-800">
                {historyList.map((s, idx) => {
                  const itemKey = s.sessionId || s.id || s._id || `hr-session-${s.createdAt || idx}`;
                  const validSessionId = s.sessionId || s.id || s._id;
                  return (
                    <div
                      key={itemKey}
                      className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-surface-900 dark:text-white text-sm">
                            {s.role}
                          </span>
                          <Badge
                            variant={s.status === 'completed' ? 'success' : 'neutral'}
                            size="sm"
                          >
                            {s.status}
                          </Badge>
                          <Badge variant="primary" size="sm">
                            {s.difficulty}
                          </Badge>
                        </div>
                        <p className="text-xs text-surface-500 dark:text-surface-400 mt-1">
                          Category: {s.category || 'General'} · Date:{' '}
                          {s.createdAt ? new Date(s.createdAt).toLocaleDateString() : 'Recent'}
                        </p>
                      </div>

                      <div className="flex items-center gap-4">
                        {s.summary?.overallScore && (
                          <div className="text-right">
                            <p className="text-xs text-surface-500">Overall Score</p>
                            <p className="text-lg font-bold text-primary-600 dark:text-primary-400">
                              {s.summary.overallScore}/100
                            </p>
                          </div>
                        )}
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={!validSessionId || loading}
                          onClick={async () => {
                            if (!validSessionId || validSessionId === 'undefined' || validSessionId === 'null') {
                              toast.error('Session identifier is missing or invalid');
                              return;
                            }
                            setLoading(true);
                            try {
                              const detail = await hrAPI.getSession(validSessionId);
                              setSessionId(validSessionId);
                              setSummary(detail.data?.data?.summary);
                              setTranscript(detail.data?.data?.transcript || []);
                              setState(STATES.COMPLETE);
                            } catch {
                              toast.error('Unable to open past session');
                            } finally {
                              setLoading(false);
                            }
                          }}
                        >
                          Inspect Report
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );

  // ==========================================
  // RENDER: ACTIVE INTERVIEW ROOM VIEW
  // ==========================================
  const renderActive = () => (
    <div className="max-w-6xl mx-auto space-y-6 animate-fade-in pb-16">
      {/* Active Room Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 shadow-sm">
        <div className="flex items-center gap-3">
          <Badge variant="primary" dot size="sm">
            Live HR Simulator
          </Badge>
          <span className="text-xs font-semibold text-surface-700 dark:text-surface-300">
            {role} · {difficulty}
          </span>
          <span className="text-xs text-surface-400">|</span>
          <div className="flex items-center gap-1.5 text-xs text-surface-500 dark:text-surface-400">
            <Clock className="w-3.5 h-3.5" />
            <span>{formatTimer(elapsedSeconds)}</span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-surface-500 dark:text-surface-400">
            Question{' '}
            <strong className="text-surface-900 dark:text-white">
              {currentQuestion?.questionNumber || 1}
            </strong>{' '}
            of {sessionData?.totalQuestions || questionCount}
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={handleCompleteSession}
            disabled={loading}
          >
            End & Score Early
          </Button>
        </div>
      </div>

      {/* Adaptive Follow-up Banner */}
      {isAwaitingFollowUp && (
        <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 flex items-start gap-3 animate-fade-in">
          <HelpCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm">
            <p className="font-semibold">Adaptive Follow-Up in Progress</p>
            <p className="mt-0.5 opacity-90">
              The AI interviewer noticed missing concrete actions or measurable results in your initial response. Please answer the probing question below to demonstrate your individual impact.
            </p>
          </div>
        </div>
      )}

      {/* Main Grid: Left Interviewer & Response / Right Feedback & Transcript */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Question Card */}
          <Card>
            <CardHeader className="pb-4">
              <div className="flex items-center justify-between gap-2">
                <Badge variant={isAwaitingFollowUp ? 'warning' : 'primary'} size="sm">
                  {isAwaitingFollowUp ? 'Follow-Up Probe' : currentQuestion?.category || 'Behavioral Scenario'}
                </Badge>
                {currentQuestion?.starFocus && (
                  <span className="text-xs text-surface-500 dark:text-surface-400">
                    Focus: <strong className="text-surface-700 dark:text-surface-300">{currentQuestion.starFocus}</strong>
                  </span>
                )}
              </div>
              <CardTitle className="text-lg sm:text-xl font-bold mt-3 leading-relaxed">
                {currentQuestion?.questionText}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <button
                type="button"
                onClick={() => speakText(currentQuestion?.questionText)}
                className="inline-flex items-center gap-1.5 text-xs text-primary-600 dark:text-primary-400 hover:underline font-medium"
              >
                <Volume2 className="w-4 h-4" /> Listen to Question
              </button>
            </CardContent>
          </Card>

          {/* Response Box */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Your Response</CardTitle>
                <span className="text-xs text-surface-500">
                  {answerText.split(/\s+/).filter(Boolean).length} words
                </span>
              </div>
              <CardDescription>
                Speak naturally or type your answer. Ensure you explain what YOU personally did and what the measurable outcome was.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <textarea
                rows={6}
                value={answerText}
                onChange={(e) => setAnswerText(e.target.value)}
                placeholder="In my previous project at..., the situation was... I personally took action by... As a result, we achieved..."
                className="w-full p-4 rounded-xl border border-surface-200 dark:border-surface-700 bg-surface-50 dark:bg-surface-800/80 text-surface-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition-all font-sans"
              />

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2">
                <Button
                  type="button"
                  variant={listening ? 'danger' : 'secondary'}
                  onClick={handleStartListening}
                  className="sm:w-auto justify-center"
                >
                  {listening ? (
                    <>
                      <MicOff className="w-4 h-4 mr-2 text-red-500 animate-pulse" /> Stop Voice Capture
                    </>
                  ) : (
                    <>
                      <Mic className="w-4 h-4 mr-2" /> Capture Voice (Speech-to-Text)
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  onClick={handleSubmitAnswer}
                  disabled={loading || !answerText.trim()}
                  className="sm:w-auto justify-center"
                >
                  {loading ? (
                    'Evaluating Response...'
                  ) : (
                    <>
                      Submit Answer <ArrowRight className="w-4 h-4 ml-2" />
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Last Turn Feedback Card (visible right after answering) */}
          {lastEvaluation && (
            <Card className="border-primary-200 dark:border-primary-800/60 bg-primary-50/20 dark:bg-primary-950/20 animate-fade-in">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm font-semibold flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-primary-500" /> Previous Turn STAR Feedback
                  </CardTitle>
                  <Badge variant="primary" size="md">
                    Turn Score: {lastEvaluation.score}/10
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* 4 Pillars Status */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { key: 'situation', label: 'Situation', val: lastEvaluation.starEvaluation?.situation },
                    { key: 'task', label: 'Task', val: lastEvaluation.starEvaluation?.task },
                    { key: 'action', label: 'Action', val: lastEvaluation.starEvaluation?.action },
                    { key: 'result', label: 'Result', val: lastEvaluation.starEvaluation?.result },
                  ].map((p) => (
                    <div
                      key={p.key}
                      className={`p-2.5 rounded-lg border text-xs ${
                        p.val?.present
                          ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                          : 'border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-semibold">
                        {p.val?.present ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <XCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        )}
                        <span>{p.label}</span>
                      </div>
                      <p className="mt-1 text-[11px] opacity-90 line-clamp-2">
                        {p.val?.feedback || (p.val?.present ? 'Covered clearly' : 'Needs more detail')}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Coaching Note */}
                <div className="p-3 rounded-lg bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 text-xs text-surface-700 dark:text-surface-300">
                  <p className="font-semibold text-surface-900 dark:text-white mb-1">
                    AI Coach Observation:
                  </p>
                  <p>{lastEvaluation.feedback}</p>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Right Column: Live Conversation Transcript */}
        <div className="space-y-6">
          <Card className="h-full flex flex-col">
            <CardHeader className="pb-3 border-b border-surface-200 dark:border-surface-800">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm">Dialogue Transcript</CardTitle>
                <span className="text-xs text-surface-400">{transcript.length} events</span>
              </div>
            </CardHeader>
            <CardContent className="p-4 flex-1 overflow-y-auto max-h-[580px] space-y-3 font-sans">
              {transcript.map((msg, idx) => {
                const msgKey = msg.id || msg._id || `${msg.speaker}-${msg.timestamp || idx}-${(msg.text || '').slice(0, 15)}`;
                const isCandidate = msg.speaker === 'candidate';
                const isSystem = msg.speaker === 'system';

                if (isSystem) {
                  return (
                    <div
                      key={msgKey}
                      className="text-[11px] text-center text-surface-500 py-1 italic border-b border-surface-100 dark:border-surface-800"
                    >
                      {msg.text}
                    </div>
                  );
                }

                return (
                  <div
                    key={msgKey}
                    className={`p-3 rounded-xl text-xs space-y-1 ${
                      isCandidate
                        ? 'bg-primary-50 dark:bg-primary-950/40 border border-primary-200 dark:border-primary-800 ml-4'
                        : 'bg-surface-100 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 mr-4'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] uppercase font-bold tracking-wider">
                      <span
                        className={
                          isCandidate
                            ? 'text-primary-700 dark:text-primary-300'
                            : 'text-surface-700 dark:text-surface-300'
                        }
                      >
                        {isCandidate ? 'You (Candidate)' : 'AI Interviewer'}
                      </span>
                      {msg.isFollowUp && (
                        <Badge variant="warning" size="sm">
                          Follow-up
                        </Badge>
                      )}
                    </div>
                    <p className="text-surface-800 dark:text-surface-200 leading-relaxed whitespace-pre-wrap">
                      {msg.text}
                    </p>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );

  // ==========================================
  // RENDER: FINAL BEHAVIORAL SCORECARD VIEW
  // ==========================================
  const renderComplete = () => {
    const starAdh = summary?.starAdherence || {
      situation: 75,
      task: 70,
      action: 70,
      result: 65,
      overallStarScore: 70,
    };
    const compScores = summary?.competencyScores || {
      leadership: 70,
      teamwork: 80,
      problemSolving: 75,
      communication: 80,
      adaptability: 75,
      conflictResolution: 72,
    };
    const overall = summary?.overallScore || 72;

    const getScoreBadge = (score) => {
      if (score >= 80) return { label: 'Offer Ready', variant: 'success' };
      if (score >= 65) return { label: 'Competitive Candidate', variant: 'primary' };
      return { label: 'Needs Structured Practice', variant: 'warning' };
    };
    const badgeInfo = getScoreBadge(overall);

    return (
      <div className="max-w-5xl mx-auto space-y-8 animate-fade-in pb-20">
        {/* Header Banner */}
        <div className="p-8 rounded-2xl border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 shadow-sm text-center relative overflow-hidden">
          <div className="inline-flex items-center gap-2 mb-3">
            <Badge variant={badgeInfo.variant} size="md">
              {badgeInfo.label}
            </Badge>
            <span className="text-xs text-surface-500">· {role} Behavioral Round</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-surface-900 dark:text-white tracking-tight">
            Behavioral Interview Assessment
          </h1>
          <p className="text-sm text-surface-500 dark:text-surface-400 mt-2 max-w-xl mx-auto">
            {summary?.overallSummary ||
              'Interview complete. Your behavioral performance has been evaluated across the STAR rubric and core competencies.'}
          </p>

          <div className="mt-8 flex justify-center items-baseline gap-2">
            <span className="text-6xl font-black text-primary-600 dark:text-primary-400">
              {overall}
            </span>
            <span className="text-xl text-surface-400 font-semibold">/ 100</span>
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button
              onClick={() => {
                setState(STATES.SETUP);
                setActiveTab('new_session');
                setElapsedSeconds(0);
              }}
            >
              <RotateCcw className="w-4 h-4 mr-2" /> Start Another Session
            </Button>
            <Button
              variant="outline"
              onClick={() => navigate('/dashboard')}
            >
              Return to Dashboard
            </Button>
          </div>
        </div>

        {/* STAR Method Adherence Card */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>STAR Method Adherence</CardTitle>
                <CardDescription>
                  Evaluates how consistently you included each element of the STAR framework across all answers.
                </CardDescription>
              </div>
              <Badge variant="primary" size="md">
                Overall STAR: {starAdh.overallStarScore}%
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Situation (S)', score: starAdh.situation, desc: 'Context & Background' },
              { label: 'Task (T)', score: starAdh.task, desc: 'Objective & Ownership' },
              { label: 'Action (A)', score: starAdh.action, desc: 'Personal Initiative' },
              { label: 'Result (R)', score: starAdh.result, desc: 'Measurable Outcomes' },
            ].map((col) => (
              <div
                key={col.label}
                className="p-4 rounded-xl border border-surface-200 dark:border-surface-800 bg-surface-50 dark:bg-surface-800/40"
              >
                <p className="text-xs font-semibold text-surface-600 dark:text-surface-400 uppercase tracking-wider">
                  {col.label}
                </p>
                <p className="text-2xl font-bold text-surface-900 dark:text-white mt-1">
                  {col.score}%
                </p>
                <div className="w-full h-1.5 bg-surface-200 dark:bg-surface-700 rounded-full mt-2 overflow-hidden">
                  <div
                    className="h-full bg-primary-600 rounded-full transition-all duration-500"
                    style={{ width: `${col.score}%` }}
                  />
                </div>
                <p className="text-[11px] text-surface-500 dark:text-surface-400 mt-2">
                  {col.desc}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* 6-Dimension Competency Ratings */}
        <Card>
          <CardHeader>
            <CardTitle>Core Behavioral Competencies</CardTitle>
            <CardDescription>
              Performance breakdown across key technical and interpersonal dimensions.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[
              { label: 'Problem Solving & Critical Thinking', score: compScores.problemSolving },
              { label: 'Team Collaboration & Empathy', score: compScores.teamwork },
              { label: 'Leadership & Technical Ownership', score: compScores.leadership },
              { label: 'Communication & Verbal Clarity', score: compScores.communication },
              { label: 'Adaptability & Resilience', score: compScores.adaptability },
              { label: 'Conflict Resolution & Alignment', score: compScores.conflictResolution },
            ].map((comp) => (
              <div key={comp.label} className="space-y-1.5">
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-surface-800 dark:text-surface-200">{comp.label}</span>
                  <span className="font-bold text-surface-900 dark:text-white">{comp.score}/100</span>
                </div>
                <div className="w-full h-2 bg-surface-100 dark:bg-surface-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 rounded-full transition-all duration-500"
                    style={{ width: `${comp.score}%` }}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Qualitative Strengths & Recommendations */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Strengths */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-5 h-5" /> Top Strengths Observed
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-3">
                {summary?.strengths?.map((str, idx) => (
                  <li key={`str-${idx}-${str.slice(0, 20)}`} className="flex items-start gap-2.5 text-xs text-surface-700 dark:text-surface-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0 mt-1.5" />
                    <span>{str}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          {/* Actionable Recommendations */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2 text-primary-700 dark:text-primary-400">
                <TrendingUp className="w-5 h-5" /> High-Impact Coaching Tips
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-3">
                {summary?.recommendations?.map((rec, idx) => (
                  <li key={`rec-${idx}-${rec.slice(0, 20)}`} className="flex items-start gap-2.5 text-xs text-surface-700 dark:text-surface-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-primary-500 shrink-0 mt-1.5" />
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>

        {/* Complete Transcript Accordion / Review */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <FileText className="w-4 h-4 text-surface-500" /> Full Session Transcript
            </CardTitle>
            <CardDescription>
              Review all questions, your submitted responses, and adaptive follow-up interactions.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 max-h-[400px] overflow-y-auto">
            {transcript.map((item, idx) => {
              const itemKey = item.id || item._id || `${item.speaker}-${item.timestamp || idx}-${(item.text || '').slice(0, 15)}`;
              return (
                <div
                  key={itemKey}
                  className={`p-3.5 rounded-xl text-xs space-y-1 ${
                  item.speaker === 'candidate'
                    ? 'bg-primary-50 dark:bg-primary-950/40 border border-primary-200 dark:border-primary-800'
                    : item.speaker === 'interviewer'
                    ? 'bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700'
                    : 'bg-surface-100 dark:bg-surface-800/40 text-surface-500 text-center italic'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] uppercase font-bold tracking-wider">
                  <span
                    className={
                      item.speaker === 'candidate'
                        ? 'text-primary-700 dark:text-primary-300'
                        : item.speaker === 'interviewer'
                        ? 'text-surface-700 dark:text-surface-300'
                        : 'text-surface-500'
                    }
                  >
                    {item.speaker === 'candidate' ? 'Candidate' : item.speaker === 'interviewer' ? 'Interviewer' : 'System'}
                  </span>
                  {item.metadata?.evaluation && (
                    <span className="text-primary-600 dark:text-primary-400 font-semibold">
                      Score: {item.metadata.evaluation.score}/10
                    </span>
                  )}
                </div>
                <p className="text-surface-800 dark:text-surface-200 leading-relaxed whitespace-pre-wrap">
                  {item.text}
                </p>
              </div>
            );
          })}
          </CardContent>
        </Card>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-surface-50 dark:bg-surface-950 p-4 sm:p-6 lg:p-8">
      {state === STATES.SETUP && renderSetup()}
      {state === STATES.ACTIVE && renderActive()}
      {state === STATES.COMPLETE && renderComplete()}
    </div>
  );
}
