import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { interviewAPI, interviewConfigAPI, blueprintAPI, integrityAPI } from '../api';
import { INTERVIEW_CATEGORIES, getScoreColor } from '../utils/constants';
import LoadingSpinner from '../components/common/LoadingSpinner';
import PageHeader from '../components/layout/PageHeader';
import EvidenceCitation from '../components/common/EvidenceCitation';
import TransparentAssessmentCard from '../components/common/TransparentAssessmentCard';
import PreAssessmentInstructions from '../components/interview/PreAssessmentInstructions';
import VerifiedMonitoringBar from '../components/interview/VerifiedMonitoringBar';
import useVerifiedProctoring from '../hooks/useVerifiedProctoring';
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
  HiOutlineX,
} from 'react-icons/hi';

const STATES = { SETUP: 'setup', PREFLIGHT: 'preflight', LOADING: 'loading', ACTIVE: 'active', EVALUATING: 'evaluating', RESULT: 'result', COMPLETE: 'complete' };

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
    blueprintCompetencies: [],
    durationMinutes: 30,
    careerTrack: 'UNSPECIFIED',
    experienceLevel: 'UNSPECIFIED',
    blueprintId: location.state?.blueprintId || null,
    blueprintTitle: location.state?.blueprintTitle || '',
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

  // Mode A (practice) vs Mode B (verified) Assessment Integrity state
  const [assessmentMode, setAssessmentMode] = useState('practice');
  const [integrityPolicy, setIntegrityPolicy] = useState(null);
  const [myAttempts, setMyAttempts] = useState([]);
  const [reassessmentFromAttemptId, setReassessmentFromAttemptId] = useState(null);
  const [verifiedAttempt, setVerifiedAttempt] = useState(null);
  const [verifiedTiming, setVerifiedTiming] = useState(null);
  const [initialScreenStream, setInitialScreenStream] = useState(null);
  const [initialMediaStream, setInitialMediaStream] = useState(null);

  const completeRef = useRef(null);

  const proctoring = useVerifiedProctoring({
    enabled: Boolean(
      (state === STATES.ACTIVE || state === STATES.RESULT || state === STATES.EVALUATING) &&
        interview?.assessmentMode === 'verified' &&
        (verifiedAttempt?._id || interview?.integrityAttemptId)
    ),
    attemptId: verifiedAttempt?._id || interview?.integrityAttemptId || null,
    policy: verifiedAttempt?.policySnapshot || integrityPolicy,
    initialTiming: verifiedTiming,
    initialScreenStream,
    initialMediaStream,
    onTimeExpired: () => completeRef.current?.(),
  });

  // Check for any existing active session and fetch role-aware recommendations on mount
  useEffect(() => {
    let isMounted = true;
    const initInterviewSetup = async () => {
      try {
        const [activeRes, configRes, policyRes, myAttemptsRes] = await Promise.allSettled([
          interviewAPI.getActive(),
          interviewConfigAPI.getRecommended(),
          integrityAPI.getPolicy(),
          integrityAPI.getMyAttempts(),
        ]);

        if (!isMounted) return;

        if (activeRes.status === 'fulfilled' && activeRes.value?.data?.data?.active) {
          setActiveSession(activeRes.value.data.data.active);
        }

        if (policyRes.status === 'fulfilled' && policyRes.value?.data?.data?.policy) {
          setIntegrityPolicy(policyRes.value.data.data.policy);
        }

        let fetchedAttempts = [];
        if (myAttemptsRes.status === 'fulfilled' && Array.isArray(myAttemptsRes.value?.data?.data?.attempts)) {
          fetchedAttempts = myAttemptsRes.value.data.data.attempts;
          setMyAttempts(fetchedAttempts);
        }

        const searchParams = new URLSearchParams(location.search);
        const queryReassessmentFrom = searchParams.get('reassessmentFrom');
        const matchedReassessment = queryReassessmentFrom
          ? fetchedAttempts.find(
              (a) =>
                a._id === queryReassessmentFrom &&
                ['REASSESSMENT_APPROVED', 'REASSESSMENT_REQUIRED'].includes(a.reviewStatus) &&
                !a.adminDecision?.approvedNewInterviewId
            )
          : null;

        if (configRes.status === 'fulfilled' && configRes.value?.data?.data) {
          const cfgData = configRes.value.data.data;
          setRoleAwareConfig(cfgData);
          const primary = cfgData.primaryConfiguration;
          const summary = cfgData.candidateSummary || {};

          // Check if location.state supplied category, role, or custom question (e.g. from Resume Page)
          const passedCategory = location.state?.category;
          const passedRole = location.state?.role;
          const passedCustomQuestion = location.state?.customQuestion;
          const queryBlueprintId =
            searchParams.get('blueprintId') || location.state?.blueprintId || null;

          let loadedBlueprint = null;
          if (queryBlueprintId) {
            try {
              const bpRes = await blueprintAPI.getById(queryBlueprintId);
              loadedBlueprint = bpRes?.data?.data?.blueprint || null;
            } catch {
              // Ignore invalid/unowned blueprint query parameter safely
            }
          }
          if (!isMounted) return;

          const blueprintComps = loadedBlueprint
            ? [...new Set([...(loadedBlueprint.technicalCompetencies || []), ...(loadedBlueprint.behavioralCompetencies || [])])]
            : [];

          if (primary) {
            setSelectedTypeObj(primary);
            setSetup((prev) => ({
              ...prev,
              category: passedCategory || primary.geminiCategory || primary.interviewTypeLabel,
              role: passedRole || loadedBlueprint?.targetRole || prev.role || summary?.targetRole || primary.targetRole || 'Software Engineer',
              customQuestion: passedCustomQuestion || prev.customQuestion || null,
              difficulty: primary.defaultDifficulty,
              totalQuestions: primary.defaultQuestionCount,
              durationMinutes: primary.defaultDuration,
              configurationId: primary.id,
              interviewType: primary.interviewTypeId,
              competencies: primary.competencies || [],
              blueprintCompetencies: blueprintComps,
              blueprintId: loadedBlueprint?._id || null,
              blueprintTitle: loadedBlueprint?.title || '',
              careerTrack: summary?.careerTrack || primary.careerTrack || 'UNSPECIFIED',
              experienceLevel: summary?.experienceLevel || primary.experienceLevel || 'UNSPECIFIED',
            }));
          } else if (summary || loadedBlueprint) {
            setSelectedTypeObj(null);
            setSetup((prev) => ({
              ...prev,
              configurationId: null,
              interviewType: null,
              competencies: [],
              blueprintCompetencies: blueprintComps,
              blueprintId: loadedBlueprint?._id || null,
              blueprintTitle: loadedBlueprint?.title || '',
              category: passedCategory || prev.category,
              role: passedRole || loadedBlueprint?.targetRole || prev.role || summary?.targetRole || '',
              customQuestion: passedCustomQuestion || prev.customQuestion || null,
              careerTrack: summary?.careerTrack || 'UNSPECIFIED',
              experienceLevel: summary?.experienceLevel || 'UNSPECIFIED',
            }));
          }
        }

        if (matchedReassessment) {
          const origIv = matchedReassessment.interviewId || {};
          setReassessmentFromAttemptId(matchedReassessment._id);
          setAssessmentMode('verified');
          setSetup((prev) => ({
            ...prev,
            category: origIv.category || prev.category,
            role: origIv.role || prev.role,
            difficulty: origIv.difficulty || prev.difficulty,
            totalQuestions: origIv.totalQuestions || prev.totalQuestions,
            durationMinutes: origIv.targetDurationMinutes || prev.durationMinutes,
          }));
        }
      } catch (err) {
        console.debug('Interview bootstrap note:', err.message);
      }
    };

    initInterviewSetup();
    return () => { isMounted = false; };
  }, [location.state, location.search]);

  const getDraftKey = (interviewId, qNumber) =>
    interviewId && qNumber ? `mavi_draft_${interviewId}_${qNumber}` : null;

  const restoreDraftForQuestion = (interviewObj, qObj) => {
    try {
      const key = getDraftKey(interviewObj?._id, qObj?.questionNumber);
      if (key) {
        const saved = localStorage.getItem(key);
        if (saved) setAnswer(saved);
      }
    } catch {
      // Ignore storage read issues cleanly
    }
  };

  const clearDraftForQuestion = (interviewObj, qObj) => {
    try {
      const key = getDraftKey(interviewObj?._id, qObj?.questionNumber);
      if (key) localStorage.removeItem(key);
    } catch {
      // Ignore storage clear issues cleanly
    }
  };

  const handleResumeActive = () => {
    if (!activeSession) return;
    setInterview(activeSession.interview);
    if (activeSession.interview?.assessmentMode === 'verified') {
      setAssessmentMode('verified');
      setVerifiedAttempt(activeSession.attempt || null);
      setVerifiedTiming(activeSession.timing || null);
    }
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
    restoreDraftForQuestion(activeSession.interview, activeSession.currentQuestion);
    setState(STATES.ACTIVE);
  };

  const handleCancelActive = async () => {
    if (!activeSession) return;
    setCancelling(true);
    try {
      await interviewAPI.cancel(activeSession.interview._id);
      proctoring.stopAllCaptureTracks();
      setActiveSession(null);
      setVerifiedAttempt(null);
      setVerifiedTiming(null);
      setInitialScreenStream(null);
      setInitialMediaStream(null);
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

  const buildStartPayload = (modeOverride = assessmentMode, consentPayload = null) => {
    const trimmedRole = setup.role.trim();
    return {
      category: setup.category,
      role: trimmedRole,
      difficulty: setup.difficulty,
      totalQuestions: Number(setup.totalQuestions),
      configurationId: setup.configurationId || selectedTypeObj?.id || null,
      interviewType: setup.interviewType || selectedTypeObj?.interviewTypeId || null,
      competencies: setup.competencies?.length ? setup.competencies : (selectedTypeObj?.competencies || []),
      assessmentMode: modeOverride,
      ...(consentPayload ? { integrityConsent: consentPayload } : {}),
      ...(setup.blueprintId ? { blueprintId: setup.blueprintId } : {}),
      ...(setup.customQuestion ? { customQuestion: setup.customQuestion } : {}),
      ...(selectedTypeObj || setup.interviewType || setup.configurationId
        ? { durationMinutes: Number(setup.durationMinutes || selectedTypeObj?.defaultDuration || 30) }
        : { durationMinutes: Number(setup.durationMinutes || 30) }),
      ...(setup.careerTrack && setup.careerTrack !== 'UNSPECIFIED'
        ? { careerTrack: setup.careerTrack }
        : {}),
      ...(setup.experienceLevel && setup.experienceLevel !== 'UNSPECIFIED'
        ? { experienceLevel: setup.experienceLevel }
        : {}),
    };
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

    // Mode B: Never start timer or activate permissions before explicit Pre-Assessment Instructions
    if (assessmentMode === 'verified') {
      if (!integrityPolicy) {
        try {
          const pRes = await integrityAPI.getPolicy();
          setIntegrityPolicy(pRes.data?.data?.policy || {});
        } catch {
          setIntegrityPolicy({});
        }
      }
      setStartError(null);
      setState(STATES.PREFLIGHT);
      window.scrollTo?.({ top: 0 });
      return;
    }

    setIsStarting(true);
    const payload = buildStartPayload('practice', null);

    try {
      setStartError(null);
      const res = await interviewAPI.start(payload);
      setVerifiedAttempt(null);
      setVerifiedTiming(null);
      setInterview(res.data.data.interview);
      setQuestion(res.data.data.currentQuestion);
      restoreDraftForQuestion(res.data.data.interview, res.data.data.currentQuestion);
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
        } catch {
          // Ignore secondary active session reload errors
        }
      }
    } finally {
      setIsStarting(false);
    }
  };

  const handleConfirmedVerifiedStart = async ({ screenStream, mediaStream, consentPayload }) => {
    setIsStarting(true);
    try {
      setStartError(null);
      const res = reassessmentFromAttemptId
        ? await integrityAPI.startApprovedReassessment(reassessmentFromAttemptId, consentPayload)
        : await interviewAPI.start(buildStartPayload('verified', consentPayload));

      const data = res.data?.data || {};
      setInitialScreenStream(screenStream || null);
      setInitialMediaStream(mediaStream || null);
      setVerifiedAttempt(data.attempt || null);
      setVerifiedTiming(data.timing || null);
      setReassessmentFromAttemptId(null);
      setInterview(data.interview);
      setQuestion(data.currentQuestion);
      restoreDraftForQuestion(data.interview, data.currentQuestion);
      setState(STATES.ACTIVE);
      window.scrollTo?.({ top: 0 });
    } catch (err) {
      screenStream?.getTracks?.().forEach((t) => t.stop());
      mediaStream?.getTracks?.().forEach((t) => t.stop());
      const msg =
        err.response?.data?.message || 'Failed to start verified assessment session.';
      toast.error(msg);
      setStartError(msg);
      setState(STATES.SETUP);
    } finally {
      setIsStarting(false);
    }
  };

  const handleSubmit = async () => {
    if (interview?.assessmentMode === 'verified' && proctoring.isPaused) {
      toast.error(
        'Assessment is currently paused due to a mandatory interruption. Resume screen sharing or connectivity to continue.'
      );
      return;
    }
    if (!answer.trim()) return toast.error('Please write your answer');
    const submittedText = answer.trim();
    if (submittedText.length < 5) return toast.error('Answer must be at least 5 characters');
    setState(STATES.EVALUATING);
    try {
      const res = await interviewAPI.submitAnswer(interview._id, {
        answerText: submittedText,
        questionId: question?.questionId || question?._id,
      });
      clearDraftForQuestion(interview, question);
      if (res.data?.data?.timing) {
        proctoring.syncTimingFromResult(res.data.data);
      }
      setEvaluation({
        ...res.data.data,
        submittedAnswerText: submittedText,
      });
      setIsRefExpanded(false);
      setState(STATES.RESULT);
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to submit answer';
      if (err.response?.data?.code === 'ASSESSMENT_TIME_EXPIRED') {
        toast.error('Assessment time expired. Finalizing submitted answers...');
        handleComplete(interview?._id);
        return;
      }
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
    restoreDraftForQuestion(interview, evaluation.nextQuestion);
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
      proctoring.stopAllCaptureTracks();
      initialScreenStream?.getTracks?.().forEach((t) => t.stop());
      initialMediaStream?.getTracks?.().forEach((t) => t.stop());
      setInitialScreenStream(null);
      setInitialMediaStream(null);
      setReport(res.data.data.report);
      setActiveSession(null);
      setState(STATES.COMPLETE);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to complete interview');
      setState(STATES.RESULT);
    }
  };

  useEffect(() => {
    completeRef.current = () => {
      if (interview?._id) handleComplete(interview._id);
    };
  });

  useEffect(() => {
    return () => {
      initialScreenStream?.getTracks?.().forEach((t) => t.stop());
      initialMediaStream?.getTracks?.().forEach((t) => t.stop());
    };
  }, [initialScreenStream, initialMediaStream]);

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
      <div className="page-container">
        <div className="max-w-4xl mx-auto">
          <PageHeader
            title="Role-Aware Interview Configuration"
            subtitle="Personalized AI mock interview calibrated to your professional career track, target role, and experience tier."
          />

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
                    : 'glass-surface-strong border-[var(--glass-border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2.5 h-2.5 rounded-full animate-pulse ${
                        isCompletedQuestions ? 'bg-emerald-600' : 'bg-[var(--btn-primary-bg)]'
                      }`}
                    />
                    <span
                      className={`text-xs font-bold uppercase tracking-wider ${
                        isCompletedQuestions
                          ? 'text-emerald-900 dark:text-emerald-300'
                          : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {isCompletedQuestions ? 'All Questions Answered' : 'In-Progress Interview Found'}
                    </span>
                  </div>
                  <span
                    className={`text-xs font-medium px-2 py-0.5 rounded capitalize border ${
                      isCompletedQuestions
                        ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                        : 'bg-[var(--glass-surface-strong)] text-[var(--text-primary)] border-[var(--glass-border-strong)]'
                    }`}
                  >
                    {activeSession.interview.category} · {activeSession.interview.difficulty}
                  </span>
                </div>
                <p
                  className={`text-sm mb-3.5 ${
                    isCompletedQuestions
                      ? 'text-emerald-900 dark:text-surface-200'
                      : 'text-[var(--text-primary)]'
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
            <div className="mb-6 p-4 rounded-2xl glass-card flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm shadow-xs text-white ${
                    isNonTech
                      ? 'bg-amber-600 dark:bg-amber-500'
                      : isTechnicalTrack
                        ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]'
                        : 'bg-[var(--glass-surface-strong)] text-[var(--text-primary)] border border-[var(--glass-border)]'
                  }`}
                >
                  {isNonTech ? 'NT' : isTechnicalTrack ? 'TC' : 'UN'}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-sm font-bold text-[var(--text-primary)]">
                      {setup.role || candidateSummary.targetRole}
                    </h2>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                        isNonTech
                          ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                          : isTechnicalTrack
                            ? 'bg-[var(--glass-surface-strong)] text-[var(--text-primary)] border-[var(--glass-border-strong)]'
                            : 'bg-[var(--glass-surface)] text-[var(--text-secondary)] border-[var(--glass-border)]'
                      }`}
                    >
                      {isNonTech
                        ? 'Non-Technical Career Track'
                        : isTechnicalTrack
                          ? 'Technical Career Track'
                          : 'Profile Track Pending'}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Experience Tier: <span className="font-semibold text-slate-800 dark:text-slate-200">{candidateSummary.experienceLabel}</span>
                  </p>
                </div>
              </div>
              <Link
                to="/profile"
                className="text-xs font-semibold text-[var(--text-primary)] hover:underline flex items-center gap-1 shrink-0"
              >
                Change Role / Track →
              </Link>
            </div>
          )}

          {/* Main Configuration Card */}
          <div className="glass-card p-6 sm:p-8 space-y-7">
            {setup.blueprintId && (
              <div className="bg-[var(--accent-subtle)] border border-[var(--accent-border)] rounded-lg p-3.5 text-xs text-[var(--text-primary)] flex items-center justify-between gap-3">
                <div>
                  <span className="font-semibold text-[var(--accent-primary)]">
                    Linked Preparation Blueprint Active:
                  </span>{' '}
                  <span className="font-medium">{setup.blueprintTitle || setup.role}</span>
                  {(setup.blueprintCompetencies?.length > 0 ? setup.blueprintCompetencies : setup.competencies)?.length > 0 && (
                    <span className="text-[var(--text-muted)] ml-2">
                      ({(setup.blueprintCompetencies?.length > 0 ? setup.blueprintCompetencies : setup.competencies).slice(0, 3).join(', ')}
                      {(setup.blueprintCompetencies?.length > 0 ? setup.blueprintCompetencies : setup.competencies).length > 3 ? '...' : ''})
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSetup((prev) => ({ ...prev, blueprintId: null, blueprintTitle: '' }))}
                  className="text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] underline shrink-0"
                >
                  Clear Blueprint
                </button>
              </div>
            )}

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

            {/* Assessment Mode Selector (Mode A Practice vs Mode B Verified) */}
            <div className="space-y-2.5 pb-2 border-b border-[var(--border-color)]">
              {reassessmentFromAttemptId && (
                <div className="p-3.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-semibold text-emerald-800 dark:text-emerald-300">
                      Approved Reassessment Slot Active:
                    </span>{' '}
                    <span className="text-[var(--text-secondary)]">
                      Launching a fresh equivalent Verified Assessment while preserving your previous attempt untouched.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReassessmentFromAttemptId(null)}
                    className="text-[var(--text-muted)] hover:text-[var(--text-primary)] underline"
                  >
                    Cancel Reassessment Link
                  </button>
                </div>
              )}

              {!reassessmentFromAttemptId && myAttempts.some((a) => a.adminDecision?.reassessmentSlotAvailable && !a.adminDecision?.approvedNewInterviewId) && (
                <div className="p-3 rounded-lg border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-950/25 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[var(--text-primary)] font-medium">
                    You have an approved reassessment slot ready to launch.
                  </span>
                  {(() => {
                    const slot = myAttempts.find((a) => a.adminDecision?.reassessmentSlotAvailable && !a.adminDecision?.approvedNewInterviewId);
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          const origIv = slot.interviewId || {};
                          setReassessmentFromAttemptId(slot._id);
                          setAssessmentMode('verified');
                          setSetup((prev) => ({
                            ...prev,
                            category: origIv.category || prev.category,
                            role: origIv.role || prev.role,
                            difficulty: origIv.difficulty || prev.difficulty,
                            totalQuestions: origIv.totalQuestions || prev.totalQuestions,
                            durationMinutes: origIv.targetDurationMinutes || prev.durationMinutes,
                          }));
                        }}
                        className="px-2.5 py-1 rounded bg-sky-600 hover:bg-sky-700 text-white font-semibold"
                      >
                        Load Reassessment Setup
                      </button>
                    );
                  })()}
                </div>
              )}

              <div className="flex items-center justify-between">
                <div>
                  <label className="block text-sm font-semibold text-[var(--text-primary)]">
                    Assessment Mode
                  </label>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Practice freely with zero monitoring or enter Verified Assessment Mode with transparent integrity controls.
                  </p>
                </div>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-color)] text-[var(--text-primary)]">
                  {assessmentMode === 'verified' ? 'Mode B: Verified' : 'Mode A: Practice'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Assessment Mode">
                <button
                  type="button"
                  role="radio"
                  aria-checked={assessmentMode === 'practice'}
                  disabled={isStarting || Boolean(reassessmentFromAttemptId)}
                  onClick={() => setAssessmentMode('practice')}
                  className={`p-3.5 rounded-lg text-left border transition-all ${
                    assessmentMode === 'practice'
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-subtle)] text-[var(--text-primary)] ring-1 ring-[var(--accent-primary)]/30'
                      : 'border-[var(--border-color)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                  } disabled:opacity-60`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      Mode A — Practice Mode
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                      Unrestricted
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
                    Free learning experience. No screen sharing, fullscreen lock, or proctoring required.
                  </p>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={assessmentMode === 'verified'}
                  disabled={isStarting}
                  onClick={() => setAssessmentMode('verified')}
                  className={`p-3.5 rounded-lg text-left border transition-all ${
                    assessmentMode === 'verified'
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-subtle)] text-[var(--text-primary)] ring-1 ring-[var(--accent-primary)]/30'
                      : 'border-[var(--border-color)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
                  } disabled:opacity-60`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                      <HiOutlineShieldCheck className="w-4 h-4 text-[var(--accent-primary)]" />
                      <span>Mode B — Verified Assessment</span>
                    </span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                      Monitored
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
                    Includes preflight instructions, explicit consent, server timer, screen-share check, and audit trail.
                  </p>
                </button>
              </div>
            </div>

            {/* 1. Interview Modality Selection */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <div>
                  <label className="block text-sm font-semibold text-[var(--text-primary)]">
                    Interview Modality & Topic <span className="text-rose-500">*</span>
                  </label>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Select a practice focus tailored to your target role and career track.
                  </p>
                </div>
                {setup.category && (
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[var(--glass-surface-strong)] text-[var(--text-primary)] border border-[var(--glass-border-strong)]">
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
                              ? 'glass-surface-strong text-[var(--text-primary)] border-[var(--glass-border-strong)] ring-2 ring-neutral-500/20 shadow-xs'
                              : 'glass-surface text-[var(--text-secondary)] border-[var(--glass-border)] hover:bg-[var(--glass-hover)] hover:border-[var(--glass-border-strong)]'
                          } disabled:opacity-50 disabled:cursor-not-allowed`}
                        >
                          <div className="flex items-start justify-between gap-2 mb-1.5">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm text-[var(--text-primary)]">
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
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[var(--glass-surface-strong)] text-[var(--text-primary)] border border-[var(--glass-border-strong)]">
                                  Recommended
                                </span>
                              )}
                              {isSelected ? (
                                <span className="w-4 h-4 rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] flex items-center justify-center">
                                  <HiOutlineCheck className="w-3 h-3 stroke-[2.5]" />
                                </span>
                              ) : (
                                <span className="w-4 h-4 rounded-full border border-surface-300 dark:border-surface-600 group-hover:border-surface-400" />
                              )}
                            </div>
                          </div>
                          <p className="text-xs text-[var(--text-muted)] line-clamp-2 leading-relaxed">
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
                      className="text-xs font-semibold text-[var(--text-primary)] hover:underline flex items-center gap-1 pt-1"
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
                            ? 'glass-surface-strong text-[var(--text-primary)] border-[var(--glass-border-strong)] ring-2 ring-neutral-500/20 shadow-xs font-semibold'
                            : 'glass-surface text-[var(--text-secondary)] border-[var(--glass-border)] hover:bg-[var(--glass-hover)] hover:border-[var(--glass-border-strong)]'
                        } disabled:opacity-50 disabled:cursor-not-allowed`}
                      >
                        <span className="truncate">{c}</span>
                        {isSelected ? (
                          <span className="shrink-0 w-4 h-4 rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] flex items-center justify-center ml-1.5">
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
              <div className="p-4 rounded-xl glass-surface-subtle">
                <div className="flex items-center gap-2 mb-2">
                  <HiOutlineShieldCheck className="w-4 h-4 text-primary-600 dark:text-primary-400 shrink-0" />
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                    Evaluated Competencies for {selectedTypeObj?.interviewTypeLabel || setup.category}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2 mt-2">
                  {(selectedTypeObj?.competencies || setup.competencies || []).map((comp) => (
                    <span
                      key={comp}
                      className="text-xs font-medium px-2.5 py-1 rounded-lg glass-surface border border-[var(--glass-border)] text-[var(--text-secondary)] flex items-center gap-1.5 shadow-2xs"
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
                <label htmlFor="target-role-input" className="block text-sm font-semibold text-[var(--text-primary)]">
                  Target Role <span className="text-rose-500">*</span>
                </label>
                <span className="text-xs text-[var(--text-muted)]">Used by AI to calibrate question context</span>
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
                  <label className="block text-sm font-semibold text-[var(--text-primary)]">
                    Difficulty Level <span className="text-rose-500">*</span>
                  </label>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Calibrated for {candidateSummary?.experienceLabel || 'your experience tier'}.
                  </p>
                </div>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full capitalize glass-surface-subtle text-[var(--text-primary)]">
                  Selected: {setup.difficulty}
                </span>
              </div>

              <div
                className={`grid grid-cols-1 gap-3 ${
                  filteredDiffConfigs.length === 1
                    ? 'sm:grid-cols-1'
                    : filteredDiffConfigs.length === 2
                    ? 'sm:grid-cols-2'
                    : filteredDiffConfigs.length === 3
                    ? 'sm:grid-cols-3'
                    : 'sm:grid-cols-4'
                }`}
              >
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
                          : 'glass-surface text-[var(--text-secondary)] border-[var(--glass-border)] hover:bg-[var(--glass-hover)] hover:border-[var(--glass-border-strong)]'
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
                      <p className={`text-xs ${isSelected ? 'opacity-90' : 'text-[var(--text-muted)]'} mt-0.5 leading-relaxed font-normal`}>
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
                <label className="block text-sm font-semibold text-[var(--text-primary)] mb-1.5">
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
                            ? 'glass-surface-strong text-[var(--text-primary)] border-[var(--glass-border-strong)] font-bold ring-2 ring-neutral-500/20'
                            : 'glass-surface text-[var(--text-secondary)] border-[var(--glass-border)] hover:border-[var(--glass-border-strong)]'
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
                <label className="block text-sm font-semibold text-[var(--text-primary)] mb-1.5">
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
                            ? 'glass-surface-strong text-[var(--text-primary)] border-[var(--glass-border-strong)] font-bold ring-2 ring-neutral-500/20'
                            : 'glass-surface text-[var(--text-secondary)] border-[var(--glass-border)] hover:border-[var(--glass-border-strong)]'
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
                    <span>
                      {reassessmentFromAttemptId
                        ? `Start Reassessment Preflight (${setup.totalQuestions} Questions · ${setup.durationMinutes || 30}m)`
                        : assessmentMode === 'verified'
                          ? `Proceed to Verified Assessment Instructions (${setup.totalQuestions} Questions · ${setup.durationMinutes || 30}m)`
                          : `Launch AI Practice Interview (${setup.totalQuestions} Questions · ${setup.durationMinutes || 30}m)`}
                    </span>
                  </>
                )}
              </button>

              {isStarting && (
                <div className="mt-3 p-3.5 rounded-xl glass-surface-strong border border-[var(--glass-border-strong)] text-center animate-fade-in">
                  <p className="text-xs text-[var(--text-primary)] font-medium flex items-center justify-center gap-1.5">
                    <HiOutlineSparkles className="w-4 h-4 text-[var(--text-primary)] shrink-0" />
                    <span>Generating questions via Gemini AI for <strong>{setup.role || 'your role'}</strong> ({setup.category})...</span>
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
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

  // ── PREFLIGHT (VERIFIED ASSESSMENT MODE) ──
  if (state === STATES.PREFLIGHT) {
    const matchedOrig = reassessmentFromAttemptId
      ? myAttempts.find((a) => a._id === reassessmentFromAttemptId)
      : null;
    const nextAttemptNum = matchedOrig ? (matchedOrig.attemptNumber || 1) + 1 : 1;
    return (
      <PreAssessmentInstructions
        assessmentTitle={`${setup.role || 'AI Assessment'} · ${setup.category}`}
        durationMinutes={Number(setup.durationMinutes || 30)}
        totalQuestions={Number(setup.totalQuestions || 5)}
        attemptNumber={nextAttemptNum}
        policy={integrityPolicy || {}}
        isSubmitting={isStarting}
        onConfirmStart={handleConfirmedVerifiedStart}
        onSwitchToPractice={() => {
          setAssessmentMode('practice');
          setReassessmentFromAttemptId(null);
          setState(STATES.SETUP);
          toast.success('Switched to unrestricted Practice Mode.');
        }}
        onCancel={() => setState(STATES.SETUP)}
      />
    );
  }

  // ── LOADING ──
  if (state === STATES.LOADING) return <LoadingSpinner size="lg" text="Preparing your interview..."/>;

  // ── ACTIVE ──
  if (state === STATES.ACTIVE) return (
    <div className="page-container animate-fade-in">
      <div className="max-w-3xl mx-auto">
        {interview?.assessmentMode === 'verified' && (
          <VerifiedMonitoringBar
            attemptNumber={interview?.attemptNumber || verifiedAttempt?.attemptNumber || 1}
            remainingSeconds={proctoring.remainingSeconds}
            screenShareStatus={proctoring.screenShareStatus}
            fullscreenStatus={proctoring.fullscreenStatus}
            cameraStatus={proctoring.cameraStatus}
            microphoneStatus={proctoring.microphoneStatus}
            networkStatus={proctoring.networkStatus}
            isPaused={proctoring.isPaused}
            pauseReason={proctoring.pauseReason}
            warningCount={proctoring.warningCount}
            activeWarning={proctoring.activeWarning}
            onResumeScreenShare={proctoring.resumeScreenShare}
            onReenterFullscreen={proctoring.reenterFullscreen}
            onAcknowledgeWarning={proctoring.acknowledgeActiveWarning}
          />
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="badge-primary">Q{question?.questionNumber || 1}/{question?.totalQuestions || interview?.totalQuestions || 5}</div>
            {question?.questionType && (
              <span className="text-[11px] px-2.5 py-0.5 rounded-full glass-surface-subtle text-[var(--text-secondary)] font-mono">
                {String(question.questionType).replace(/_/g, ' ')}
              </span>
            )}
            {question?.competency && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700/50 font-medium">
                {question.competency}
              </span>
            )}
            {question?.isFollowUp && (
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-[var(--glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border-strong)] font-medium">
                Adaptive Follow-up {question.parentQuestionNumber ? `(re: Q${question.parentQuestionNumber})` : ''}
              </span>
            )}
          </div>
          <span className="text-xs sm:text-sm text-[var(--text-muted)]">
            {interview?.role ? `${interview.role} · ` : ''}{interview?.category} · {question?.difficulty || interview?.difficulty}
            {question?.estimatedTimeSeconds ? ` · ~${Math.max(1, Math.round(question.estimatedTimeSeconds / 60))}m` : ''}
          </span>
        </div>

        {question?.isFollowUp && question?.followUpReason && (
          <div className="mb-4 px-4 py-2.5 rounded-xl glass-surface-subtle border border-[var(--glass-border)] text-xs text-[var(--text-primary)]">
            <span className="font-semibold text-[var(--text-primary)]">Contextual Focus:</span> {question.followUpReason}
          </div>
        )}

        <div className="glass-card p-8 mb-6">
          <p className="text-xl font-display font-semibold text-[var(--text-primary)] leading-relaxed">
            {question?.questionText || 'Loading question...'}
          </p>
        </div>
        <div className="glass-card p-6">
          <label className="block text-sm font-semibold text-[var(--text-primary)] mb-2">Your Answer</label>
          <textarea
            className="input-field min-h-[180px] resize-y"
            placeholder="Type your answer here..."
            value={answer}
            onChange={(e) => {
              const val = e.target.value;
              setAnswer(val);
              try {
                const key = getDraftKey(interview?._id, question?.questionNumber);
                if (key) localStorage.setItem(key, val);
              } catch {
                // Ignore localStorage quota failures cleanly
              }
            }}
          />
          <div className="flex justify-between items-center mt-4">
            <span className="text-xs text-[var(--text-muted)]">
              {answer.trim().split(/\s+/).filter(Boolean).length} words
              {interview?.assessmentMode === 'verified' && answer.trim() ? ' · Draft auto-saved locally' : ''}
            </span>
            <button
              onClick={handleSubmit}
              disabled={interview?.assessmentMode === 'verified' && proctoring.isPaused}
              className="btn-primary flex items-center gap-2 disabled:opacity-50"
            >
              <HiOutlineCheck />
              {interview?.assessmentMode === 'verified' && proctoring.isPaused ? 'Paused (Resume Sharing)' : 'Submit Answer'}
            </button>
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
          {interview?.assessmentMode === 'verified' && (
            <VerifiedMonitoringBar
              attemptNumber={interview?.attemptNumber || verifiedAttempt?.attemptNumber || 1}
              remainingSeconds={proctoring.remainingSeconds}
              screenShareStatus={proctoring.screenShareStatus}
              fullscreenStatus={proctoring.fullscreenStatus}
              cameraStatus={proctoring.cameraStatus}
              microphoneStatus={proctoring.microphoneStatus}
              networkStatus={proctoring.networkStatus}
              isPaused={proctoring.isPaused}
              pauseReason={proctoring.pauseReason}
              warningCount={proctoring.warningCount}
              activeWarning={proctoring.activeWarning}
              onResumeScreenShare={proctoring.resumeScreenShare}
              onReenterFullscreen={proctoring.reenterFullscreen}
              onAcknowledgeWarning={proctoring.acknowledgeActiveWarning}
            />
          )}

          {/* ── 1. Top Progress & Rubric Meta Header ── */}
          <div className="glass-card p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold font-mono px-2.5 py-1 rounded-md bg-[var(--glass-surface-strong)] text-[var(--text-primary)] border border-[var(--glass-border-strong)]">
                  Question {qNum} of {totalQ}
                </span>
                {evalData.rubricType && (
                  <span className="text-xs font-semibold px-2.5 py-1 rounded-md glass-surface text-[var(--text-secondary)] border border-[var(--glass-border)] uppercase tracking-wide">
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
              <div className="flex justify-between items-center text-[11px] font-medium text-[var(--text-muted)] mb-1">
                <span>Interview Progress</span>
                <span>{progressPercent}% Complete</span>
              </div>
              <div className="w-full bg-[var(--glass-hover)] h-2 rounded-full overflow-hidden">
                <div
                  className="bg-[var(--btn-primary-bg)] h-full rounded-full transition-all duration-500"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          </div>

          {/* ── 2. Overall Score & Executive Feedback Card ── */}
          <div className="glass-card p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 pb-6 border-b border-surface-200 dark:border-surface-800">
              <div>
                <span className="text-xs uppercase tracking-wider font-bold text-[var(--text-muted)] block mb-1">
                  Overall Score (Backend Weighted)
                </span>
                <div className="flex items-baseline gap-2">
                  <span className={`text-5xl sm:text-6xl font-display font-extrabold ${getScoreColor(evalData.score)}`}>
                    {evalData.score ?? 0}
                  </span>
                  <span className="text-xl sm:text-2xl font-bold text-[var(--text-muted)]">
                    / 10
                  </span>
                  {evalData.rawWeightedScore !== undefined && evalData.rawWeightedScore !== evalData.score && (
                    <span className="text-xs font-mono px-2 py-0.5 rounded glass-surface-subtle text-[var(--text-muted)]">
                      Raw: {evalData.rawWeightedScore}/10
                    </span>
                  )}
                </div>
              </div>

              {/* Confidence methodology explanation */}
              {evalData.confidenceExplanation && (
                <div className="sm:max-w-md glass-surface-subtle rounded-xl p-3 text-left">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)] mb-1">
                    <HiOutlineInformationCircle className="w-3.5 h-3.5 text-primary-500 shrink-0" />
                    <span>Evidence-Based Confidence Audit</span>
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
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
              <p className="text-sm sm:text-base text-[var(--text-primary)] leading-relaxed font-normal">
                {evalData.overallFeedback || evalData.feedback || 'Answer evaluated.'}
              </p>
            </div>
          </div>

          {/* ── 3. Rubric Score Cards (Dimension-wise Weighted Scores) ── */}
          {hasCriteria ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)] flex items-center gap-2">
                  <span>Dimension-Wise Rubric Scores</span>
                  <span className="text-xs font-normal text-[var(--text-muted)]">
                    ({evalData.criteria.length} criteria evaluated)
                  </span>
                </h3>
                <span className="text-xs text-[var(--text-muted)] font-mono">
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
                      className="glass-card rounded-xl p-4 flex flex-col justify-between hover:border-[var(--glass-border-strong)] transition-all"
                    >
                      <div>
                        <div className="flex justify-between items-start gap-2 mb-2">
                          <span className="text-xs font-bold text-[var(--text-primary)] leading-snug">
                            {c.label}
                          </span>
                          <span className="text-[11px] font-mono px-2 py-0.5 rounded glass-surface-subtle text-[var(--text-secondary)] shrink-0">
                            Weight {pct}%
                          </span>
                        </div>

                        {/* Score display & dynamic progress bar */}
                        <div className="space-y-1.5 mb-2.5">
                          <div className="flex justify-between items-baseline">
                            <span className={`text-lg font-bold font-display ${getScoreColor(c.score)}`}>
                              {c.score}/10
                            </span>
                            <span className="text-[11px] font-mono text-[var(--text-muted)]">
                              Contribution: {c.weightedScore !== undefined ? c.weightedScore : Math.round(c.score * c.weight * 100) / 100} pts
                            </span>
                          </div>

                          <div className="w-full bg-[var(--glass-hover)] h-2 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${barColor} transition-all duration-500`}
                              style={{ width: `${Math.min(100, Math.max(5, c.score * 10))}%` }}
                            />
                          </div>
                        </div>

                        {/* Dimension feedback */}
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed mb-3">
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
                <div key={k} className="glass-card rounded-xl p-4 text-center">
                  <p className="text-xs text-[var(--text-muted)] capitalize mb-1">{k}</p>
                  <p className={`text-xl font-bold ${getScoreColor(evalData[k])}`}>{evalData[k] ?? 0}/10</p>
                </div>
              ))}
            </div>
          )}

          {/* ── 4. Concept Analysis (Correct, Missing, Incorrect) ── */}
          {(evalData.correctConcepts?.length > 0 || evalData.missingConcepts?.length > 0 || evalData.incorrectConcepts?.length > 0) && (
            <div className="glass-card p-6 space-y-4">
              <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]">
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
            <div className="glass-card p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)] flex items-center gap-2">
                  <HiOutlineDocumentText className="w-4 h-4 text-primary-500" />
                  <span>Candidate Supporting Evidence Excerpts</span>
                </h3>
                <span className="text-xs text-[var(--text-muted)]">
                  {evalData.supportingEvidence.length} verified {evalData.supportingEvidence.length === 1 ? 'citation' : 'citations'}
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                Direct quotes extracted from your submitted response and verified by our automated scoring pipeline:
              </p>

              <div className="space-y-2.5">
                {evalData.supportingEvidence.map((ev, i) => (
                  <EvidenceCitation key={i} evidence={ev} />
                ))}
              </div>
            </div>
          )}

          {/* ── 5B. Transparent 7-Field Evaluation Criteria ── */}
          {evalData.transparentAssessment && (
            <TransparentAssessmentCard assessment={evalData.transparentAssessment} />
          )}

          {/* ── 6. Benchmark Reference Answer (Collapsible with toggle) ── */}
          {evalData.suggestedReferenceAnswer && (
            <div className="glass-surface-strong rounded-2xl p-6 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <HiOutlineSparkles className="w-5 h-5 text-[var(--text-primary)]" />
                  <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]">
                    Suggested Reference Benchmark Answer
                  </h3>
                </div>

                <button
                  type="button"
                  onClick={() => setIsRefExpanded((prev) => !prev)}
                  className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5 px-3 py-1.5 rounded-lg glass-button"
                >
                  <span>{isRefExpanded ? 'Hide Reference Answer' : 'Show Reference Benchmark Answer'}</span>
                  {isRefExpanded ? <HiOutlineChevronUp className="w-4 h-4" /> : <HiOutlineChevronDown className="w-4 h-4" />}
                </button>
              </div>

              {isRefExpanded ? (
                <div className="mt-3 p-4 sm:p-5 rounded-xl glass-surface-subtle animate-fade-in">
                  <div className="text-xs sm:text-sm text-[var(--text-secondary)] font-sans leading-relaxed whitespace-pre-wrap">
                    {evalData.suggestedReferenceAnswer}
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)] line-clamp-2">
                  {evalData.suggestedReferenceAnswer}
                </p>
              )}
            </div>
          )}

          {/* ── 7. Actionable Improvements & Next Steps ── */}
          {(evalData.improvements?.length > 0 || evalData.suggestions?.length > 0) && (
            <div className="glass-card p-6 space-y-3">
              <div className="flex items-center gap-2">
                <HiOutlineLightBulb className="w-5 h-5 text-amber-500" />
                <h3 className="text-sm font-bold uppercase tracking-wider text-[var(--text-primary)]">
                  Actionable Recommendations & Targeted Improvements
                </h3>
              </div>

              <div className="space-y-2.5">
                {(evalData.improvements || evalData.suggestions).map((item, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-3 p-3 rounded-xl glass-surface-subtle text-xs sm:text-sm text-[var(--text-secondary)]"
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
            <div className="glass-surface-subtle border border-[var(--glass-border)] rounded-xl p-4 text-left">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider mb-1.5">
                <HiOutlineInformationCircle className="w-4 h-4 text-surface-500" />
                <span>Assessment Constraints & Limitations</span>
              </div>
              <ul className="text-xs text-[var(--text-muted)] space-y-1 list-disc list-inside">
                {evalData.evaluationLimitations.map((lim, i) => (
                  <li key={i}>{lim}</li>
                ))}
              </ul>
            </div>
          )}

          {/* ── 9. Contextual Follow-Up Indicator ── */}
          {evaluation?.isFollowUpGenerated && (
            <div className="p-4 sm:p-5 rounded-2xl glass-surface-strong border border-[var(--glass-border-strong)] text-left shadow-xs">
              <div className="flex items-center gap-2 mb-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[var(--btn-primary-bg)] animate-pulse" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
                  Adaptive Deep-Dive Follow-Up Calibrated
                </h4>
              </div>
              <p className="text-xs sm:text-sm text-[var(--text-primary)] mb-2 leading-relaxed">
                The interview engine generated a contextual follow-up question to probe deeper into your technical response.
              </p>
              {evaluation.followUpDetails && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {evaluation.followUpDetails.strategy && (
                    <span className="px-2.5 py-0.5 rounded bg-[var(--glass-hover)] text-[var(--text-primary)] font-mono text-[11px] border border-[var(--glass-border)] font-semibold">
                      Strategy: {evaluation.followUpDetails.strategy}
                    </span>
                  )}
                  {evaluation.followUpDetails.targetDifficulty && (
                    <span className="px-2.5 py-0.5 rounded bg-[var(--glass-hover)] text-[var(--text-primary)] font-mono text-[11px] border border-[var(--glass-border)] capitalize">
                      Target: {evaluation.followUpDetails.targetDifficulty}
                    </span>
                  )}
                  {evaluation.followUpDetails.reason && (
                    <span className="text-[var(--text-muted)] text-xs">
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
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-[var(--text-primary)] mb-2">
            Interview Performance Report
          </h1>
          <div className="flex flex-wrap items-center justify-center gap-2 mb-6 text-xs text-[var(--text-muted)]">
            <span className="px-2.5 py-1 rounded-md glass-surface-subtle font-semibold text-[var(--text-primary)]">
              {report.role}
            </span>
            <span>•</span>
            <span className="px-2.5 py-1 rounded-md glass-surface-subtle capitalize text-[var(--text-secondary)]">
              {report.category}
            </span>
            <span>•</span>
            <span className="px-2.5 py-1 rounded-md glass-surface-subtle capitalize text-[var(--text-secondary)]">
              {report.difficulty}
            </span>
            {report.duration && (
              <>
                <span>•</span>
                <span className="text-[var(--text-muted)] font-mono">
                  {Math.round(report.duration / 60)} mins
                </span>
              </>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-6 mb-6">
            <div className="text-center">
              <span className="text-xs uppercase tracking-wider text-[var(--text-muted)] block mb-1 font-semibold">Overall Weighted Score</span>
              <span className={`text-5xl font-display font-bold ${getScoreColor(report.scores?.overall)}`}>
                {report.scores?.overall}/10
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="glass-surface-subtle rounded-xl p-3 text-center min-w-[80px]">
                <p className="text-[10px] uppercase font-bold text-[var(--text-muted)] mb-0.5">Relevance</p>
                <p className={`text-base font-bold font-display ${getScoreColor(report.scores?.relevance)}`}>
                  {report.scores?.relevance ?? report.scores?.overall}/10
                </p>
              </div>
              <div className="glass-surface-subtle rounded-xl p-3 text-center min-w-[80px]">
                <p className="text-[10px] uppercase font-bold text-[var(--text-muted)] mb-0.5">Clarity</p>
                <p className={`text-base font-bold font-display ${getScoreColor(report.scores?.clarity)}`}>
                  {report.scores?.clarity ?? report.scores?.overall}/10
                </p>
              </div>
              <div className="glass-surface-subtle rounded-xl p-3 text-center min-w-[80px]">
                <p className="text-[10px] uppercase font-bold text-[var(--text-muted)] mb-0.5">Completeness</p>
                <p className={`text-base font-bold font-display ${getScoreColor(report.scores?.completeness)}`}>
                  {report.scores?.completeness ?? report.scores?.overall}/10
                </p>
              </div>
            </div>
          </div>

          <div className="glass-surface-subtle border border-[var(--glass-border)] rounded-xl p-4 text-left">
            <p className="text-xs font-semibold text-primary-600 dark:text-primary-400 uppercase tracking-wider mb-1">Executive Summary</p>
            <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{report.overallFeedback}</p>
          </div>
        </div>

        {(interview?.assessmentMode === 'verified' || report?.integritySummary) && (
          <div className="glass-card p-5 border-l-4 border-l-sky-500 text-left flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <HiOutlineShieldCheck className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Verified Assessment Integrity Record · Attempt #{report.integritySummary?.attemptNumber || interview?.attemptNumber || 1}
                </h3>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                  {report.integritySummary?.reviewStatus || 'SUBMITTED'}
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Telemetry capture tracks have stopped. Experienced a legitimate technical interruption? You can inspect your integrity summary or request an administrator reassessment review inside the full report.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate(`/reports?type=ai&id=${report.interviewId}`)}
              className="btn-secondary text-xs px-3.5 py-2 shrink-0"
            >
              Inspect Integrity &amp; Reassessment Options
            </button>
          </div>
        )}

        {/* Adaptive Assessment Summary (if follow-ups were generated) */}
        {report.adaptiveSummary?.followUpsTriggered > 0 && (
          <div className="glass-card p-5 border-l-4 border-l-[var(--text-primary)]">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-base">⚡</span>
              <h3 className="text-sm font-bold text-[var(--text-primary)]">Adaptive Follow-Up Execution</h3>
              <span className="text-xs px-2 py-0.5 rounded-full glass-surface-subtle text-[var(--text-primary)] font-mono">
                {report.adaptiveSummary.followUpsTriggered} {report.adaptiveSummary.followUpsTriggered === 1 ? 'follow-up' : 'follow-ups'}
              </span>
            </div>
            <p className="text-xs text-[var(--text-secondary)] mb-2 leading-relaxed">
              The AI dynamically adjusted the interview difficulty and probed deeper into specific concepts based on your submitted answers.
            </p>
            {report.adaptiveSummary.strategiesUsed?.length > 0 && (
              <div className="flex flex-wrap gap-1.5 items-center text-xs">
                <span className="text-[var(--text-muted)]">Strategies calibrated:</span>
                {report.adaptiveSummary.strategiesUsed.map((st, i) => (
                  <span key={i} className="px-2 py-0.5 rounded glass-surface-subtle text-[var(--text-secondary)] font-mono text-[11px]">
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
                  <li key={i} className="text-xs text-[var(--text-secondary)] flex gap-2">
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
                  <li key={i} className="text-xs text-[var(--text-secondary)] flex gap-2">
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
                  <li key={i} className="text-xs text-[var(--text-secondary)] flex gap-2">
                    <span className="text-primary-500">•</span>
                    <span>{r}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {report.assessmentLimitations?.length > 0 && (
            <div className="glass-card p-5">
              <h3 className="font-semibold text-sm text-[var(--text-muted)] mb-3 flex items-center gap-1.5">
                <span>ℹ️</span> Assessment Constraints & Limitations
              </h3>
              <ul className="space-y-2">
                {report.assessmentLimitations.map((lim, i) => (
                  <li key={i} className="text-xs text-[var(--text-muted)] flex gap-2">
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
            <h2 className="text-lg font-bold text-[var(--text-primary)] tracking-tight flex items-center gap-2">
              <span>Detailed Question & Answer Audit</span>
              <span className="text-xs text-[var(--text-muted)] font-normal">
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
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded glass-surface-subtle text-[var(--text-muted)] uppercase">
                            {q.followUpType}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-[var(--text-primary)] leading-relaxed">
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
                    <div className="glass-surface-subtle rounded-xl p-3.5 border border-[var(--glass-border)]">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] block mb-1">
                        Candidate's Submitted Answer
                      </span>
                      <p className="text-xs text-[var(--text-secondary)] font-mono leading-relaxed whitespace-pre-wrap">
                        {q.answerText}
                      </p>
                    </div>
                  )}

                  {/* Rubric Criteria Dimensions */}
                  {q.criteria?.length > 0 && (
                    <div className="space-y-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] block">
                        Dimensioned Rubric Scores (Backend Weighted)
                      </span>
                      <div className="grid sm:grid-cols-2 gap-2.5">
                        {q.criteria.map((c) => (
                          <div key={c.name} className="glass-surface-subtle rounded-lg p-2.5 text-xs">
                            <div className="flex justify-between items-center mb-1">
                              <span className="font-semibold text-[var(--text-primary)]">{c.label}</span>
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
                    <div className="glass-surface-subtle rounded-lg p-3 border-l-2 border-[var(--text-primary)]">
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
                        <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block mb-1">
                            Demonstrated Concepts
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {q.correctConcepts.map((cc, idx) => (
                              <span key={idx} className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono text-[10px]">
                                {cc}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {q.missingConcepts?.length > 0 && (
                        <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/25">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 block mb-1">
                            Missing Concepts
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {q.missingConcepts.map((mc, idx) => (
                              <span key={idx} className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-mono text-[10px]">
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
                    <div className="p-3 rounded-lg glass-surface-subtle border border-[var(--glass-border)] text-xs">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-primary)] block mb-1">
                        Suggested Benchmark Answer
                      </span>
                      <p className="text-[var(--text-secondary)] leading-relaxed font-sans">
                        {q.suggestedReferenceAnswer}
                      </p>
                    </div>
                  )}

                  {q.transparentAssessment && (
                    <TransparentAssessmentCard assessment={q.transparentAssessment} compact />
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
