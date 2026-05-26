import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { interviewAPI } from '../api';
import { INTERVIEW_CATEGORIES, DIFFICULTY_LEVELS, getScoreColor } from '../utils/constants';
import LoadingSpinner from '../components/common/LoadingSpinner';
import toast from 'react-hot-toast';
import { HiOutlineArrowRight, HiOutlineCheck, HiOutlineLightningBolt } from 'react-icons/hi';

const STATES = { SETUP: 'setup', LOADING: 'loading', ACTIVE: 'active', EVALUATING: 'evaluating', RESULT: 'result', COMPLETE: 'complete' };

export default function InterviewPage() {
  const navigate = useNavigate();
  const [state, setState] = useState(STATES.SETUP);
  const [setup, setSetup] = useState({ category: '', role: '', difficulty: 'beginner', totalQuestions: 5 });
  const [interview, setInterview] = useState(null);
  const [question, setQuestion] = useState(null);
  const [answer, setAnswer] = useState('');
  const [evaluation, setEvaluation] = useState(null);
  const [report, setReport] = useState(null);

  const handleStart = async () => {
    if (!setup.category || !setup.role) return toast.error('Select category and enter role');
    setState(STATES.LOADING);
    try {
      const res = await interviewAPI.start(setup);
      setInterview(res.data.data.interview);
      setQuestion(res.data.data.currentQuestion);
      setState(STATES.ACTIVE);
    } catch (err) { toast.error(err.response?.data?.message||'Failed to start'); setState(STATES.SETUP); }
  };

  const handleSubmit = async () => {
    if (!answer.trim()) return toast.error('Please write your answer');
    setState(STATES.EVALUATING);
    try {
      const res = await interviewAPI.submitAnswer(interview._id, { answerText: answer });
      setEvaluation(res.data.data);
      setState(STATES.RESULT);
    } catch (err) { toast.error(err.response?.data?.message||'Failed to submit'); setState(STATES.ACTIVE); }
  };

  const handleNext = () => {
    if (evaluation.isLastQuestion) { handleComplete(); return; }
    setQuestion(evaluation.nextQuestion);
    setAnswer('');
    setEvaluation(null);
    setState(STATES.ACTIVE);
  };

  const handleComplete = async () => {
    setState(STATES.LOADING);
    try {
      const res = await interviewAPI.complete(interview._id);
      setReport(res.data.data.report);
      setState(STATES.COMPLETE);
    } catch (err) { toast.error('Failed to complete'); setState(STATES.RESULT); }
  };

  // ── SETUP ──
  if (state === STATES.SETUP) return (
    <div className="page-container animate-fade-in">
      <div className="max-w-2xl mx-auto">
        <h1 className="text-3xl font-display font-bold text-white mb-2">Start Interview</h1>
        <p className="text-surface-400 mb-8">Configure your practice session</p>
        <div className="glass-card p-8 space-y-6">
          <div>
            <label className="block text-sm font-medium text-surface-300 mb-2">Category</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {INTERVIEW_CATEGORIES.map(c=>(
                <button key={c} onClick={()=>setSetup({...setup,category:c})} className={`px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${setup.category===c?'bg-primary-600/30 text-primary-300 border border-primary-500/40':'bg-surface-800/50 text-surface-400 border border-surface-700/50 hover:border-surface-600'}`}>{c}</button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-surface-300 mb-1.5">Target Role</label>
            <input className="input-field" placeholder="e.g. Frontend Developer" value={setup.role} onChange={e=>setSetup({...setup,role:e.target.value})}/>
          </div>
          <div>
            <label className="block text-sm font-medium text-surface-300 mb-2">Difficulty</label>
            <div className="flex gap-3">
              {DIFFICULTY_LEVELS.map(d=>(
                <button key={d.value} onClick={()=>setSetup({...setup,difficulty:d.value})} className={`flex-1 py-2.5 rounded-xl text-sm font-medium transition-all ${setup.difficulty===d.value?`${d.bg} ${d.color} border border-current/30`:'bg-surface-800/50 text-surface-400 border border-surface-700/50'}`}>{d.label}</button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-surface-300 mb-1.5">Questions: {setup.totalQuestions}</label>
            <input type="range" min="3" max="10" value={setup.totalQuestions} onChange={e=>setSetup({...setup,totalQuestions:+e.target.value})} className="w-full accent-primary-500"/>
          </div>
          <button onClick={handleStart} className="btn-primary w-full py-3 text-base flex items-center justify-center gap-2">
            <HiOutlineLightningBolt/> Start Interview
          </button>
        </div>
      </div>
    </div>
  );

  // ── LOADING ──
  if (state === STATES.LOADING) return <LoadingSpinner size="lg" text="Preparing your interview..."/>;

  // ── ACTIVE ──
  if (state === STATES.ACTIVE) return (
    <div className="page-container animate-fade-in">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div className="badge-primary">Q{question.questionNumber}/{question.totalQuestions}</div>
          <span className="text-sm text-surface-400">{interview.category} · {interview.difficulty}</span>
        </div>
        <div className="glass-card p-8 mb-6">
          <p className="text-xl font-display font-semibold text-white leading-relaxed">{question.questionText}</p>
        </div>
        <div className="glass-card p-6">
          <label className="block text-sm font-medium text-surface-300 mb-2">Your Answer</label>
          <textarea className="input-field min-h-[180px] resize-y" placeholder="Type your answer here..." value={answer} onChange={e=>setAnswer(e.target.value)}/>
          <div className="flex justify-between items-center mt-4">
            <span className="text-xs text-surface-500">{answer.trim().split(/\s+/).filter(Boolean).length} words</span>
            <button onClick={handleSubmit} className="btn-primary flex items-center gap-2"><HiOutlineCheck/> Submit Answer</button>
          </div>
        </div>
      </div>
    </div>
  );

  // ── EVALUATING ──
  if (state === STATES.EVALUATING) return <LoadingSpinner size="lg" text="AI is evaluating your answer..."/>;

  // ── RESULT ──
  if (state === STATES.RESULT) return (
    <div className="page-container animate-fade-in">
      <div className="max-w-3xl mx-auto">
        <div className="glass-card p-8 mb-6">
          <div className="flex items-center gap-4 mb-6">
            <div className={`text-4xl font-display font-bold ${getScoreColor(evaluation.evaluation.score)}`}>{evaluation.evaluation.score}/10</div>
            <div><p className="font-semibold text-white">Question {evaluation.questionNumber}</p><p className="text-sm text-surface-400">of {evaluation.totalQuestions}</p></div>
          </div>
          <p className="text-surface-300 mb-4">{evaluation.evaluation.feedback}</p>
          <div className="grid sm:grid-cols-3 gap-3 mb-4">
            {['relevance','clarity','completeness'].map(k=>(
              <div key={k} className="bg-surface-800/50 rounded-xl p-3 text-center">
                <p className="text-xs text-surface-400 capitalize mb-1">{k}</p>
                <p className={`text-lg font-bold ${getScoreColor(evaluation.evaluation[k])}`}>{evaluation.evaluation[k]}/10</p>
              </div>
            ))}
          </div>
          {evaluation.evaluation.suggestions?.length>0 && (
            <div>
              <p className="text-sm font-medium text-surface-300 mb-2">Suggestions:</p>
              <ul className="space-y-1">{evaluation.evaluation.suggestions.map((s,i)=><li key={i} className="text-sm text-surface-400 flex gap-2"><span className="text-primary-400">•</span>{s}</li>)}</ul>
            </div>
          )}
        </div>
        <button onClick={handleNext} className="btn-primary w-full py-3 text-base flex items-center justify-center gap-2">
          {evaluation.isLastQuestion?'Complete Interview':'Next Question'} <HiOutlineArrowRight/>
        </button>
      </div>
    </div>
  );

  // ── COMPLETE ──
  if (state === STATES.COMPLETE && report) return (
    <div className="page-container animate-fade-in">
      <div className="max-w-3xl mx-auto text-center">
        <div className="text-5xl mb-4">🎉</div>
        <h1 className="text-3xl font-display font-bold text-white mb-2">Interview Complete!</h1>
        <div className={`text-5xl font-display font-bold ${getScoreColor(report.scores?.overall)} mb-6`}>{report.scores?.overall}/10</div>
        <div className="glass-card p-6 text-left mb-6">
          <p className="text-surface-300">{report.overallFeedback}</p>
        </div>
        <div className="grid sm:grid-cols-2 gap-4 mb-6">
          {report.strengths?.length>0&&<div className="glass-card p-5 text-left"><h3 className="font-semibold text-emerald-400 mb-2">✅ Strengths</h3><ul className="space-y-1">{report.strengths.map((s,i)=><li key={i} className="text-sm text-surface-300">{s}</li>)}</ul></div>}
          {report.weaknesses?.length>0&&<div className="glass-card p-5 text-left"><h3 className="font-semibold text-amber-400 mb-2">⚠️ Areas to Improve</h3><ul className="space-y-1">{report.weaknesses.map((w,i)=><li key={i} className="text-sm text-surface-300">{w}</li>)}</ul></div>}
        </div>
        <div className="flex gap-4 justify-center">
          <button onClick={()=>{setState(STATES.SETUP);setInterview(null);setReport(null);}} className="btn-primary">Practice Again</button>
          <button onClick={()=>navigate('/dashboard')} className="btn-secondary">Dashboard</button>
        </div>
      </div>
    </div>
  );

  return null;
}
