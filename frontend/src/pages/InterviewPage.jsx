import { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { interviewAPI, interviewConfigAPI } from '../api';
import { INTERVIEW_CATEGORIES, getScoreColor } from '../utils/constants';
import LoadingSpinner from '../components/common/LoadingSpinner';
import EvidenceCitation from '../components/common/EvidenceCitation';
import toast from 'react-hot-toast';
import {
  HiOutlineArrowRight,
  HiOutlineCheck,
  HiOutlineLightningBolt,
  HiOutlinePlay,
  HiOutlineTrash,
  HiOutlineExclamationCircle,
  HiOutlineSparkles,
  HiOutlineShieldCheck,
  HiOutlineInformationCircle,
  HiOutlineChevronDown,
  HiOutlineChevronUp,
  HiOutlineDocumentText,
  HiOutlineLightBulb,
  HiOutlineClock,
  HiOutlineBriefcase,
  HiOutlineAcademicCap,
  HiOutlineX,
} from 'react-icons/hi';

const STATES = { SETUP: 'setup', LOADING: 'loading', ACTIVE: 'active', EVALUATING: 'evaluating', RESULT: 'result', COMPLETE: 'complete' };

const DIFFICULTY_CONFIG = [
  {
    value: 'beginner',
    label: 'Beginner',
    desc: 'Foundational concepts, core syntax & best practices',
    activeBorder: 'border-emerald-500 dark:border-emerald-500 ring-2 ring-emerald-500/20',
    activeBg: 'bg-emerald-50 dark:bg-emerald-950/60',
    activeText: 'text-emerald-900 dark:text-emerald-200',
    dotColor: 'bg-emerald-500',
  },
  {
    value: 'intermediate',
    label: 'Intermediate',
    desc: 'Real-world problem solving, debugging & architectural patterns',
    activeBorder: 'border-amber-500 dark:border-amber-500 ring-2 ring-amber-500/20',
    activeBg: 'bg-amber-50 dark:bg-amber-950/60',
    activeText: 'text-amber-900 dark:text-amber-200',
    dotColor: 'bg-amber-500',
  },
  {
    value: 'advanced',
    label: 'Advanced',
    desc: 'Distributed systems, performance scaling & concurrency edge cases',
    activeBorder: 'border-rose-500 dark:border-rose-500 ring-2 ring-rose-500/20',
    activeBg: 'bg-rose-50 dark:bg-rose-950/60',
    activeText: 'text-rose-900 dark:text-rose-200',
    dotColor: 'bg-rose-500',
  },
];

const POPULAR_ROLES = [
  'Full Stack Developer',
  'Frontend Developer',
  'Backend Systems Engineer',
  'Node.js Engineer',
  'React Developer',
  'DevOps / Cloud Engineer',
];

export default function InterviewPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [state, setState] = useState(STATES.SETUP);
  const [setup, setSetup] = useState({
    category: location.state?.category || '',
    role: location.state?.role || '',
    customQuestion: location.state?.customQuestion || null,
    difficulty: 'beginner',
    totalQuestions: 5,
    configurationId: null,
    interviewType: null,
    competencies: [],
    durationMinutes: 30,
    careerTrack: 'UNSPECIFIED',
    experienceLevel: 'UNSPECIFIED',
  });
  const [roleAwareConfig, setRoleAwareConfig] = useState(null);
  const [selectedTypeObj, setSelectedTypeObj] = useState(null);
  const [showAllTypes, setShowAllTypes] = useState(false);
  const [errors, setErrors] = useState({});
  const [isStarting, setIsStarting] = useState(false);
  const [startError, setStartError] = useState(null);
  const [interview, setInterview] = useState(null);
  const [question, setQuestion] = useState(null);
  const [answer, setAnswer] = useState('');
  const [evaluation, setEvaluation] = useState(null);
  const [report, setReport] = useState(null);
  const [activeSession, setActiveSession] = useState(null);
  const [cancelling, setCancelling] = useState(false);
  const [isRefExpanded, setIsRefExpanded] = useState(false);

  // Check for any existing active session and fetch role-aware recommendations on mount
  useEffect(() => {
    let isMounted = true;
    const initInterviewSetup = async () => {
      try {
        const [activeRes, configRes] = await Promise.allSettled([
          interviewAPI.getActive(),
          interviewConfigAPI.getRecommended(),
        ]);

        if (!isMounted) return;

        if (activeRes.status === 'fulfilled' && activeRes.value?.data?.data?.active) {
          setActiveSession(activeRes.value.data.data.active);
        }

        if (configRes.status === 'fulfilled' && configRes.value?.data?.data) {
          const cfgData = configRes.value.data.data;
          setRoleAwareConfig(cfgData);
          const primary = cfgData.primaryConfiguration;
          const summary = cfgData.candidateSummary || {};

          // Check if location.state supplied category, role, or custom question (e.g. from Resume Page)
          const passedCategory = location.state?.category;
          const passedRole = location.state?.role;
          const passedCustomQuestion = location.state?.customQuestion;

          if (primary) {
            setSelectedTypeObj(primary);
            setSetup((prev) => ({
              ...prev,
              category: passedCategory || primary.geminiCategory || primary.interviewTypeLabel,
              role: passedRole || prev.role || summary?.targetRole || primary.targetRole || 'Software Engineer',
              customQuestion: passedCustomQuestion || prev.customQuestion || null,
              difficulty: primary.defaultDifficulty,
              totalQuestions: primary.defaultQuestionCount,
              durationMinutes: primary.defaultDuration,
              configurationId: primary.id,
              interviewType: primary.interviewTypeId,
              competencies: primary.competencies || [],
              careerTrack: summary?.careerTrack || primary.careerTrack || 'UNSPECIFIED',
              experienceLevel: summary?.experienceLevel || primary.experienceLevel || 'UNSPECIFIED',
            }));
          } else if (summary) {
            setSelectedTypeObj(null);
            setSetup((prev) => ({
              ...prev,
              configurationId: null,
              interviewType: null,
              competencies: [],
              category: passedCategory || prev.category,
              role: passedRole || prev.role || summary.targetRole || '',
              customQuestion: passedCustomQuestion || prev.customQuestion || null,
              careerTrack: summary.careerTrack || 'UNSPECIFIED',
              experienceLevel: summary.experienceLevel || 'UNSPECIFIED',
            }));
          }
        }
      } catch (err) {
        console.debug('Interview bootstrap note:', err.message);
      }
    };

    initInterviewSetup();
    return () => { isMounted = false; };
  }, [location.state]);

  const handleResumeActive = () => {
    if (!activeSession) return;
    setInterview(activeSession.interview);
    const isCompleted =
      activeSession.isAllAnswered ||
      activeSession.interview?.isAllAnswered ||
      activeSession.interview?.currentQuestionIndex >= activeSession.interview?.totalQuestions ||
      !activeSession.currentQuestion;
    if (isCompleted) {
      handleComplete(activeSession.interview._id);
      return;
    }
    setQuestion(activeSession.currentQuestion);
    setState(STATES.ACTIVE);
  };

  const handleCancelActive = async () => {
    if (!activeSession) return;
    setCancelling(true);
    try {
      await interviewAPI.cancel(activeSession.interview._id);
      setActiveSession(null);
      toast.success('Active interview session cancelled');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to cancel session');
    } finally {
      setCancelling(false);
    }
  };

  const handleSelectInterviewType = (configItem) => {
    setSelectedTypeObj(configItem);
    setSetup((prev) => ({
      ...prev,
      category: configItem.geminiCategory || configItem.interviewTypeLabel,
      interviewType: configItem.interviewTypeId,
      configurationId: configItem.id,
      competencies: configItem.competencies || [],
      difficulty: configItem.allowedDifficulties?.includes(prev.difficulty)
        ? prev.difficulty
        : configItem.defaultDifficulty,
      durationMinutes: configItem.allowedDurations?.includes(prev.durationMinutes)
        ? prev.durationMinutes
        : configItem.defaultDuration,
      totalQuestions: configItem.allowedQuestionCounts?.includes(prev.totalQuestions)
        ? prev.totalQuestions
        : configItem.defaultQuestionCount,
    }));
    if (errors.category) setErrors((prev) => ({ ...prev, category: '' }));
  };

  const handleRoleChange = (e) => {
    const val = e.target.value;
    setSetup((prev) => ({ ...prev, role: val }));
    if (errors.role && val.trim().length >= 2) {
      setErrors((prev) => ({ ...prev, role: '' }));
    }
  };

  const handleRoleBlur = () => {
    const trimmed = setup.role.trim();
    if (!trimmed) {
      setErrors((prev) => ({ ...prev, role: 'Target role is required to tailor interview questions.' }));
    } else if (trimmed.length < 2) {
      setErrors((prev) => ({ ...prev, role: 'Target role must be at least 2 characters.' }));
    } else {
      setErrors((prev) => ({ ...prev, role: '' }));
    }
  };

  const handleStart = async () => {
    if (activeSession) {
      toast.error('Please resume or cancel your active interview session first.');
      return;
    }

    const trimmedRole = setup.role.trim();
    const newErrors = {};

    if (!setup.category) {
      newErrors.category = 'Please select an interview modality.';
    }

    if (!trimmedRole) {
      newErrors.role = 'Please enter your target role.';
    } else if (trimmedRole.length < 2) {
      newErrors.role = 'Target role must be at least 2 characters.';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      if (newErrors.category) {
        toast.error(newErrors.category);
      } else if (newErrors.role) {
        toast.error(newErrors.role);
      }
      return;
    }

    setErrors({});
    setIsStarting(true);

    const payload = {
      category: setup.category,
      role: trimmedRole,
      difficulty: setup.difficulty,
      totalQuestions: Number(setup.totalQuestions),
      configurationId: setup.configurationId || selectedTypeObj?.id || null,
      interviewType: setup.interviewType || selectedTypeObj?.interviewTypeId || null,
      competencies: setup.competencies?.length ? setup.competencies : (selectedTypeObj?.competencies || []),
      ...(setup.customQuestion ? { customQuestion: setup.customQuestion } : {}),
      ...(selectedTypeObj || setup.interviewType || setup.configurationId
        ? { durationMinutes: Number(setup.durationMinutes || selectedTypeObj?.defaultDuration || 30) }
        : {}),
      ...(setup.careerTrack && setup.careerTrack !== 'UNSPECIFIED'
        ? { careerTrack: setup.careerTrack }
        : {}),
      ...(setup.experienceLevel && setup.experienceLevel !== 'UNSPECIFIED'
        ? { experienceLevel: setup.experienceLevel }
        : {}),
    };

    try {
      setStartError(null);
      const res = await interviewAPI.start(payload);
      setInterview(res.data.data.interview);
      setQuestion(res.data.data.currentQuestion);
      setState(STATES.ACTIVE);
    } catch (err) {
      const msg =
        err.code === 'ECONNABORTED'
          ? 'Question synthesis took longer than expected and timed out. Please retry.'
          : err.response?.data?.message || 'Failed to generate role-calibrated interview questions.';
      setStartError(msg);
      toast.error(msg);
      // Preserve setup state
      if (err.response?.status === 409) {
        try {
          const activeRes = await interviewAPI.getActive();
          if (activeRes.data?.data?.active) {
            setActiveSession(activeRes.data.data.active);
          }
        } catch (_) {}
      }
    } finally {
      setIsStarting(false);
    }
  };

  const handleSubmit = async () => {
    if (!answer.trim()) return toast.error('Please write your answer');
    const submittedText = answer.trim();
    if (submittedText.length < 5) return toast.error('Answer must be at least 5 characters');
    setState(STATES.EVALUATING);
    try {
      const res = await interviewAPI.submitAnswer(interview._id, {
        answerText: submittedText,
        questionId: question?.questionId || question?._id,
      });
      setEvaluation({
        ...res.data.data,
        submittedAnswerText: submittedText,
      });
      setIsRefExpanded(false);
      setState(STATES.RESULT);
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to submit answer';
      if (msg.includes('All questions have been answered') || err.response?.data?.code === 'ALL_QUESTIONS_ANSWERED') {
        toast.success('All questions completed. Finalizing evaluation report...');
        handleComplete(interview?._id);
        return;
      }
      toast.error(msg);
      setState(STATES.ACTIVE);
    }
  };

  const handleNext = () => {
    if (evaluation.isLastQuestion) { handleComplete(); return; }
    setQuestion(evaluation.nextQuestion);
    setAnswer('');
    setEvaluation(null);
    setIsRefExpanded(false);
    setState(STATES.ACTIVE);
  };

  const handleComplete = async (overrideId = null) => {
    const targetId = overrideId || interview?._id;
    if (!targetId) return;
    setState(STATES.LOADING);
    try {
      const res = await interviewAPI.complete(targetId);
      setReport(res.data.data.report);
      setActiveSession(null);
      setState(STATES.COMPLETE);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to complete interview');
      setState(STATES.RESULT);
    }
  };

  // ── SETUP ──
  if (state === STATES.SETUP) {
    const candidateSummary = roleAwareConfig?.candidateSummary;
    const resolvedTrack = candidateSummary?.careerTrack || setup.careerTrack || 'UNSPECIFIED';
    const isNonTech = resolvedTrack === 'NON_TECHNICAL';
    const isTechnicalTrack = resolvedTrack === 'TECHNICAL';
    const calibration = roleAwareConfig?.calibration;

    // Filter difficulties to only what candidate's tier allows
    const allowedDiffs = selectedTypeObj?.allowedDifficulties || calibration?.allowedDifficulties || ['beginner', 'intermediate', 'advanced'];
    const filteredDiffConfigs = DIFFICULTY_CONFIG.filter((d) => allowedDiffs.includes(d.value));

    // Allowed durations & question counts
    const allowedDurations = selectedTypeObj?.allowedDurations || calibration?.allowedDurations || [15, 30, 45, 60];
    const allowedCounts = selectedTypeObj?.allowedQuestionCounts || calibration?.allowedQuestionCounts || [3, 5, 8, 10];

    // Interview types to show
    const primaryType = roleAwareConfig?.primaryConfiguration;
    const recommendedTypes = roleAwareConfig?.recommendedConfigurations || [];
    const electiveTypes = roleAwareConfig?.electiveConfigurations || [];
    const displayedTypes = showAllTypes ? [...(primaryType ? [primaryType] : []), ...recommendedTypes, ...electiveTypes] : [...(primaryType ? [primaryType] : []), ...recommendedTypes];

    return (
      <div className="page-container animate-fade-in">
        <div className="max-w-4xl mx-auto">
          {/* Header with High-Contrast Typography */}
          <div className="mb-6">
            <h1 className="text-2xl sm:text-3xl font-display font-bold text-[#172033] dark:text-white tracking-tight">
              Role-Aware Interview Configuration
            </h1>
            <p className="text-sm text-[#64748B] dark:text-surface-400 mt-1">
              Personalized AI mock interview calibrated to your professional career track, target role, and experience tier.
            </p>
          </div>

          {/* Active Session Warning Banner */}
          {activeSession && (() => {
            const isCompletedQuestions =
              activeSession.isAllAnswered ||
              activeSession.interview?.isAllAnswered ||
              activeSession.interview?.currentQuestionIndex >= activeSession.interview?.totalQuestions ||
              !activeSession.currentQuestion;

            return (
              <div
                className={`mb-6 p-5 rounded-2xl border text-left shadow-xs ${
                  isCompletedQuestions
                    ? 'border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/80 dark:bg-emerald-950/40'
                    : 'border-blue-200 dark:border-blue-800/80 bg-blue-50/80 dark:bg-blue-950/40'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full animate-pulse ${
                        isCompletedQuestions ? 'bg-emerald-600' : 'bg-blue-600'
                      }`}
                    />
                    <span
                      className={`text-xs font-bold uppercase tracking-wider ${
                        isCompletedQuestions
                          ? 'text-emerald-900 dark:text-emerald-300'
                          : 'text-blue-900 dark:text-blue-300'
                      }`}
                    >
                      {isCompletedQuestions ? 'All Questions Answered' : 'In-Progress Interview Found'}
                    </span>
                  </div>
                  <span
                    className={`text-xs font-medium px-2 py-0.5 rounded capitalize border ${
                      isCompletedQuestions
                        ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                        : 'bg-blue-100 dark:bg-blue-900/60 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                    }`}
                  >
                    {activeSession.interview.category} · {activeSession.interview.difficulty}
                  </span>
                </div>
                <p
                  className={`text-sm mb-3.5 ${
                    isCompletedQuestions
                      ? 'text-emerald-900 dark:text-surface-200'
                      : 'text-[#1E3A5F] dark:text-surface-200'
                  }`}
                >
                  {isCompletedQuestions ? (
                    <>
                      All <strong>{activeSession.interview.totalQuestions} questions</strong> for{' '}
                      <strong>{activeSession.interview.role}</strong> have been answered. You can now finalize your
                      evaluation and review your comprehensive report.
                    </>
                  ) : (
                    <>
                      You have an active session for <strong>{activeSession.interview.role}</strong> (Question{' '}
                      {activeSession.currentQuestion?.questionNumber || 1} of {activeSession.interview.totalQuestions}).
                    </>
                  )}
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={handleResumeActive}
                    className={`btn-primary text-xs py-2 px-3.5 flex items-center gap-1.5 ${
                      isCompletedQuestions ? 'bg-emerald-600 hover:bg-emerald-700 text-white' : ''
                    }`}
                  >
                    {isCompletedQuestions ? (
                      <>
                        <HiOutlineSparkles className="w-3.5 h-3.5" /> Generate & View Final Report
                      </>
                    ) : (
                      <>
                        <HiOutlinePlay className="w-3.5 h-3.5" /> Resume Interview
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelActive}
                    disabled={cancelling}
                    className="btn-secondary text-xs py-2 px-3.5 text-rose-600 dark:text-rose-400 border-rose-200 dark:border-rose-800/60 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <HiOutlineTrash className="w-3.5 h-3.5" /> {cancelling ? 'Cancelling...' : 'Cancel Active Session'}
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Profile Summary Context Banner */}
          {candidateSummary && (
            <div className="mb-6 p-4 rounded-2xl border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-900 shadow-2xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm shadow-xs text-white ${
                    isNonTech
                      ? 'bg-amber-600 dark:bg-amber-500'
                      : isTechnicalTrack
                        ? 'bg-blue-600 dark:bg-blue-500'
                        : 'bg-slate-600 dark:bg-slate-500'
                  }`}
                >
                  {isNonTech ? 'NT' : isTechnicalTrack ? 'TC' : 'UN'}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-sm font-bold text-[#172033] dark:text-white">
                      {setup.role || candidateSummary.targetRole}
                    </h2>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                        isNonTech
                          ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                          : isTechnicalTrack
                            ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {isNonTech
                        ? 'Non-Technical Career Track'
                        : isTechnicalTrack
                          ? 'Technical Career Track'
                          : 'Profile Track Pending'}
                    </span>
                  </div>
                  <p className="text-xs text-[#64748B] dark:text-surface-400 mt-0.5">
                    Experience Tier: <span className="font-semibold text-slate-800 dark:text-slate-200">{candidateSummary.experienceLabel}</span>
                  </p>
                </div>
              </div>
              <Link
                to="/profile"
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 shrink-0"
              >
                Change Role / Track →
              </Link>
            </div>
          )}

          {/* Main Configuration Card */}
          <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-6 sm:p-8 shadow-xs space-y-7">
            {setup.customQuestion && (
              <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-xl p-4 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-3">
                <HiOutlineSparkles className="w-4 h-4 text-amber-600 dark:text-amber-400 mt-0.5 shrink-0" />
                <div className="space-y-1">
                  <div className="font-semibold flex items-center gap-2">
                    <span>Resume-Tailored Question Active</span>
                    <span className="text-[10px] uppercase tracking-wider bg-amber-200/80 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300 px-1.5 py-0.5 rounded font-mono">Resume Q1</span>
                  </div>
                  <p className="line-clamp-2 italic text-amber-800/90 dark:text-amber-300/90">
                    &ldquo;{setup.customQuestion}&rdquo;
                  </p>
                </div>
              </div>
            )}

            {/* 1. Interview Modality Selection */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <div>
                  <label className="block text-sm font-semibold text-[#172033] dark:text-surface-200">
                    Interview Modality & Topic <span className="text-rose-500">*</span>
                  </label>
                  <p className="text-xs text-[#64748B] dark:text-surface-400 mt-0.5">
                    Select a practice focus tailored to your target role and career track.
                  </p>
                </div>
                {setup.category && (
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-primary-100 text-[#1E3A5F] dark:bg-primary-950/70 dark:text-primary-300 border border-primary-200 dark:border-primary-800">
                    Selected: {setup.category}
                  </span>
                )}
              </div>

              {roleAwareConfig && !roleAwareConfig.onboardingRequired && (roleAwareConfig.totalAvailableTypes ?? 0) > 0 ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {displayedTypes.map((configItem) => {
                      const isSelected = setup.interviewType === configItem.interviewTypeId || setup.category === configItem.geminiCategory || setup.category === configItem.interviewTypeLabel;
                      return (
                        <button
                          key={configItem.id || configItem.interviewTypeId}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          disabled={isStarting}
                          onClick={() => handleSelectInterviewType(configItem)}
                          className={`group relative flex flex-col p-4 rounded-xl text-left transition-all border ${
                            isSelected
                              ? 'bg-primary-50/80 dark:bg-primary-950/60 text-[#1E3A5F] dark:text-primary-100 border-primary-600 dark:border-primary-500 ring-2 ring-primary-500/20 shadow-xs'
                              : 'bg-white dark:bg-surface-800/80 text-[#334155] dark:text-surface-200 border-surface-200 dark:border-surface-700 hover:bg-surface-50 dark:hover:bg-surface-700/60 hover:border-surface-300'
                          } disabled:opacity-50 disabled:cursor-not-allowed`}
                        >
                          <div className="flex items-start justify-between gap-2 mb-1.5">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm text-[#172033] dark:text-white">
                                {configItem.interviewTypeLabel}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {configItem.isPrimary && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                                  Primary Focus
                                </span>
                              )}
                              {configItem.isRecommended && !configItem.isPrimary && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-300 dark:border-blue-800">
                                  Recommended
                                </span>
                              )}
                              {isSelected ? (
                                <span className="w-4 h-4 rounded-full bg-primary-600 dark:bg-primary-500 text-white flex items-center justify-center">
                                  <HiOutlineCheck className="w-3 h-3 stroke-[2.5]" />
                                </span>
                              ) : (
                                <span className="w-4 h-4 rounded-full border border-surface-300 dark:border-surface-600 group-hover:border-surface-400" />
                              )}
                            </div>
                          </div>
                          <p className="text-xs text-[#64748B] dark:text-surface-400 line-clamp-2 leading-relaxed">
                            {configItem.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {electiveTypes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowAllTypes((prev) => !prev)}
                      className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 pt-1"
                    >
                      {showAllTypes ? 'Show Recommended Types Only' : `View All ${displayedTypes.length + electiveTypes.length} Compatible Interview Types →`}
                    </button>
                  )}
                </div>
              ) : (
                /* Fallback category grid for legacy or unclassified sessions */
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {INTERVIEW_CATEGORIES.map((c) => {
                    const isSelected = setup.category === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        disabled={isStarting}
                        onClick={() => {
                          setSetup((prev) => ({ ...prev, category: c }));
                          if (errors.category) setErrors((prev) => ({ ...prev, category: '' }));
                        }}
                        className={`group relative flex items-center justify-between px-3 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-all text-left border ${
                          isSelected
                            ? 'bg-primary-50 dark:bg-primary-950/70 text-[#1E3A5F] dark:text-primary-200 border-primary-600 dark:border-primary-500 ring-2 ring-primary-500/20 shadow-xs font-semibold'
                            : 'bg-white dark:bg-surface-800/80 text-[#334155] dark:text-surface-200 border-surface-200 dark:border-surface-700 hover:bg-surface-50 dark:hover:bg-surface-700/60 hover:border-surface-300 dark:hover:border-surface-600'
                        } disabled:opacity-50 disabled:cursor-not-allowed`}
                      >
                        <span className="truncate">{c}</span>
                        {isSelected ? (
                          <span className="shrink-0 w-4 h-4 rounded-full bg-primary-600 dark:bg-primary-500 text-white flex items-center justify-center ml-1.5">
                            <HiOutlineCheck className="w-3 h-3 stroke-[2.5]" />
                          </span>
                        ) : (
                          <span className="shrink-0 w-4 h-4 rounded-full border border-surface-300 dark:border-surface-600 group-hover:border-surface-400 ml-1.5" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {errors.category && (
                <p className="text-xs text-rose-600 dark:text-rose-400 font-medium mt-1.5 flex items-center gap-1">
                  <HiOutlineExclamationCircle className="w-4 h-4 shrink-0" />
                  {errors.category}
                </p>
              )}
            </div>

            {/* 2. Assessed Competencies Showcase */}
            {((selectedTypeObj && selectedTypeObj.competencies?.length > 0) || (setup.competencies && setup.competencies.length > 0)) && (
              <div className="p-4 rounded-xl bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700">
                <div className="flex items-center gap-2 mb-2">
                  <HiOutlineShieldCheck className="w-4 h-4 text-primary-600 dark:text-primary-400 shrink-0" />
                  <span className="text-xs font-bold uppercase tracking-wider text-[#172033] dark:text-surface-200">
                    Evaluated Competencies for {selectedTypeObj?.interviewTypeLabel || setup.category}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2 mt-2">
                  {(selectedTypeObj?.competencies || setup.competencies || []).map((comp) => (
                    <span
                      key={comp}
                      className="text-xs font-medium px-2.5 py-1 rounded-lg bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-700 text-[#334155] dark:text-surface-300 flex items-center gap-1.5 shadow-2xs"
                    >
                      <HiOutlineCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400 stroke-[2.5]" />
                      {comp}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* 3. Target Role Input */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="target-role-input" className="block text-sm font-semibold text-[#172033] dark:text-surface-200">
                  Target Role <span className="text-rose-500">*</span>
                </label>
                <span className="text-xs text-[#64748B] dark:text-surface-400">Used by AI to calibrate question context</span>
              </div>

              <input
                id="target-role-input"
                type="text"
                className={`input-field ${errors.role ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20' : ''}`}
                placeholder="e.g. Full Stack Developer, HR Specialist, Account Executive"
                value={setup.role}
                disabled={isStarting}
                onChange={handleRoleChange}
                onBlur={handleRoleBlur}
              />

              {errors.role && (
                <p className="text-xs text-rose-600 dark:text-rose-400 font-medium mt-1.5 flex items-center gap-1">
                  <HiOutlineExclamationCircle className="w-4 h-4 shrink-0" />
                  {errors.role}
                </p>
              )}
            </div>

            {/* 4. Calibrated Difficulty Selection */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <div>
                  <label className="block text-sm font-semibold text-[#172033] dark:text-surface-200">
                    Difficulty Level <span className="text-rose-500">*</span>
                  </label>
                  <p className="text-xs text-[#64748B] dark:text-surface-400 mt-0.5">
                    Calibrated for {candidateSummary?.experienceLabel || 'your experience tier'}.
                  </p>
                </div>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full capitalize bg-surface-100 dark:bg-surface-800 text-[#172033] dark:text-surface-200 border border-surface-200 dark:border-surface-700">
                  Selected: {setup.difficulty}
                </span>
              </div>

              <div className={`grid grid-cols-1 sm:grid-cols-${filteredDiffConfigs.length} gap-3`}>
                {filteredDiffConfigs.map((d) => {
                  const isSelected = setup.difficulty === d.value;
                  return (
                    <button
                      key={d.value}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      disabled={isStarting}
                      onClick={() => setSetup((prev) => ({ ...prev, difficulty: d.value }))}
                      className={`relative flex flex-col p-3.5 rounded-xl text-left transition-all border ${
                        isSelected
                          ? `${d.activeBg} ${d.activeBorder} ${d.activeText} shadow-xs font-semibold`
                          : 'bg-white dark:bg-surface-800/80 text-[#334155] dark:text-surface-200 border-surface-200 dark:border-surface-700 hover:bg-surface-50 dark:hover:bg-surface-700/60 hover:border-surface-300'
                      } disabled:opacity-50 disabled:cursor-not-allowed`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-full ${d.dotColor}`} />
                          <span className="font-semibold text-sm">{d.label}</span>
                        </div>
                        {isSelected ? (
                          <span className="w-4 h-4 rounded-full bg-current text-white flex items-center justify-center">
                            <HiOutlineCheck className="w-3 h-3 stroke-[2.5]" />
                          </span>
                        ) : (
                          <span className="w-4 h-4 rounded-full border border-surface-300 dark:border-surface-600" />
                        )}
                      </div>
                      <p className={`text-xs ${isSelected ? 'opacity-90' : 'text-[#64748B] dark:text-surface-400'} mt-0.5 leading-relaxed font-normal`}>
                        {d.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 5. Calibrated Duration & Question Count */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Duration Presets */}
              <div>
                <label className="block text-sm font-semibold text-[#172033] dark:text-surface-200 mb-1.5">
                  Target Duration
                </label>
                <div className="flex flex-wrap gap-2">
                  {allowedDurations.map((dur) => {
                    const isSelected = setup.durationMinutes === dur;
                    return (
                      <button
                        key={dur}
                        type="button"
                        disabled={isStarting}
                        onClick={() => setSetup((prev) => ({ ...prev, durationMinutes: dur }))}
                        className={`text-xs px-3 py-2 rounded-xl border flex items-center gap-1.5 transition-all ${
                          isSelected
                            ? 'bg-primary-50 dark:bg-primary-950/70 text-[#1E3A5F] dark:text-primary-200 border-primary-600 dark:border-primary-500 font-bold ring-2 ring-primary-500/20'
                            : 'bg-surface-50 text-[#334155] border-surface-200 dark:bg-surface-800 dark:text-surface-300 dark:border-surface-700 hover:border-surface-300'
                        } disabled:opacity-50`}
                      >
                        <HiOutlineClock className="w-3.5 h-3.5" />
                        {dur} Minutes
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Question Count Presets */}
              <div>
                <label className="block text-sm font-semibold text-[#172033] dark:text-surface-200 mb-1.5">
                  Question Count
                </label>
                <div className="flex flex-wrap gap-2">
                  {allowedCounts.map((num) => {
                    const isSelected = setup.totalQuestions === num;
                    return (
                      <button
                        key={num}
                        type="button"
                        disabled={isStarting}
                        onClick={() => setSetup((prev) => ({ ...prev, totalQuestions: num }))}
                        className={`text-xs px-3.5 py-2 rounded-xl border font-mono transition-all ${
                          isSelected
                            ? 'bg-primary-50 dark:bg-primary-950/70 text-[#1E3A5F] dark:text-primary-200 border-primary-600 dark:border-primary-500 font-bold ring-2 ring-primary-500/20'
                            : 'bg-surface-50 text-[#334155] border-surface-200 dark:bg-surface-800 dark:text-surface-300 dark:border-surface-700 hover:border-surface-300'
                        } disabled:opacity-50`}
                      >
                        {num} Questions
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* 6. Start Interview Action */}
            <div className="pt-2">
              <button
                type="button"
                onClick={handleStart}
                disabled={isStarting || state === STATES.LOADING || Boolean(activeSession)}
                className="btn-primary w-full py-3.5 text-base font-semibold flex items-center justify-center gap-2.5 shadow-sm hover:shadow transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isStarting ? (
                  <>
                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Synthesizing Role-Calibrated Questions via Gemini...</span>
                  </>
                ) : activeSession ? (
                  <>
                    <HiOutlineExclamationCircle className="w-5 h-5 text-amber-300" />
                    <span>
                      {activeSession.isAllAnswered ||
                      activeSession.interview?.isAllAnswered ||
                      activeSession.interview?.currentQuestionIndex >= activeSession.interview?.totalQuestions
                        ? 'View Completed Session Report or Cancel First'
                        : 'Resume or Cancel Active Session First'}
                    </span>
                  </>
                ) : (
                  <>
                    <HiOutlineLightningBolt className="w-5 h-5" />
                    <span>Launch AI Practice Interview ({setup.totalQuestions} Questions · {setup.durationMinutes || 30}m)</span>
                  </>
                )}
              </button>

              {isStarting && (
                <div className="mt-3 p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 text-center animate-fade-in">
                  <p className="text-xs text-blue-900 dark:text-blue-200 font-medium flex items-center justify-center gap-1.5">
                    <HiOutlineSparkles className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>Generating questions via Gemini AI for <strong>{setup.role || 'your role'}</strong> ({setup.category})...</span>
                  </p>
                  <p className="text-[11px] text-blue-700 dark:text-blue-300/80 mt-0.5">
                    Questions are dynamically calibrated for your career track and experience level.
                  </p>
                </div>
              )}

              {startError && !isStarting && (
                <div
                  role="alert"
                  className="mt-3 p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-left animate-fade-in space-y-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-rose-800 dark:text-rose-300">
                        Question Generation Unsuccessful
                      </p>
                      <p className="text-xs sm:text-sm text-rose-700 dark:text-rose-200 mt-1">
                        {startError}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setStartError(null)}
                      className="text-xs text-rose-600 dark:text-rose-300 hover:underline shrink-0"
                    >
                      Dismiss
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleStart}
                      disabled={isStarting || Boolean(activeSession)}
                      className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      Retry Question Generation
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── LOADING ──
  if (state === STATES.LOADING) return <LoadingSpinner size="lg" text="Preparing your interview..."/>;

  // ── ACTIVE ──
  if (state === STATES.ACTIVE) return (
    <div className="page-container animate-fade-in">
      <div className="max-w-3xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="badge-primary">Q{question?.questionNumber || 1}/{question?.totalQuestions || interview?.totalQuestions || 5}</div>
            {question?.questionType && (
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-surface-100 dark:bg-surface-800 text-[#334155] dark:text-surface-300 border border-surface-200 dark:border-surface-700 font-mono">
                {String(question.questionType).replace(/_/g, ' ')}
              </span>
            )}
            {question?.competency && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700/50 font-medium">
                {question.competency}
              </span>
            )}
            {question?.isFollowUp && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-primary-500/20 text-primary-300 border border-primary-500/40 font-medium">
                Adaptive Follow-up {question.parentQuestionNumber ? `(re: Q${question.parentQuestionNumber})` : ''}
              </span>
            )}
          </div>
          <span className="text-xs sm:text-sm text-[#64748B] dark:text-surface-400">
            {interview?.role ? `${interview.role} · ` : ''}{interview?.category} · {question?.difficulty || interview?.difficulty}
            {question?.estimatedTimeSeconds ? ` · ~${Math.max(1, Math.round(question.estimatedTimeSeconds / 60))}m` : ''}
          </span>
        </div>

        {question?.isFollowUp && question?.followUpReason && (
          <div className="mb-4 px-4 py-2.5 rounded-xl bg-primary-950/30 border border-primary-500/30 text-xs text-primary-200">
            <span className="font-semibold text-primary-400">Contextual Focus:</span> {question.followUpReason}
          </div>
        )}

        <div className="glass-card p-8 mb-6">
          <p className="text-xl font-display font-semibold text-[#172033] dark:text-white leading-relaxed">
            {question?.questionText || 'Loading question...'}
          </p>
        </div>
        <div className="glass-card p-6">
          <label className="block text-sm font-semibold text-[#172033] dark:text-surface-200 mb-2">Your Answer</label>
          <textarea className="input-field min-h-[180px] resize-y" placeholder="Type your answer here..." value={answer} onChange={e=>setAnswer(e.target.value)}/>
          <div className="flex justify-between items-center mt-4">
            <span className="text-xs text-[#64748B] dark:text-surface-400">{answer.trim().split(/\s+/).filter(Boolean).length} words</span>
            <button onClick={handleSubmit} className="btn-primary flex items-center gap-2"><HiOutlineCheck/> Submit Answer</button>
          </div>
        </div>
      </div>
    </div>
  );

  // ── EVALUATING ──
  if (state === STATES.EVALUATING) return <LoadingSpinner size="lg" text="AI is evaluating your answer..."/>;

  // ── RESULT ──
  if (state === STATES.RESULT) {
    const evalData = evaluation?.evaluation || {};
    const hasCriteria = Array.isArray(evalData.criteria) && evalData.criteria.length > 0;
    const qNum = evaluation?.questionNumber || 1;
    const totalQ = evaluation?.totalQuestions || 5;
    const progressPercent = Math.min(100, Math.round((qNum / totalQ) * 100));

    // Dynamic confidence badge styling & accessibility
    const confLevel = evalData.confidenceLevel || 'medium';
    const confScore = Math.round((evalData.confidence || 0.85) * 100);

    const confBadge = confLevel === 'high' ? {
      icon: <HiOutlineShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />,
      text: `High Confidence (${confScore}%)`,
      classes: 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700/60',
    } : confLevel === 'medium' ? {
      icon: <HiOutlineInformationCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />,
      text: `Medium Confidence (${confScore}%)`,
      classes: 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700/60',
    } : {
      icon: <HiOutlineExclamationCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />,
      text: `Low Confidence (${confScore}%)`,
      classes: 'bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-700/60',
    };

    return (
      <div className="page-container animate-fade-in pb-16">
        <div className="max-w-4xl mx-auto space-y-6">

          {/* ── 1. Top Progress & Rubric Meta Header ── */}
          <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold font-mono px-2.5 py-1 rounded-md bg-primary-100 text-[#1E3A5F] dark:bg-primary-950/70 dark:text-primary-300 border border-primary-200 dark:border-primary-800">
                  Question {qNum} of {totalQ}
                </span>
                {evalData.rubricType && (
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-surface-100 text-[#334155] dark:bg-surface-800 dark:text-surface-300 border border-surface-200 dark:border-surface-700 uppercase tracking-wide">
                    {evalData.rubricType} Rubric
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {/* Confidence indicator badge with icon */}
                <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${confBadge.classes}`}>
                  {confBadge.icon}
                  <span>{confBadge.text}</span>
                </div>

                {evalData.requiresHumanReview && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-800 border border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-700">
                    <HiOutlineExclamationCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                    Human Review Flagged
                  </span>
                )}
              </div>
            </div>

            {/* Question Progress bar */}
            <div>
              <div className="flex justify-between items-center text-[11px] font-medium text-[#64748B] dark:text-surface-400 mb-1">
                <span>Interview Progress</span>
                <span>{progressPercent}% Complete</span>
              </div>
              <div className="w-full bg-surface-200 dark:bg-surface-700 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-primary-600 dark:bg-primary-500 h-full rounded-full transition-all duration-500"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          </div>

          {/* ── 2. Overall Score & Executive Feedback Card ── */}
          <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-6 sm:p-8 shadow-xs">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 pb-6 border-b border-surface-200 dark:border-surface-800">
              <div>
                <span className="text-xs uppercase tracking-wider font-bold text-[#64748B] dark:text-surface-400 block mb-1">
                  Overall Score (Backend Weighted)
                </span>
                <div className="flex items-baseline gap-2">
                  <span className={`text-5xl sm:text-6xl font-display font-extrabold ${getScoreColor(evalData.score)}`}>
                    {evalData.score ?? 0}
                  </span>
                  <span className="text-xl sm:text-2xl font-bold text-[#64748B] dark:text-surface-500">
                    / 10
                  </span>
                  {evalData.rawWeightedScore !== undefined && evalData.rawWeightedScore !== evalData.score && (
                    <span className="text-xs font-mono px-2 py-0.5 rounded bg-surface-100 dark:bg-surface-800 text-[#64748B] dark:text-surface-400 border border-surface-200 dark:border-surface-700">
                      Raw: {evalData.rawWeightedScore}/10
                    </span>
                  )}
                </div>
              </div>

              {/* Confidence methodology explanation */}
              {evalData.confidenceExplanation && (
                <div className="sm:max-w-md bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700/60 rounded-xl p-3 text-left">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#172033] dark:text-surface-200 mb-1">
                    <HiOutlineInformationCircle className="w-3.5 h-3.5 text-primary-500 shrink-0" />
                    <span>Evidence-Based Confidence Audit</span>
                  </div>
                  <p className="text-[11px] text-[#475569] dark:text-surface-300 leading-relaxed">
                    {evalData.confidenceExplanation}
                  </p>
                </div>
              )}
            </div>

            {/* Executive feedback callout */}
            <div className="mt-5">
              <span className="text-xs font-bold uppercase tracking-wider text-primary-700 dark:text-primary-400 block mb-1.5">
                Evaluator Assessment Summary
              </span>
              <p className="text-sm sm:text-base text-[#1E293B] dark:text-surface-100 leading-relaxed font-normal">
                {evalData.overallFeedback || evalData.feedback || 'Answer evaluated.'}
              </p>
            </div>
          </div>

          {/* ── 3. Rubric Score Cards (Dimension-wise Weighted Scores) ── */}
          {hasCriteria ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold uppercase tracking-wider text-[#172033] dark:text-white flex items-center gap-2">
                  <span>Dimension-Wise Rubric Scores</span>
                  <span className="text-xs font-normal text-[#64748B] dark:text-surface-400">
                    ({evalData.criteria.length} criteria evaluated)
                  </span>
                </h3>
                <span className="text-xs text-[#64748B] dark:text-surface-400 font-mono">
                  Fixed Weighting: 100% Total
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {evalData.criteria.map((c) => {
                  const pct = Math.round(c.weight * 100);
                  const barColor =
                    c.score >= 8.0 ? 'bg-emerald-500' :
                    c.score >= 6.0 ? 'bg-amber-500' : 'bg-rose-500';

                  return (
                    <div
                      key={c.name}
                      className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-xl p-4 shadow-xs flex flex-col justify-between hover:border-surface-300 dark:hover:border-surface-700 transition-all"
                    >
                      <div>
                        <div className="flex justify-between items-start gap-2 mb-2">
                          <span className="text-xs font-bold text-[#172033] dark:text-white leading-snug">
                            {c.label}
                          </span>
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-surface-100 dark:bg-surface-800 text-[#475569] dark:text-surface-300 border border-surface-200 dark:border-surface-700 shrink-0">
                            Weight {pct}%
                          </span>
                        </div>

                        {/* Score display & dynamic progress bar */}
                        <div className="space-y-1.5 mb-2.5">
                          <div className="flex justify-between items-baseline">
                            <span className={`text-lg font-bold font-display ${getScoreColor(c.score)}`}>
                              {c.score}/10
                            </span>
                            <span className="text-[11px] font-mono text-[#64748B] dark:text-surface-400">
                              Contribution: {c.weightedScore !== undefined ? c.weightedScore : Math.round(c.score * c.weight * 100) / 100} pts
                            </span>
                          </div>

                          <div className="w-full bg-surface-100 dark:bg-surface-800 h-2 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${barColor} transition-all duration-500`}
                              style={{ width: `${Math.min(100, Math.max(5, c.score * 10))}%` }}
                            />
                          </div>
                        </div>

                        {/* Dimension feedback */}
                        <p className="text-xs text-[#475569] dark:text-surface-300 leading-relaxed mb-3">
                          {c.feedback}
                        </p>
                      </div>

                      {/* Criterion specific verified quote */}
                      {Array.isArray(c.evidence) && c.evidence.length > 0 && (
                        <div className="pt-2 border-t border-surface-100 dark:border-surface-800">
                          <EvidenceCitation evidence={c.evidence[0]} compact />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              {['relevance', 'clarity', 'completeness'].map((k) => (
                <div key={k} className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-xl p-4 text-center">
                  <p className="text-xs text-[#64748B] dark:text-surface-400 capitalize mb-1">{k}</p>
                  <p className={`text-xl font-bold ${getScoreColor(evalData[k])}`}>{evalData[k] ?? 0}/10</p>
                </div>
              ))}
            </div>
          )}

          {/* ── 4. Concept Analysis (Correct, Missing, Incorrect) ── */}
          {(evalData.correctConcepts?.length > 0 || evalData.missingConcepts?.length > 0 || evalData.incorrectConcepts?.length > 0) && (
            <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-6 shadow-xs space-y-4">
              <h3 className="text-sm font-bold uppercase tracking-wider text-[#172033] dark:text-white">
                Concept Coverage & Gap Detection
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {/* Correct Concepts */}
                {evalData.correctConcepts?.length > 0 && (
                  <div className="bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-xl p-4">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider mb-2.5">
                      <HiOutlineCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>Correct Concepts ({evalData.correctConcepts.length})</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {evalData.correctConcepts.map((cc, i) => (
                        <span
                          key={i}
                          className="text-xs px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 dark:bg-emerald-900/60 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700/60 font-medium inline-flex items-center gap-1"
                        >
                          <span className="font-bold text-emerald-700 dark:text-emerald-300">✓</span>
                          <span>{cc}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Missing Concepts */}
                {evalData.missingConcepts?.length > 0 && (
                  <div className="bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-xl p-4">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider mb-2.5">
                      <HiOutlineExclamationCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                      <span>Missing Concepts ({evalData.missingConcepts.length})</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {evalData.missingConcepts.map((mc, i) => (
                        <span
                          key={i}
                          className="text-xs px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200 border border-amber-300 dark:border-amber-700/60 font-medium inline-flex items-center gap-1"
                        >
                          <span className="font-bold text-amber-700 dark:text-amber-300">⚠</span>
                          <span>{mc}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Incorrect Concepts / Misconceptions */}
                {evalData.incorrectConcepts?.length > 0 && (
                  <div className="bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/60 rounded-xl p-4">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-rose-800 dark:text-rose-300 uppercase tracking-wider mb-2.5">
                      <HiOutlineX className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                      <span>Misconceptions ({evalData.incorrectConcepts.length})</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {evalData.incorrectConcepts.map((ic, i) => (
                        <span
                          key={i}
                          className="text-xs px-2.5 py-1 rounded-lg bg-rose-100 text-rose-900 dark:bg-rose-900/60 dark:text-rose-200 border border-rose-300 dark:border-rose-700/60 font-medium inline-flex items-center gap-1"
                        >
                          <span className="font-bold text-rose-700 dark:text-rose-300">✕</span>
                          <span>{ic}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── 5. Candidate Supporting Evidence Panel ── */}
          {evalData.supportingEvidence?.length > 0 && (
            <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-6 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold uppercase tracking-wider text-[#172033] dark:text-white flex items-center gap-2">
                  <HiOutlineDocumentText className="w-4 h-4 text-primary-500" />
                  <span>Candidate Supporting Evidence Excerpts</span>
                </h3>
                <span className="text-xs text-[#64748B] dark:text-surface-400">
                  {evalData.supportingEvidence.length} verified {evalData.supportingEvidence.length === 1 ? 'citation' : 'citations'}
                </span>
              </div>
              <p className="text-xs text-[#64748B] dark:text-surface-400">
                Direct quotes extracted from your submitted response and verified by our automated scoring pipeline:
              </p>

              <div className="space-y-2.5">
                {evalData.supportingEvidence.map((ev, i) => (
                  <EvidenceCitation key={i} evidence={ev} />
                ))}
              </div>
            </div>
          )}

          {/* ── 6. Benchmark Reference Answer (Collapsible with toggle) ── */}
          {evalData.suggestedReferenceAnswer && (
            <div className="bg-white dark:bg-surface-900 border border-primary-200 dark:border-primary-800/80 rounded-2xl p-6 shadow-xs space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <HiOutlineSparkles className="w-5 h-5 text-primary-600 dark:text-primary-400" />
                  <h3 className="text-sm font-bold uppercase tracking-wider text-primary-900 dark:text-primary-300">
                    Suggested Reference Benchmark Answer
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => setIsRefExpanded((prev) => !prev)}
                  className="text-xs font-semibold text-primary-700 hover:text-primary-800 dark:text-primary-300 dark:hover:text-primary-200 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-50 hover:bg-primary-100 dark:bg-primary-950/60 dark:hover:bg-primary-900/60 border border-primary-200 dark:border-primary-800 transition-colors"
                >
                  <span>{isRefExpanded ? 'Hide Reference Answer' : 'Show Reference Benchmark Answer'}</span>
                  {isRefExpanded ? <HiOutlineChevronUp className="w-4 h-4" /> : <HiOutlineChevronDown className="w-4 h-4" />}
                </button>
              </div>

              {isRefExpanded ? (
                <div className="mt-3 p-4 sm:p-5 rounded-xl bg-surface-50 dark:bg-surface-950/80 border border-surface-200 dark:border-surface-800 animate-fade-in">
                  <div className="text-xs sm:text-sm text-[#334155] dark:text-surface-200 font-sans leading-relaxed whitespace-pre-wrap">
                    {evalData.suggestedReferenceAnswer}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#64748B] dark:text-surface-400 line-clamp-2">
                  {evalData.suggestedReferenceAnswer}
                </p>
              )}
            </div>
          )}

          {/* ── 7. Actionable Improvements & Next Steps ── */}
          {(evalData.improvements?.length > 0 || evalData.suggestions?.length > 0) && (
            <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-6 shadow-xs space-y-3">
              <div className="flex items-center gap-2">
                <HiOutlineLightBulb className="w-5 h-5 text-amber-500" />
                <h3 className="text-sm font-bold uppercase tracking-wider text-[#172033] dark:text-white">
                  Actionable Recommendations & Targeted Improvements
                </h3>
              </div>

              <div className="space-y-2.5">
                {(evalData.improvements || evalData.suggestions).map((item, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-3 p-3 rounded-xl bg-surface-50 dark:bg-surface-800/50 border border-surface-200 dark:border-surface-700/50 text-xs sm:text-sm text-[#334155] dark:text-surface-200"
                  >
                    <span className="w-5 h-5 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-950/80 dark:text-amber-300 font-bold text-xs flex items-center justify-center shrink-0 border border-amber-300 dark:border-amber-700/60">
                      {i + 1}
                    </span>
                    <span className="leading-relaxed">{item}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── 8. Assessment Constraints & Limitations ── */}
          {evalData.evaluationLimitations?.length > 0 && (
            <div className="bg-surface-50 dark:bg-surface-900/60 border border-surface-200 dark:border-surface-800 rounded-xl p-4 text-left">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#64748B] dark:text-surface-400 uppercase tracking-wider mb-1.5">
                <HiOutlineInformationCircle className="w-4 h-4 text-surface-500" />
                <span>Assessment Constraints & Limitations</span>
              </div>
              <ul className="text-xs text-[#64748B] dark:text-surface-400 space-y-1 list-disc list-inside">
                {evalData.evaluationLimitations.map((lim, i) => (
                  <li key={i}>{lim}</li>
                ))}
              </ul>
            </div>
          )}

          {/* ── 9. Contextual Follow-Up Indicator ── */}
          {evaluation?.isFollowUpGenerated && (
            <div className="p-4 sm:p-5 rounded-2xl bg-blue-50/90 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/80 text-left shadow-xs">
              <div className="flex items-center gap-2 mb-2">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-600 animate-pulse" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-blue-900 dark:text-blue-300">
                  Adaptive Deep-Dive Follow-Up Calibrated
                </h4>
              </div>
              <p className="text-xs sm:text-sm text-[#1E3A5F] dark:text-surface-200 mb-2 leading-relaxed">
                The interview engine generated a contextual follow-up question to probe deeper into your technical response.
              </p>
              {evaluation.followUpDetails && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {evaluation.followUpDetails.strategy && (
                    <span className="px-2.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900/60 text-blue-800 dark:text-blue-300 font-mono text-[11px] border border-blue-200 dark:border-blue-800 font-semibold">
                      Strategy: {evaluation.followUpDetails.strategy}
                    </span>
                  )}
                  {evaluation.followUpDetails.targetDifficulty && (
                    <span className="px-2.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900/60 text-blue-800 dark:text-blue-300 font-mono text-[11px] border border-blue-200 dark:border-blue-800 capitalize">
                      Target: {evaluation.followUpDetails.targetDifficulty}
                    </span>
                  )}
                  {evaluation.followUpDetails.reason && (
                    <span className="text-[#64748B] dark:text-surface-400 text-xs">
                      Focus: {evaluation.followUpDetails.reason}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── 10. Navigation Actions ── */}
          <div className="pt-2">
            <button
              type="button"
              onClick={handleNext}
              className="btn-primary w-full py-4 text-base font-semibold flex items-center justify-center gap-2 shadow-sm hover:shadow transition-all"
            >
              <span>
                {evaluation?.isLastQuestion
                  ? 'Complete Interview & View Final Report'
                  : evaluation?.isFollowUpGenerated
                  ? 'Proceed to Adaptive Follow-Up Question'
                  : 'Next Question'}
              </span>
              <HiOutlineArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── COMPLETE ──
  if (state === STATES.COMPLETE && report) return (
    <div className="page-container animate-fade-in pb-16">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header & Score Summary Card */}
        <div className="glass-card p-6 sm:p-8 text-center relative overflow-hidden">
          <div className="text-4xl mb-2">🎉</div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-[#172033] dark:text-white mb-2">
            Interview Performance Report
          </h1>
          <div className="flex flex-wrap items-center justify-center gap-2 mb-6 text-xs text-[#64748B] dark:text-surface-400">
            <span className="px-2.5 py-1 rounded-md bg-surface-100 dark:bg-surface-800 border border-surface-200 dark:border-surface-700/60 font-semibold text-[#172033] dark:text-surface-200">
              {report.role}
            </span>
            <span>•</span>
            <span className="px-2.5 py-1 rounded-md bg-surface-100 dark:bg-surface-800 border border-surface-200 dark:border-surface-700/60 capitalize text-[#334155] dark:text-surface-300">
              {report.category}
            </span>
            <span>•</span>
            <span className="px-2.5 py-1 rounded-md bg-surface-100 dark:bg-surface-800 border border-surface-200 dark:border-surface-700/60 capitalize text-[#334155] dark:text-surface-300">
              {report.difficulty}
            </span>
            {report.duration && (
              <>
                <span>•</span>
                <span className="text-[#64748B] dark:text-surface-400 font-mono">
                  {Math.round(report.duration / 60)} mins
                </span>
              </>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-6 mb-6">
            <div className="text-center">
              <span className="text-xs uppercase tracking-wider text-[#64748B] dark:text-surface-400 block mb-1 font-semibold">Overall Weighted Score</span>
              <span className={`text-5xl font-display font-bold ${getScoreColor(report.scores?.overall)}`}>
                {report.scores?.overall}/10
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700/50 rounded-xl p-3 text-center min-w-[80px]">
                <p className="text-[10px] uppercase font-bold text-[#64748B] dark:text-surface-400 mb-0.5">Relevance</p>
                <p className={`text-base font-bold font-display ${getScoreColor(report.scores?.relevance)}`}>
                  {report.scores?.relevance ?? report.scores?.overall}/10
                </p>
              </div>
              <div className="bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700/50 rounded-xl p-3 text-center min-w-[80px]">
                <p className="text-[10px] uppercase font-bold text-[#64748B] dark:text-surface-400 mb-0.5">Clarity</p>
                <p className={`text-base font-bold font-display ${getScoreColor(report.scores?.clarity)}`}>
                  {report.scores?.clarity ?? report.scores?.overall}/10
                </p>
              </div>
              <div className="bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700/50 rounded-xl p-3 text-center min-w-[80px]">
                <p className="text-[10px] uppercase font-bold text-[#64748B] dark:text-surface-400 mb-0.5">Completeness</p>
                <p className={`text-base font-bold font-display ${getScoreColor(report.scores?.completeness)}`}>
                  {report.scores?.completeness ?? report.scores?.overall}/10
                </p>
              </div>
            </div>
          </div>

          <div className="bg-surface-50 dark:bg-surface-900/60 border border-surface-200 dark:border-surface-800 rounded-xl p-4 text-left">
            <p className="text-xs font-semibold text-primary-600 dark:text-primary-400 uppercase tracking-wider mb-1">Executive Summary</p>
            <p className="text-sm text-[#334155] dark:text-surface-200 leading-relaxed">{report.overallFeedback}</p>
          </div>
        </div>

        {/* Adaptive Assessment Summary (if follow-ups were generated) */}
        {report.adaptiveSummary?.followUpsTriggered > 0 && (
          <div className="glass-card p-5 border-l-4 border-l-primary-500 bg-primary-50/50 dark:bg-primary-950/20">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-base">⚡</span>
              <h3 className="text-sm font-bold text-[#172033] dark:text-white">Adaptive Follow-Up Execution</h3>
              <span className="text-xs px-2 py-0.5 rounded-full bg-primary-100 text-primary-800 dark:bg-primary-500/20 dark:text-primary-300 font-mono">
                {report.adaptiveSummary.followUpsTriggered} {report.adaptiveSummary.followUpsTriggered === 1 ? 'follow-up' : 'follow-ups'}
              </span>
            </div>
            <p className="text-xs text-[#334155] dark:text-surface-300 mb-2 leading-relaxed">
              The AI dynamically adjusted the interview difficulty and probed deeper into specific concepts based on your submitted answers.
            </p>
            {report.adaptiveSummary.strategiesUsed?.length > 0 && (
              <div className="flex flex-wrap gap-1.5 items-center text-xs">
                <span className="text-[#64748B] dark:text-surface-400">Strategies calibrated:</span>
                {report.adaptiveSummary.strategiesUsed.map((st, i) => (
                  <span key={i} className="px-2 py-0.5 rounded bg-surface-100 dark:bg-surface-800 text-[#334155] dark:text-surface-200 font-mono text-[11px] border border-surface-200 dark:border-surface-700">
                    {st}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Strengths & Weaknesses Grid */}
        <div className="grid sm:grid-cols-2 gap-4">
          {report.strengths?.length > 0 && (
            <div className="glass-card p-5">
              <h3 className="font-semibold text-sm text-emerald-600 dark:text-emerald-400 mb-3 flex items-center gap-1.5">
                <span>✅</span> Demonstrated Strengths
              </h3>
              <ul className="space-y-2">
                {report.strengths.map((s, i) => (
                  <li key={i} className="text-xs text-[#334155] dark:text-surface-200 flex gap-2">
                    <span className="text-emerald-500">•</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {report.weaknesses?.length > 0 && (
            <div className="glass-card p-5">
              <h3 className="font-semibold text-sm text-amber-600 dark:text-amber-400 mb-3 flex items-center gap-1.5">
                <span>⚠️</span> Identified Knowledge Gaps
              </h3>
              <ul className="space-y-2">
                {report.weaknesses.map((w, i) => (
                  <li key={i} className="text-xs text-[#334155] dark:text-surface-200 flex gap-2">
                    <span className="text-amber-500">•</span>
                    <span>{w}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Recommendations & Limitations */}
        <div className="grid sm:grid-cols-2 gap-4">
          {report.recommendations?.length > 0 && (
            <div className="glass-card p-5">
              <h3 className="font-semibold text-sm text-primary-600 dark:text-primary-400 mb-3 flex items-center gap-1.5">
                <span>💡</span> Improvement Recommendations
              </h3>
              <ul className="space-y-2">
                {report.recommendations.map((r, i) => (
                  <li key={i} className="text-xs text-[#334155] dark:text-surface-200 flex gap-2">
                    <span className="text-primary-500">•</span>
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {report.assessmentLimitations?.length > 0 && (
            <div className="glass-card p-5">
              <h3 className="font-semibold text-sm text-[#64748B] dark:text-surface-400 mb-3 flex items-center gap-1.5">
                <span>ℹ️</span> Assessment Constraints & Limitations
              </h3>
              <ul className="space-y-2">
                {report.assessmentLimitations.map((lim, i) => (
                  <li key={i} className="text-xs text-[#64748B] dark:text-surface-400 flex gap-2">
                    <span className="text-surface-500">•</span>
                    <span>{lim}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Detailed Question & Answer Breakdown */}
        {report.questionSummaries?.length > 0 && (
          <div className="space-y-4 pt-2">
            <h2 className="text-lg font-bold text-[#172033] dark:text-white tracking-tight flex items-center gap-2">
              <span>Detailed Question & Answer Audit</span>
              <span className="text-xs text-[#64748B] dark:text-surface-400 font-normal">
                ({report.questionSummaries.length} questions evaluated)
              </span>
            </h2>

            <div className="space-y-4">
              {report.questionSummaries.map((q) => (
                <div key={q.questionNumber} className="glass-card p-5 sm:p-6 space-y-4 text-left">
                  {/* Question Header */}
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 border-b border-surface-200 dark:border-surface-700/50 pb-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold font-mono text-primary-600 dark:text-primary-400">
                          Q{q.questionNumber}
                        </span>
                        {q.isFollowUp && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/40 font-mono">
                            Adaptive Follow-up (re: Q{q.parentQuestionNumber})
                          </span>
                        )}
                        {q.followUpType && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-surface-100 dark:bg-surface-800 text-[#64748B] dark:text-surface-400 border border-surface-200 dark:border-surface-700 uppercase">
                            {q.followUpType}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-[#172033] dark:text-white leading-relaxed">
                        {q.questionText}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span className={`text-lg font-bold font-display ${getScoreColor(q.score)}`}>
                        {q.score}/10
                      </span>
                    </div>
                  </div>

                  {/* Candidate Answer */}
                  {q.answerText && (
                    <div className="bg-surface-50 dark:bg-surface-900/60 rounded-xl p-3.5 border border-surface-200 dark:border-surface-800">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-surface-400 block mb-1">
                        Candidate's Submitted Answer
                      </span>
                      <p className="text-xs text-[#334155] dark:text-surface-200 font-mono leading-relaxed whitespace-pre-wrap">
                        {q.answerText}
                      </p>
                    </div>
                  )}

                  {/* Rubric Criteria Dimensions */}
                  {q.criteria?.length > 0 && (
                    <div className="space-y-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-surface-400 block">
                        Dimensioned Rubric Scores (Backend Weighted)
                      </span>
                      <div className="grid sm:grid-cols-2 gap-2.5">
                        {q.criteria.map((c) => (
                          <div key={c.name} className="bg-surface-50 dark:bg-surface-800/50 border border-surface-200 dark:border-surface-700/40 rounded-lg p-2.5 text-xs">
                            <div className="flex justify-between items-center mb-1">
                              <span className="font-semibold text-[#172033] dark:text-surface-200">{c.label}</span>
                              <span className="text-primary-600 dark:text-primary-400 font-bold">{c.score}/10</span>
                            </div>
                            <p className="text-[11px] text-surface-400 leading-normal">{c.feedback}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Supporting Evidence Quotes */}
                  {q.supportingEvidence?.length > 0 && (
                    <div className="bg-surface-800/30 rounded-lg p-3 border-l-2 border-primary-500">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-surface-400 block mb-1">
                        Candidate Answer Evidence Quotes
                      </span>
                      <ul className="space-y-1">
                        {q.supportingEvidence.map((ev, idx) => (
                          <li key={idx}>
                            <EvidenceCitation evidence={ev} compact />
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Concepts Breakdown */}
                  {(q.correctConcepts?.length > 0 || q.missingConcepts?.length > 0) && (
                    <div className="grid sm:grid-cols-2 gap-3 text-xs">
                      {q.correctConcepts?.length > 0 && (
                        <div className="p-2.5 rounded-lg bg-emerald-950/20 border border-emerald-500/20">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block mb-1">
                            Demonstrated Concepts
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {q.correctConcepts.map((cc, idx) => (
                              <span key={idx} className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 font-mono text-[10px]">
                                {cc}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {q.missingConcepts?.length > 0 && (
                        <div className="p-2.5 rounded-lg bg-amber-950/20 border border-amber-500/20">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 block mb-1">
                            Missing Concepts
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {q.missingConcepts.map((mc, idx) => (
                              <span key={idx} className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 font-mono text-[10px]">
                                {mc}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Suggested Reference Answer */}
                  {q.suggestedReferenceAnswer && (
                    <div className="p-3 rounded-lg bg-primary-950/20 border border-primary-500/30 text-xs">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-primary-400 block mb-1">
                        Suggested Benchmark Answer
                      </span>
                      <p className="text-[#334155] dark:text-surface-300 leading-relaxed font-sans">
                        {q.suggestedReferenceAnswer}
                      </p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Action Controls */}
        <div className="flex flex-wrap gap-3 justify-center pt-4">
          <button
            onClick={() => {
              setState(STATES.SETUP);
              setInterview(null);
              setReport(null);
            }}
            className="btn-primary px-6 py-2.5 text-sm font-semibold"
          >
            Practice Another Interview
          </button>
          <button
            onClick={() => navigate(`/reports?type=ai&id=${report.interviewId}`)}
            className="btn-secondary px-6 py-2.5 text-sm font-semibold"
          >
            Save & View in Reports
          </button>
          <button
            onClick={() => navigate('/dashboard')}
            className="btn-secondary px-6 py-2.5 text-sm font-semibold"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    </div>
  );

  return null;
}
