import { useEffect, useState, useCallback } from 'react';
import { useParams, useSearchParams, useNavigate, Link } from 'react-router-dom';
import { evaluationAPI, interviewAPI, expertInterviewerAPI, integrityAPI } from '../api';
import { useAuth } from '../context/AuthContext';
import Card, { CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import PageHeader from '../components/layout/PageHeader';
import EvidenceCitation from '../components/common/EvidenceCitation';
import TransparentAssessmentCard from '../components/common/TransparentAssessmentCard';
import toast from 'react-hot-toast';
import {
  HiOutlineStar,
  HiStar,
  HiOutlineCheckCircle,
  HiOutlineExclamationCircle,
  HiOutlineArrowLeft,
  HiOutlineBriefcase,
  HiOutlineUser,
  HiOutlineClock,
  HiOutlineSparkles,
  HiOutlineShieldCheck,
} from 'react-icons/hi';

export default function EvaluationReportPage() {
  const { requestId: paramRequestId } = useParams();
  const [searchParams] = useSearchParams();
  const queryRequestId = searchParams.get('requestId');
  const queryType = searchParams.get('type');
  const queryId = searchParams.get('id') || searchParams.get('interviewId');

  // Determine report mode: AI Mock, Expert Interviewer (?type=expert), or Legacy Recruiter Request
  const isAiReportRequest = queryType === 'ai' || Boolean(searchParams.get('interviewId')) || Boolean(searchParams.get('id'));
  const isExpertReportRequest = queryType === 'expert';
  const activeAiId = isAiReportRequest ? (queryId || paramRequestId) : null;
  const activeExpertId = isExpertReportRequest ? (paramRequestId || queryRequestId || searchParams.get('bookingId')) : null;
  const activeRequestId = !isAiReportRequest && !isExpertReportRequest ? (paramRequestId || queryRequestId) : null;

  const navigate = useNavigate();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState(null);
  const [aiReport, setAiReport] = useState(null);
  const [expertReport, setExpertReport] = useState(null);
  const [pastEvaluations, setPastEvaluations] = useState([]);
  const [aiInterviews, setAiInterviews] = useState([]);
  const [activeTab, setActiveTab] = useState(isAiReportRequest || (!activeRequestId && !activeExpertId && !queryType) ? 'ai' : 'recruiter');

  // Recruiter Evaluation Form State (AC-REP-1)
  const [technicalScore, setTechnicalScore] = useState(8.0);
  const [communicationScore, setCommunicationScore] = useState(8.5);
  const [problemSolvingScore, setProblemSolvingScore] = useState(7.5);
  const [recommendation, setRecommendation] = useState('hire');
  const [strengthsInput, setStrengthsInput] = useState('System architecture, Clean code, Clear explanations');
  const [growthAreasInput, setGrowthAreasInput] = useState('Database indexing depth, Edge case handling');
  const [actionableFeedback, setActionableFeedback] = useState('');
  const [submittingEval, setSubmittingEval] = useState(false);

  // Fresher Review Form State (AC-REP-2)
  const [starRating, setStarRating] = useState(5);
  const [punctualityRating, setPunctualityRating] = useState(5);
  const [helpfulnessRating, setHelpfulnessRating] = useState(5);
  const [feedbackQualityRating, setFeedbackQualityRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  // Verified Assessment Reassessment Request Modal State
  const [reassessModalOpen, setReassessModalOpen] = useState(false);
  const [reassessReason, setReassessReason] = useState('');
  const [reassessExplanation, setReassessExplanation] = useState('');
  const [submittingReassess, setSubmittingReassess] = useState(false);

  const handleSubmitReassessmentRequest = async (e) => {
    e.preventDefault();
    const attemptId = aiReport?.integritySummary?._id || aiReport?.interviewId;
    if (!attemptId) return;
    if (reassessReason.trim().length < 5) {
      toast.error('Please enter a brief reason (minimum 5 characters).');
      return;
    }
    setSubmittingReassess(true);
    try {
      await integrityAPI.requestReassessment(attemptId, {
        reason: reassessReason.trim(),
        candidateExplanation: reassessExplanation.trim(),
      });
      toast.success('Reassessment request submitted for administrator review.');
      setReassessModalOpen(false);
      setReassessReason('');
      setReassessExplanation('');
      const refreshed = await interviewAPI.getReport(activeAiId);
      setAiReport(refreshed.data?.data?.report || refreshed.data?.data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit reassessment request');
    } finally {
      setSubmittingReassess(false);
    }
  };

  const fetchReport = useCallback(async (reqId) => {
    try {
      const res = await evaluationAPI.getReport(reqId);
      setReport(res.data?.data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load evaluation report');
    }
  }, []);

  const _fetchPastEvaluations = useCallback(async () => {
    try {
      const res = await evaluationAPI.getMyEvaluations();
      setPastEvaluations(res.data?.data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load past evaluations');
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      setLoading(true);
      try {
        if (activeAiId) {
          // Fetch AI Mock Interview Report
          const res = await interviewAPI.getReport(activeAiId);
          if (isMounted) setAiReport(res.data?.data?.report || res.data?.data);
        } else if (activeExpertId) {
          // Fetch Expert Interviewer Dual Scorecard (fallback to plain evaluation)
          try {
            const dualRes = await expertInterviewerAPI.getDualScorecard(activeExpertId);
            if (isMounted && dualRes.data?.success) {
              setExpertReport(dualRes.data.data);
            }
          } catch {
            const evalRes = await expertInterviewerAPI.getEvaluation(activeExpertId);
            if (isMounted && evalRes.data?.success) {
              setExpertReport({
                evaluation: evalRes.data.data?.evaluation,
                dualScorecard: null,
                aiPerspective: null,
                hasDualScorecard: false,
              });
            }
          }
        } else if (activeRequestId) {
          // Fetch Recruiter Interview Report
          const res = await evaluationAPI.getReport(activeRequestId);
          if (isMounted) setReport(res.data?.data);
        } else {
          // List View: Fetch both AI mocks and recruiter evaluations
          const [aiRes, recRes] = await Promise.allSettled([
            interviewAPI.list({ limit: 20 }),
            evaluationAPI.getMyEvaluations(),
          ]);

          if (isMounted && aiRes.status === 'fulfilled' && aiRes.value.data?.success) {
            const payload = aiRes.value.data.data;
            setAiInterviews(Array.isArray(payload) ? payload : (payload?.interviews || []));
          }

          if (isMounted && recRes.status === 'fulfilled' && recRes.value.data?.success) {
            setPastEvaluations(recRes.value.data.data || []);
          }
        }
      } catch (err) {
        if (isMounted) toast.error(err.response?.data?.message || 'Failed to load report data');
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    load();
    return () => {
      isMounted = false;
    };
  }, [activeAiId, activeExpertId, activeRequestId]);

  // Recruiter Rubric Submission (AC-REP-1)
  const handleSubmitEvaluation = async (e) => {
    e.preventDefault();
    if (!actionableFeedback.trim()) {
      toast.error('Please provide actionable feedback for the candidate');
      return;
    }

    const strengths = strengthsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const growthAreas = growthAreasInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    setSubmittingEval(true);
    try {
      await evaluationAPI.submitEvaluation(activeRequestId, {
        technicalScore: parseFloat(technicalScore),
        communicationScore: parseFloat(communicationScore),
        problemSolvingScore: parseFloat(problemSolvingScore),
        recommendation,
        strengths,
        growthAreas,
        actionableFeedback: actionableFeedback.trim(),
      });
      toast.success('Candidate evaluation rubric submitted successfully!');
      fetchReport(activeRequestId);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit evaluation');
    } finally {
      setSubmittingEval(false);
    }
  };

  // Fresher Recruiter Review Submission (AC-REP-2)
  const handleSubmitReview = async (e) => {
    e.preventDefault();
    setSubmittingReview(true);
    try {
      await evaluationAPI.submitReview(activeRequestId, {
        rating: starRating,
        punctualityRating,
        helpfulnessRating,
        feedbackQualityRating,
        reviewText: reviewText.trim() || undefined,
      });
      toast.success('Thank you! Your recruiter rating has been recorded.');
      fetchReport(activeRequestId);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit review');
    } finally {
      setSubmittingReview(false);
    }
  };

  const isRecruiterUser = user?.roles?.some((r) =>
    ['recruiter', 'interviewer', 'admin', 'super admin'].includes(r.toLowerCase())
  );

  const getRecommendationBadge = (rec) => {
    switch (rec) {
      case 'strong_hire':
        return <Badge variant="success" size="md">Strong Hire</Badge>;
      case 'hire':
        return <Badge variant="primary" size="md">Hire</Badge>;
      case 'leaning_hire':
        return <Badge variant="warning" size="md">Leaning Hire</Badge>;
      case 'no_hire':
        return <Badge variant="danger" size="md">No Hire</Badge>;
      default:
        return <Badge variant="neutral" size="md">{rec}</Badge>;
    }
  };

  const getScoreColor = (score) => {
    if (score >= 8.0) return 'text-emerald-500';
    if (score >= 6.0) return 'text-primary-500';
    if (score >= 4.0) return 'text-amber-500';
    return 'text-red-500';
  };

  // ----------------------------------------------------
  // DETAIL VIEW: AI MOCK INTERVIEW REPORT
  // ----------------------------------------------------
  if (activeAiId) {
    if (loading) {
      return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center space-y-4">
          <div className="w-12 h-12 border-4 border-primary-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-surface-600 dark:text-surface-400">Loading AI interview evaluation report...</p>
        </div>
      );
    }

    if (!aiReport) {
      return (
        <div className="max-w-2xl mx-auto p-12 text-center space-y-4">
          <HiOutlineExclamationCircle className="w-12 h-12 text-red-500 mx-auto" />
          <h2 className="text-xl font-bold">AI Report Not Found</h2>
          <p className="text-xs text-surface-500">The requested interview report could not be loaded or is still in progress.</p>
          <Button variant="outline" onClick={() => navigate('/reports')}>Back to All Reports</Button>
        </div>
      );
    }

    return (
      <div className="max-w-5xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6 animate-fade-in pb-16">
        {/* Top Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-surface-200 dark:border-surface-800 pb-5">
          <div>
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <Badge variant="primary" size="sm">AI Mock Interview</Badge>
              <Badge variant="success" size="sm">Structured Evaluation</Badge>
              <span className="text-xs font-mono text-surface-400">ID: {String(aiReport.interviewId || activeAiId).substring(0, 8)}...</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-surface-900 dark:text-white tracking-tight">
              {aiReport.role} Assessment Report
            </h1>
            <p className="text-xs sm:text-sm text-surface-500 mt-1">
              Category: <span className="font-semibold text-surface-700 dark:text-surface-300">{aiReport.category}</span> &bull; Difficulty: <span className="capitalize font-semibold">{aiReport.difficulty}</span> &bull; Total Questions: {aiReport.totalQuestions}
              {aiReport.duration && ` • Duration: ${Math.round(aiReport.duration / 60)} mins`}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => navigate('/reports')}>
              <HiOutlineArrowLeft className="w-4 h-4 mr-2" /> All Reports
            </Button>
            <Button variant="primary" size="sm" onClick={() => navigate('/interview')}>
              <HiOutlineSparkles className="w-4 h-4 mr-2" /> Practice Again
            </Button>
          </div>
        </div>

        {/* Score Card Banner */}
        <Card className="glass-card overflow-hidden">
          <CardContent className="p-6">
            <div className="flex flex-col md:flex-row items-center justify-between gap-6">
              <div className="text-center md:text-left">
                <p className="text-xs font-semibold uppercase tracking-wider text-surface-500">Overall Weighted Score</p>
                <div className="flex items-baseline gap-2 mt-1 justify-center md:justify-start">
                  <span className={`text-5xl font-bold font-display ${getScoreColor(aiReport.scores?.overall)}`}>
                    {aiReport.scores?.overall}/10
                  </span>
                  <span className="text-sm font-semibold text-surface-400">
                    ({Math.round((aiReport.scores?.overall || 0) * 10)}%)
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 w-full md:w-auto">
                <div className="p-3 rounded-xl glass-surface-subtle text-center min-w-[90px]">
                  <p className="text-[10px] font-bold text-[var(--text-muted)] uppercase">Relevance</p>
                  <p className={`text-base font-bold font-display ${getScoreColor(aiReport.scores?.relevance)}`}>
                    {aiReport.scores?.relevance ?? aiReport.scores?.overall}/10
                  </p>
                </div>
                <div className="p-3 rounded-xl glass-surface-subtle text-center min-w-[90px]">
                  <p className="text-[10px] font-bold text-[var(--text-muted)] uppercase">Clarity</p>
                  <p className={`text-base font-bold font-display ${getScoreColor(aiReport.scores?.clarity)}`}>
                    {aiReport.scores?.clarity ?? aiReport.scores?.overall}/10
                  </p>
                </div>
                <div className="p-3 rounded-xl glass-surface-subtle text-center min-w-[90px]">
                  <p className="text-[10px] font-bold text-[var(--text-muted)] uppercase">Completeness</p>
                  <p className={`text-base font-bold font-display ${getScoreColor(aiReport.scores?.completeness)}`}>
                    {aiReport.scores?.completeness ?? aiReport.scores?.overall}/10
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-surface-200 dark:border-surface-800">
              <p className="text-xs font-bold uppercase tracking-wider text-primary-600 dark:text-primary-400 mb-1">
                Executive Evaluation Feedback
              </p>
              <p className="text-xs sm:text-sm text-surface-700 dark:text-surface-300 leading-relaxed">
                {aiReport.overallFeedback}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Phase 6.4: Dual Perspective Scorecard (AI Engine + Expert Interviewer) */}
        {aiReport.dualScorecard?.hasDualEvaluation && (
          <Card className="glass-surface-strong border-[var(--glass-border-strong)]">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-surface-200 dark:border-surface-800 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="p-1.5 rounded-lg bg-[var(--glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border)]">
                    <HiOutlineSparkles className="w-5 h-5" />
                  </span>
                  <div>
                    <CardTitle className="text-base sm:text-lg">Dual-Perspective Scorecard</CardTitle>
                    <CardDescription className="text-xs">
                      Harmonized synthesis of AI Algorithmic Analysis and Industry Expert Evaluation
                    </CardDescription>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge
                  variant={
                    aiReport.dualScorecard.overallComparison?.agreementLevel === 'STRONG_ALIGNMENT'
                      ? 'success'
                      : aiReport.dualScorecard.overallComparison?.agreementLevel === 'MODERATE_ALIGNMENT'
                      ? 'warning'
                      : 'danger'
                  }
                  size="sm"
                >
                  {aiReport.dualScorecard.overallComparison?.agreementLevel?.replace('_', ' ')}
                </Badge>
                {aiReport.dualScorecard.hiringConsensus?.consensus && (
                  <Badge variant="primary" size="sm">
                    {aiReport.dualScorecard.hiringConsensus.consensus.replace('_', ' ')}
                  </Badge>
                )}
              </div>
            </CardHeader>
            <CardContent className="p-6 space-y-6">
              {/* Scorecard Comparison Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl glass-surface-subtle border border-[var(--glass-border)] text-center">
                  <p className="text-xs font-semibold text-surface-500 uppercase tracking-wider">AI Overall Score</p>
                  <p className="text-3xl font-extrabold text-primary-600 mt-1">
                    {aiReport.dualScorecard.overallComparison?.aiOverallScore}/10
                  </p>
                  <span className="text-[10px] text-surface-400">Objective Grounded Rubric</span>
                </div>
                <div className="p-4 rounded-xl glass-surface-subtle border border-[var(--glass-border)] text-center">
                  <p className="text-xs font-semibold text-surface-500 uppercase tracking-wider">Expert Evaluator Score</p>
                  <p className="text-3xl font-extrabold text-[var(--text-primary)] mt-1">
                    {aiReport.dualScorecard.overallComparison?.humanOverallScore}/10
                  </p>
                  <span className="text-[10px] text-surface-400">Practitioner Judgment</span>
                </div>
                <div className="p-4 rounded-xl glass-surface-subtle border border-[var(--glass-border)] text-center">
                  <p className="text-xs font-semibold text-surface-500 uppercase tracking-wider">Score Variance</p>
                  <p className="text-3xl font-extrabold text-amber-600 mt-1">
                    &plusmn;{aiReport.dualScorecard.overallComparison?.variance} pts
                  </p>
                  <span className="text-[10px] text-surface-400">Alignment Delta</span>
                </div>
              </div>

              {/* Criteria Comparison Grid */}
              {Array.isArray(aiReport.dualScorecard.criteriaComparison) &&
                aiReport.dualScorecard.criteriaComparison.length > 0 && (
                  <div className="space-y-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-surface-600 dark:text-surface-400">
                      Criteria Breakdown Comparison (5-Criteria Rubric)
                    </p>
                    <div className="overflow-x-auto rounded-xl border border-surface-200 dark:border-surface-700">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[var(--table-head-bg)] text-[var(--text-muted)] font-semibold border-b border-[var(--glass-border)]">
                            <th className="py-2.5 px-3">Rubric Criterion</th>
                            <th className="py-2.5 px-3 text-center">Weight</th>
                            <th className="py-2.5 px-3 text-center">AI Score</th>
                            <th className="py-2.5 px-3 text-center">Expert Score</th>
                            <th className="py-2.5 px-3 text-center">Delta</th>
                            <th className="py-2.5 px-3 text-center">Alignment</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--glass-border)] glass-surface-subtle">
                          {aiReport.dualScorecard.criteriaComparison.map((crit) => (
                            <tr key={crit.criterionId || crit.label} className="hover:bg-[var(--glass-hover)]">
                              <td className="py-2.5 px-3 font-medium text-surface-800 dark:text-surface-200">
                                {crit.label}
                              </td>
                              <td className="py-2.5 px-3 text-center text-surface-500">
                                {Math.round((crit.weight || 0.2) * 100)}%
                              </td>
                              <td className="py-2.5 px-3 text-center font-bold text-primary-600">
                                {crit.aiScore}/10
                              </td>
                              <td className="py-2.5 px-3 text-center font-bold text-[var(--text-primary)]">
                                {crit.humanScore}/10
                              </td>
                              <td className="py-2.5 px-3 text-center font-semibold">
                                {crit.delta > 0 ? `+${crit.delta}` : crit.delta}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${
                                    crit.status === 'aligned'
                                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                      : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                  }`}
                                >
                                  {crit.status === 'aligned' ? 'Aligned' : crit.status === 'higher_human' ? 'Expert Higher' : 'AI Higher'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

              {/* Synthesized Narrative */}
              {aiReport.dualScorecard.synthesizedSummary && (
                <div className="p-4 rounded-xl glass-surface-subtle border border-[var(--glass-border)] text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                  <p className="font-bold text-[var(--text-primary)] mb-1 uppercase tracking-wider text-[11px]">
                    Synthesized Reviewer Consensus:
                  </p>
                  <p>{aiReport.dualScorecard.synthesizedSummary}</p>
                </div>
              )}

              {/* Expert Interviewer Qualitative Feedback */}
              {aiReport.humanScorecard?.detailedFeedback && (
                <div className="p-4 rounded-xl glass-surface-strong border border-[var(--glass-border-strong)] text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed italic">
                  <p className="font-bold text-[var(--text-primary)] mb-1 not-italic uppercase tracking-wider text-[11px]">
                    Expert Practitioner Notes ({aiReport.humanScorecard?.interviewerName || 'Industry Expert'}):
                  </p>
                  <p>&ldquo;{aiReport.humanScorecard.detailedFeedback}&rdquo;</p>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Adaptive Assessment Summary */}
        {aiReport.adaptiveSummary?.followUpsTriggered > 0 && (
          <div className="p-4 rounded-xl glass-surface">
            <div className="flex items-center gap-2 mb-1.5">
              <span className="text-[var(--text-primary)] font-bold">⚡ Adaptive Engine Summary:</span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded glass-surface-subtle text-[var(--text-primary)]">
                {aiReport.adaptiveSummary.followUpsTriggered} Contextual Follow-up Generated
              </span>
            </div>
            <p className="text-xs text-surface-600 dark:text-surface-300">
              Difficulty and topics were calibrated in real-time based on candidate performance.
              {aiReport.adaptiveSummary.strategiesUsed?.length > 0 && ` Strategies: ${aiReport.adaptiveSummary.strategiesUsed.join(', ')}.`}
            </p>
          </div>
        )}

        {/* Strengths & Weaknesses */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {aiReport.strengths?.length > 0 && (
            <Card>
              <CardContent className="p-5 space-y-3">
                <h3 className="text-sm font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                  <HiOutlineCheckCircle className="w-4 h-4" /> Demonstrated Strengths
                </h3>
                <ul className="space-y-1.5">
                  {aiReport.strengths.map((s, idx) => (
                    <li key={idx} className="text-xs text-surface-700 dark:text-surface-300 flex items-start gap-2">
                      <span className="text-emerald-500 font-bold">•</span>
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          {aiReport.weaknesses?.length > 0 && (
            <Card>
              <CardContent className="p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-amber-600 dark:text-amber-400 flex items-center gap-2">
                    <HiOutlineExclamationCircle className="w-4 h-4" /> Knowledge Gaps Identified
                  </h3>
                  <Link
                    to="/learning"
                    state={{
                      prefillPlan: {
                        skillName: aiReport.category || aiReport.role,
                        targetRole: aiReport.role,
                        sourceType: 'mock_interview',
                        sourceId: String(aiReport.interviewId || activeAiId),
                        sourceLabel: `AI Mock: ${aiReport.role} (${aiReport.category})`,
                        baselineScore: aiReport.scores?.overall ?? null,
                        identifiedGaps: aiReport.weaknesses.slice(0, 5),
                      },
                    }}
                    className="text-xs font-semibold text-[var(--accent-primary)] hover:underline"
                  >
                    Build Recovery Plan →
                  </Link>
                </div>
                <ul className="space-y-1.5">
                  {aiReport.weaknesses.map((w, idx) => (
                    <li key={idx} className="text-xs text-surface-700 dark:text-surface-300 flex items-start gap-2">
                      <span className="text-amber-500 font-bold">•</span>
                      <span>{w}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Verified Assessment Integrity & Reassessment Card */}
        {aiReport.integritySummary && (
          <Card>
            <CardContent className="p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <HiOutlineShieldCheck className="w-5 h-5 text-[var(--accent-primary)]" />
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      Verified Assessment Integrity &amp; Reassessment · Attempt #{aiReport.integritySummary.attemptNumber || 1}
                    </h3>
                    <Badge
                      variant={
                        aiReport.integritySummary.reviewStatus === 'VERIFIED' ||
                        aiReport.integritySummary.reviewStatus === 'REASSESSMENT_APPROVED'
                          ? 'success'
                          : aiReport.integritySummary.reviewStatus === 'INVALIDATED'
                            ? 'error'
                            : aiReport.integritySummary.reviewStatus === 'UNDER_REVIEW' ||
                                aiReport.integritySummary.reviewStatus === 'REASSESSMENT_REQUESTED' ||
                                aiReport.integritySummary.reviewStatus === 'REASSESSMENT_REQUIRED'
                              ? 'warning'
                              : 'info'
                      }
                    >
                      {aiReport.integritySummary.reviewStatus}
                    </Badge>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Signals capture technical or browser interruptions only; administrators review context fairly and never reject candidates from single signals.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {aiReport.integritySummary.adminDecision?.reassessmentSlotAvailable &&
                    !aiReport.integritySummary.adminDecision?.approvedNewInterviewId && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => navigate(`/interview?reassessmentFrom=${aiReport.integritySummary._id}`)}
                      >
                        Launch Approved Reassessment (Attempt #{(aiReport.integritySummary.attemptNumber || 1) + 1})
                      </Button>
                    )}

                  {aiReport.integritySummary.adminDecision?.approvedNewInterviewId && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => navigate(`/reports?type=ai&id=${aiReport.integritySummary.adminDecision.approvedNewInterviewId}`)}
                    >
                      View New Attempt Report
                    </Button>
                  )}

                  {!['VERIFIED', 'REASSESSMENT_APPROVED', 'REASSESSMENT_REQUIRED'].includes(
                    aiReport.integritySummary.reviewStatus
                  ) && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setReassessModalOpen(true)}
                    >
                      {aiReport.integritySummary.reviewStatus === 'REASSESSMENT_REQUESTED'
                        ? 'Update Reassessment Request'
                        : 'Request Reassessment'}
                    </Button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                <div className="p-2.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-color)]">
                  <span className="text-[11px] text-[var(--text-muted)] block">Tab Switches</span>
                  <span className="font-semibold text-[var(--text-primary)]">{aiReport.integritySummary.counters?.tabHiddenCount ?? 0}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-color)]">
                  <span className="text-[11px] text-[var(--text-muted)] block">Fullscreen Exits</span>
                  <span className="font-semibold text-[var(--text-primary)]">{aiReport.integritySummary.counters?.fullscreenExitCount ?? 0}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-color)]">
                  <span className="text-[11px] text-[var(--text-muted)] block">Screen Share Stops</span>
                  <span className="font-semibold text-[var(--text-primary)]">{aiReport.integritySummary.counters?.screenShareStopCount ?? 0}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-color)]">
                  <span className="text-[11px] text-[var(--text-muted)] block">Network Interruptions</span>
                  <span className="font-semibold text-[var(--text-primary)]">{aiReport.integritySummary.counters?.networkDisconnectCount ?? 0}</span>
                </div>
                <div className="p-2.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-color)]">
                  <span className="text-[11px] text-[var(--text-muted)] block">Warnings Issued</span>
                  <span className="font-semibold text-[var(--text-primary)]">{aiReport.integritySummary.counters?.warningCount ?? 0}</span>
                </div>
              </div>

              {aiReport.integritySummary.reassessmentRequest?.reason && (
                <div className="p-3 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-color)] text-xs">
                  <span className="font-semibold text-[var(--text-primary)]">Your Reassessment Note: </span>
                  <span className="text-[var(--text-secondary)]">{aiReport.integritySummary.reassessmentRequest.reason}</span>
                  {aiReport.integritySummary.reassessmentRequest.candidateExplanation && (
                    <p className="text-[var(--text-muted)] mt-1">{aiReport.integritySummary.reassessmentRequest.candidateExplanation}</p>
                  )}
                </div>
              )}

              {aiReport.integritySummary.adminDecision?.explanation && (
                <div className="p-3 rounded-lg bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/60 text-xs">
                  <span className="font-semibold text-sky-900 dark:text-sky-200">
                    Administrator Decision ({aiReport.integritySummary.adminDecision.decision}):{' '}
                  </span>
                  <span className="text-[var(--text-primary)]">{aiReport.integritySummary.adminDecision.explanation}</span>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Recommendations & Constraints */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {aiReport.recommendations?.length > 0 && (
            <Card>
              <CardContent className="p-5 space-y-3">
                <h3 className="text-sm font-bold text-primary-600 dark:text-primary-400 flex items-center gap-2">
                  <HiOutlineSparkles className="w-4 h-4" /> Improvement Recommendations
                </h3>
                <ul className="space-y-1.5">
                  {aiReport.recommendations.map((r, idx) => (
                    <li key={idx} className="text-xs text-surface-700 dark:text-surface-300 flex items-start gap-2">
                      <span className="text-primary-500 font-bold">•</span>
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          {aiReport.assessmentLimitations?.length > 0 && (
            <Card>
              <CardContent className="p-5 space-y-3">
                <h3 className="text-sm font-bold text-surface-600 dark:text-surface-400 flex items-center gap-2">
                  <HiOutlineClock className="w-4 h-4" /> Assessment Limitations
                </h3>
                <ul className="space-y-1.5">
                  {aiReport.assessmentLimitations.map((lim, idx) => (
                    <li key={idx} className="text-xs text-surface-600 dark:text-surface-400 flex items-start gap-2">
                      <span>•</span>
                      <span>{lim}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Question-by-Question Deep Dive */}
        {aiReport.questionSummaries?.length > 0 && (
          <div className="space-y-4 pt-4">
            <h2 className="text-lg font-bold text-surface-900 dark:text-white tracking-tight">
              Question-by-Question Evaluation Audit ({aiReport.questionSummaries.length} Questions)
            </h2>

            <div className="space-y-4">
              {aiReport.questionSummaries.map((q) => (
                <Card key={q.questionNumber} className="border border-surface-200 dark:border-surface-800">
                  <CardContent className="p-5 space-y-4">
                    {/* Header */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 border-b border-surface-200 dark:border-surface-800 pb-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold font-mono text-primary-600 dark:text-primary-400">
                            Question {q.questionNumber}
                          </span>
                          {q.isFollowUp && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300/40">
                              Adaptive Follow-up (re: Q{q.parentQuestionNumber})
                            </span>
                          )}
                          {q.followUpType && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded glass-surface-subtle text-[var(--text-muted)] uppercase">
                              {q.followUpType}
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-semibold text-surface-900 dark:text-white leading-relaxed">
                          {q.questionText}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <span className={`text-xl font-bold font-display ${getScoreColor(q.score)}`}>
                          {q.score}/10
                        </span>
                      </div>
                    </div>

                    {/* Candidate Answer */}
                    {q.answerText && (
                      <div className="p-3 rounded-lg glass-surface-subtle">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] block mb-1">
                          Candidate Answer Submitted
                        </span>
                        <p className="text-xs text-[var(--text-primary)] whitespace-pre-wrap font-mono">
                          {q.answerText}
                        </p>
                      </div>
                    )}

                    {/* Rubric Breakdown */}
                    {q.criteria?.length > 0 && (
                      <div className="space-y-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] block">
                          Evaluation Rubric Dimensions
                        </span>
                        <div className="grid sm:grid-cols-2 gap-2.5">
                          {q.criteria.map((c) => (
                            <div key={c.name} className="p-2.5 rounded-lg glass-surface-subtle text-xs">
                              <div className="flex justify-between items-center mb-1">
                                <span className="font-semibold text-[var(--text-primary)]">{c.label}</span>
                                <span className="text-[var(--text-primary)] font-bold">{c.score}/10</span>
                              </div>
                              <p className="text-[11px] text-[var(--text-secondary)] leading-normal">{c.feedback}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Supporting Evidence */}
                    {q.supportingEvidence?.length > 0 && (
                      <div className="p-3 rounded-lg glass-surface-subtle border-l-2 border-[var(--text-primary)] text-xs">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-surface-500 block mb-1">
                          Verbatim Candidate Evidence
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

                    {/* Concepts Grid */}
                    {(q.correctConcepts?.length > 0 || q.missingConcepts?.length > 0) && (
                      <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
                        {q.correctConcepts?.length > 0 && (
                          <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 block mb-1">
                              Concepts Demonstrated
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {q.correctConcepts.map((cc, idx) => (
                                <span key={idx} className="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 font-mono text-[10px]">
                                  {cc}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                        {q.missingConcepts?.length > 0 && (
                          <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 block mb-1">
                              Missing Concepts
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {q.missingConcepts.map((mc, idx) => (
                                <span key={idx} className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 font-mono text-[10px]">
                                  {mc}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Reference Answer */}
                    {q.suggestedReferenceAnswer && (
                      <div className="p-3 rounded-lg glass-surface-subtle text-xs">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-primary)] block mb-1">
                          Benchmark Reference Answer
                        </span>
                        <p className="text-[var(--text-secondary)] leading-relaxed font-sans">
                          {q.suggestedReferenceAnswer}
                        </p>
                      </div>
                    )}

                    {/* Transparent Evaluation Criteria */}
                    {q.transparentAssessment && (
                      <TransparentAssessmentCard assessment={q.transparentAssessment} compact />
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        )}

        <Modal
          isOpen={reassessModalOpen}
          onClose={() => !submittingReassess && setReassessModalOpen(false)}
          title="Request Verified Assessment Reassessment"
          description="Your original submission and scores remain preserved; if approved by an administrator, a fresh equivalent attempt will be unlocked."
        >
          <form onSubmit={handleSubmitReassessmentRequest} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">
                Primary Reason <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                className="input-field"
                placeholder="e.g., Network disconnection, OS notification interruption, browser screen-share reset"
                value={reassessReason}
                onChange={(e) => setReassessReason(e.target.value)}
                required
                minLength={5}
                maxLength={300}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">
                Additional Explanation (Optional)
              </label>
              <textarea
                className="input-field min-h-[100px]"
                placeholder="Provide any context about the technical interruption for administrator review..."
                value={reassessExplanation}
                onChange={(e) => setReassessExplanation(e.target.value)}
                maxLength={1500}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setReassessModalOpen(false)} disabled={submittingReassess}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={submittingReassess}>
                Submit Request
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  // ----------------------------------------------------
  // DETAIL VIEW: EXPERT INTERVIEWER SCORECARD (?type=expert)
  // ----------------------------------------------------
  if (activeExpertId) {
    if (loading) {
      return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center space-y-4">
          <div className="w-10 h-10 border-4 border-[var(--accent-primary)] border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-[var(--text-secondary)]">Loading expert interviewer scorecard...</p>
        </div>
      );
    }

    const expEval = expertReport?.evaluation;
    const expDual = expertReport?.dualScorecard;

    if (!expEval) {
      return (
        <div className="max-w-2xl mx-auto p-12 text-center space-y-4">
          <HiOutlineExclamationCircle className="w-12 h-12 text-red-500 mx-auto" />
          <h2 className="text-xl font-bold text-[var(--text-primary)]">Expert Scorecard Not Found</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            The requested expert interviewer scorecard is unavailable or has not been published yet.
          </p>
          <div className="flex justify-center gap-3">
            <Button variant="outline" onClick={() => navigate('/reports')}>All Reports</Button>
            <Button variant="primary" onClick={() => navigate('/interviewers')}>Back to Interviewers</Button>
          </div>
        </div>
      );
    }

    return (
      <div className="max-w-5xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6 pb-16">
        <PageHeader
          title={`${expEval.interviewType || 'Expert'} Interview Scorecard`}
          subtitle={`Conducted ${expEval.scheduledDate ? `on ${expEval.scheduledDate}` : 'live'}${expEval.durationMinutes ? ` • ${expEval.durationMinutes} mins` : ''}`}
          badge="Human Expert Evaluation"
          actions={
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => navigate('/reports')}>
                <HiOutlineArrowLeft className="w-4 h-4 mr-1.5" /> All Reports
              </Button>
              <Button variant="primary" size="sm" onClick={() => navigate('/interviewers')}>
                Book Another Session
              </Button>
            </div>
          }
        />

        {/* Participant Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardContent className="p-4 flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-color)] flex items-center justify-center text-[var(--text-primary)] shrink-0">
                <HiOutlineUser className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Candidate</p>
                <p className="text-sm font-bold text-[var(--text-primary)]">{expEval.candidate?.name || 'Candidate'}</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4 flex items-center justify-between gap-3.5">
              <div className="flex items-center gap-3.5">
                <div className="w-10 h-10 rounded-full bg-[var(--accent-subtle)] text-[var(--accent-primary)] flex items-center justify-center shrink-0">
                  <HiOutlineBriefcase className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Expert Interviewer</p>
                  <p className="text-sm font-bold text-[var(--text-primary)]">{expEval.interviewer?.name || 'Expert Interviewer'}</p>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {[expEval.interviewer?.designation, expEval.interviewer?.company].filter(Boolean).join(' • ') || 'Verified Mentor'}
                  </p>
                </div>
              </div>
              {getRecommendationBadge(expEval.recommendation)}
            </CardContent>
          </Card>
        </div>

        {/* Scores Grid */}
        <Card>
          <CardHeader className="border-b border-[var(--border-color)] pb-4">
            <CardTitle>Evaluation Rubric Breakdown</CardTitle>
            <CardDescription>Scores out of 10.0 awarded by your human interviewer</CardDescription>
          </CardHeader>
          <CardContent className="p-5 space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                ['Overall', expEval.overallScore],
                ['Technical', expEval.technicalScore],
                ['Problem Solving', expEval.problemSolvingScore],
                ['Communication', expEval.communicationScore],
                ['Confidence', expEval.confidenceScore],
              ].map(([label, score]) => (
                <div key={label} className="p-3.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-color)] text-center">
                  <p className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">{label}</p>
                  <p className={`text-2xl font-bold mt-1 ${getScoreColor(Number(score || 0))}`}>
                    {Number(score || 0).toFixed(1)}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {Array.isArray(expEval.strengths) && expEval.strengths.length > 0 && (
                <div className="p-4 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/60 space-y-2">
                  <p className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <HiOutlineCheckCircle className="w-4 h-4" /> Observed Strengths
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {expEval.strengths.map((s, idx) => (
                      <span key={`${s}-${idx}`} className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 text-xs font-medium">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {Array.isArray(expEval.growthAreas) && expEval.growthAreas.length > 0 && (
                <div className="p-4 rounded-lg bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 space-y-2">
                  <p className="text-xs font-bold uppercase text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                    <HiOutlineExclamationCircle className="w-4 h-4" /> Areas for Growth
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {expEval.growthAreas.map((g, idx) => (
                      <span key={`${g}-${idx}`} className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 text-xs font-medium">
                        {g}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {expEval.detailedFeedback && (
              <div className="p-4 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-color)] space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Detailed Mentor Feedback</p>
                <p className="text-sm text-[var(--text-primary)] whitespace-pre-line leading-relaxed">
                  {expEval.detailedFeedback}
                </p>
              </div>
            )}

            {Array.isArray(expEval.recommendedTopics) && expEval.recommendedTopics.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">Recommended Study Topics</p>
                <div className="flex flex-wrap gap-1.5">
                  {expEval.recommendedTopics.map((topic, idx) => (
                    <span key={`${topic}-${idx}`} className="px-2.5 py-1 rounded bg-[var(--bg-subtle)] border border-[var(--border-color)] text-xs font-medium text-[var(--text-primary)]">
                      {topic}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Dual Scorecard Alignment Summary if present */}
        {expertReport?.hasDualScorecard && expDual && (
          <Card>
            <CardHeader className="border-b border-[var(--border-color)] pb-3">
              <CardTitle>AI + Human Dual Perspective Synthesis</CardTitle>
              <CardDescription>Alignment analysis between your AI mock session and human interviewer rubric</CardDescription>
            </CardHeader>
            <CardContent className="p-5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-center">
                <div className="p-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-color)]">
                  <span className="text-xs text-[var(--text-muted)] block">AI Score</span>
                  <span className="text-xl font-bold text-[var(--accent-primary)]">{expDual.overallComparison?.aiOverallScore}/10</span>
                </div>
                <div className="p-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-color)]">
                  <span className="text-xs text-[var(--text-muted)] block">Human Expert Score</span>
                  <span className="text-xl font-bold text-emerald-600">{expDual.overallComparison?.humanOverallScore}/10</span>
                </div>
                <div className="p-3 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-color)]">
                  <span className="text-xs text-[var(--text-muted)] block">Alignment</span>
                  <span className="text-sm font-bold text-[var(--text-primary)] uppercase mt-1 block">
                    {expDual.overallComparison?.agreementLevel?.replace('_', ' ') || 'Synthesized'}
                  </span>
                </div>
              </div>
              {expDual.synthesizedSummary && (
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{expDual.synthesizedSummary}</p>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    );
  }

  // ----------------------------------------------------
  // LIST VIEW: ALL MY EVALUATIONS (WHEN NO ID SPECIFIED)
  // ----------------------------------------------------
  if (!activeRequestId && !activeAiId) {
    return (
      <div className="max-w-5xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6 pb-16">
        <PageHeader
          title="Interview Evaluation Reports"
          subtitle="Review comprehensive scorecards, rubrics, and feedback across AI mocks and live interviews."
          actions={
            <Button variant="outline" size="sm" onClick={() => navigate('/dashboard')}>
              <HiOutlineArrowLeft className="w-4 h-4 mr-2" /> Back to Dashboard
            </Button>
          }
        />

        {/* Tab Switcher */}
        <div className="flex border-b border-[var(--border-color)] gap-6">
          <button
            onClick={() => setActiveTab('ai')}
            className={`pb-3 text-sm font-semibold transition-colors border-b-2 flex items-center gap-2 ${
              activeTab === 'ai'
                ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span>AI Mock Interviews</span>
            <span className="px-2 py-0.5 rounded text-xs bg-[var(--bg-subtle)] text-[var(--text-secondary)] font-mono border border-[var(--border-color)]">
              {aiInterviews.length}
            </span>
          </button>
          <button
            onClick={() => setActiveTab('recruiter')}
            className={`pb-3 text-sm font-semibold transition-colors border-b-2 flex items-center gap-2 ${
              activeTab === 'recruiter'
                ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span>Live Recruiter Interviews</span>
            <span className="px-2 py-0.5 rounded text-xs bg-[var(--bg-subtle)] text-[var(--text-secondary)] font-mono border border-[var(--border-color)]">
              {pastEvaluations.length}
            </span>
          </button>
        </div>

        {loading ? (
          <div className="py-20 text-center space-y-3">
            <div className="w-10 h-10 border-4 border-primary-500 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-surface-500">Loading interview reports...</p>
          </div>
        ) : activeTab === 'ai' ? (
          /* AI Mock Interviews Tab */
          aiInterviews.length === 0 ? (
            <Card className="text-center p-12 space-y-4">
              <HiOutlineSparkles className="w-12 h-12 text-surface-400 mx-auto" />
              <h3 className="text-lg font-bold text-surface-900 dark:text-white">No AI Mock Interviews Yet</h3>
              <p className="text-sm text-surface-500 max-w-md mx-auto">
                Complete role-tailored technical and behavioral practice sessions to generate structured AI feedback reports.
              </p>
              <Button variant="primary" onClick={() => navigate('/interview')}>
                <HiOutlineSparkles className="w-4 h-4 mr-2" /> Start First AI Mock
              </Button>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {aiInterviews.map((item) => {
                const rawScore = item.overallScore;
                const scoreDisplay = rawScore !== undefined && rawScore !== null
                  ? `${rawScore > 10 ? Math.round(rawScore) : Math.round(rawScore * 10)}%`
                  : null;

                return (
                  <Card key={item._id} className="hover:border-primary-300 dark:hover:border-primary-700 transition-all">
                    <CardContent className="p-5 space-y-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-base font-bold text-surface-900 dark:text-white">{item.role}</p>
                          <p className="text-xs text-surface-500">
                            Category: <span className="capitalize font-semibold text-surface-700 dark:text-surface-300">{item.category}</span> &bull; Difficulty: <span className="capitalize">{item.difficulty}</span>
                          </p>
                        </div>
                        {scoreDisplay ? (
                          <div className="text-right">
                            <span className="text-sm font-bold font-mono text-emerald-600 dark:text-emerald-400">
                              {scoreDisplay}
                            </span>
                            <span className="text-[10px] text-surface-400 block">Overall Score</span>
                          </div>
                        ) : (
                          <Badge variant="warning" size="sm">In Progress</Badge>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-surface-200 dark:border-surface-800 text-xs">
                        <span className="text-surface-500">
                          {item.duration ? `${Math.round(item.duration / 60)} mins` : `${item.totalQuestions || 5} questions`}
                          {' • '}
                          {new Date(item.completedAt || item.createdAt).toLocaleDateString()}
                        </span>
                        <Link
                          to={item.status === 'in_progress' ? '/interview' : `/reports?type=ai&id=${item._id}`}
                          className="text-primary-600 font-semibold hover:underline"
                        >
                          {item.status === 'in_progress' ? 'Resume Session →' : 'View Full Report →'}
                        </Link>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )
        ) : (
          /* Recruiter Live Evaluations Tab */
          pastEvaluations.length === 0 ? (
            <Card className="text-center p-12 space-y-4">
              <HiOutlineBriefcase className="w-12 h-12 text-surface-400 mx-auto" />
              <h3 className="text-lg font-bold text-surface-900 dark:text-white">No Recruiter Reports Yet</h3>
              <p className="text-sm text-surface-500 max-w-md mx-auto">
                Complete a live 1-on-1 mock interview with an industry recruiter to receive detailed performance rubrics and feedback.
              </p>
              <Button variant="primary" onClick={() => navigate('/live-interview')}>
                <HiOutlineSparkles className="w-4 h-4 mr-2" /> Start Live Connect Mock
              </Button>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pastEvaluations.map((item) => (
                <Card key={item.id} className="hover:border-primary-300 dark:hover:border-primary-700 transition-all">
                  <CardContent className="p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-base font-bold text-surface-900 dark:text-white">{item.targetRole}</p>
                        <p className="text-xs text-surface-500">Difficulty: <span className="capitalize">{item.difficulty}</span></p>
                      </div>
                      {getRecommendationBadge(item.recommendation)}
                    </div>

                    <div className="grid grid-cols-3 gap-2 p-3 rounded-xl glass-surface-subtle text-center">
                      <div>
                        <p className="text-[10px] text-surface-500 font-semibold uppercase">Tech</p>
                        <p className="text-sm font-bold text-primary-600">{item.technicalScore}/10</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-surface-500 font-semibold uppercase">Comm</p>
                        <p className="text-sm font-bold text-emerald-600">{item.communicationScore}/10</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-surface-500 font-semibold uppercase">Overall</p>
                        <p className="text-sm font-bold text-surface-900 dark:text-white">{item.overallScore}/10</p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-surface-200 dark:border-surface-800 text-xs">
                      <span className="text-surface-500">
                        Interviewer: <strong className="text-surface-800 dark:text-surface-200">{item.recruiter?.name}</strong> ({item.recruiter?.company || 'Senior Engineer'})
                      </span>
                      <Link
                        to={`/reports/${item.requestId}`}
                        className="text-primary-600 font-semibold hover:underline"
                      >
                        View Report &rarr;
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )
        )}
      </div>
    );
  }

  // ----------------------------------------------------
  // DETAIL VIEW: CONSOLIDATED REPORT
  // ----------------------------------------------------
  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center space-y-4">
        <div className="w-12 h-12 border-4 border-primary-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-sm text-surface-600 dark:text-surface-400">Loading interview evaluation report...</p>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="max-w-2xl mx-auto p-12 text-center space-y-4">
        <HiOutlineExclamationCircle className="w-12 h-12 text-red-500 mx-auto" />
        <h2 className="text-xl font-bold">Report Not Found</h2>
        <p className="text-xs text-surface-500">The requested interview evaluation could not be loaded.</p>
        <Button variant="outline" onClick={() => navigate('/dashboard')}>Back to Dashboard</Button>
      </div>
    );
  }

  const { request, fresher, recruiter, evaluation, review } = report;

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 lg:p-8 space-y-8 animate-fade-in pb-16">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-surface-200 dark:border-surface-800 pb-5">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Badge variant="primary" size="sm">Phase 8 Complete</Badge>
            <Badge variant="success" size="sm">Evaluation Report</Badge>
            <span className="text-xs font-mono text-surface-400">Request ID: {request.id.substring(0, 8)}...</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-surface-900 dark:text-white tracking-tight">
            {request.targetRole} Mock Interview
          </h1>
          <p className="text-sm text-surface-500 mt-1">
            Conducted on {new Date(request.createdAt).toLocaleDateString()} &bull; Difficulty: <span className="capitalize font-semibold">{request.difficulty}</span>
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={() => navigate('/reports')}>
          <HiOutlineArrowLeft className="w-4 h-4 mr-2" /> All Reports
        </Button>
      </div>

      {/* Dual Participant Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Candidate Card */}
        <Card>
          <CardContent className="p-4 flex items-center gap-4">
            <div className="w-12 h-12 rounded-full glass-surface-subtle flex items-center justify-center text-[var(--text-primary)] font-bold shrink-0">
              <HiOutlineUser className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs text-surface-500 font-semibold uppercase tracking-wider">Candidate</p>
              <p className="text-base font-bold text-surface-900 dark:text-white">{fresher?.name || 'Fresher'}</p>
              <p className="text-xs text-surface-500">{fresher?.headline || 'Aspiring Professional'}</p>
            </div>
          </CardContent>
        </Card>

        {/* Recruiter Card */}
        <Card>
          <CardContent className="p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-[var(--glass-hover)] border border-[var(--glass-border)] flex items-center justify-center text-[var(--text-primary)] font-bold shrink-0">
                <HiOutlineBriefcase className="w-6 h-6" />
              </div>
              <div>
                <p className="text-xs text-surface-500 font-semibold uppercase tracking-wider">Senior Recruiter</p>
                <p className="text-base font-bold text-surface-900 dark:text-white">{recruiter?.name || 'Assigned Recruiter'}</p>
                <p className="text-xs text-surface-500">{recruiter?.jobTitle || 'Lead Tech Recruiter'} &bull; {recruiter?.company || 'Top Tech'}</p>
              </div>
            </div>
            {recruiter?.rating && (
              <div className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 border border-amber-200 dark:border-amber-800 text-xs font-bold">
                <HiStar className="w-4 h-4 text-amber-500" />
                <span>{recruiter.rating}</span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* -------------------------------------------------- */}
      {/* SECTION 1: RECRUITER EVALUATION RUBRIC (AC-REP-1)  */}
      {/* -------------------------------------------------- */}
      {evaluation ? (
        <div className="space-y-6">
          <Card className="glass-surface-strong border-[var(--glass-border-strong)]">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-surface-200 dark:border-surface-800 pb-4">
              <div>
                <CardTitle className="text-lg">Recruiter Performance Evaluation</CardTitle>
                <CardDescription>Comprehensive scoring rubric and hiring recommendation</CardDescription>
              </div>
              {getRecommendationBadge(evaluation.recommendation)}
            </CardHeader>
            <CardContent className="p-6 space-y-6">
              {/* Scorecard Meters */}
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl glass-surface-subtle border border-[var(--glass-border)] text-center shadow-xs">
                  <p className="text-xs font-semibold text-surface-500 uppercase">Overall Readiness</p>
                  <p className="text-3xl font-extrabold text-primary-600 mt-1">{evaluation.overallScore}</p>
                  <span className="text-[10px] text-surface-400">out of 10.0</span>
                </div>
                <div className="p-4 rounded-xl glass-surface-subtle border border-[var(--glass-border)] text-center shadow-xs">
                  <p className="text-xs font-semibold text-surface-500 uppercase">Technical Knowledge</p>
                  <p className="text-3xl font-extrabold text-emerald-600 mt-1">{evaluation.technicalScore}</p>
                  <span className="text-[10px] text-surface-400">40% weight</span>
                </div>
                <div className="p-4 rounded-xl glass-surface-subtle border border-[var(--glass-border)] text-center shadow-xs">
                  <p className="text-xs font-semibold text-surface-500 uppercase">Problem Solving</p>
                  <p className="text-3xl font-extrabold text-[var(--text-primary)] mt-1">{evaluation.problemSolvingScore}</p>
                  <span className="text-[10px] text-surface-400">30% weight</span>
                </div>
                <div className="p-4 rounded-xl glass-surface-subtle border border-[var(--glass-border)] text-center shadow-xs">
                  <p className="text-xs font-semibold text-surface-500 uppercase">Communication</p>
                  <p className="text-3xl font-extrabold text-[var(--text-primary)] mt-1">{evaluation.communicationScore}</p>
                  <span className="text-[10px] text-surface-400">30% weight</span>
                </div>
              </div>

              {/* Strengths & Growth Areas */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="p-4 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/60 space-y-3">
                  <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-200 font-semibold text-sm">
                    <HiOutlineCheckCircle className="w-5 h-5 text-emerald-600" />
                    <span>Key Observed Strengths</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {evaluation.strengths.map((str, idx) => (
                      <span key={str || `eval-str-${idx}`} className="px-2.5 py-1 rounded-md bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200 text-xs font-medium">
                        {str}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 space-y-3">
                  <div className="flex items-center gap-2 text-amber-800 dark:text-amber-200 font-semibold text-sm">
                    <HiOutlineExclamationCircle className="w-5 h-5 text-amber-600" />
                    <span>Targeted Growth Areas</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {evaluation.growthAreas.map((ga, idx) => (
                      <span key={ga || `eval-ga-${idx}`} className="px-2.5 py-1 rounded-md bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 text-xs font-medium">
                        {ga}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Actionable Feedback Box */}
              <div className="p-5 rounded-xl border border-[var(--glass-border)] glass-surface-subtle space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-surface-500">Interviewer&apos;s Actionable Guidance</p>
                <p className="text-sm text-surface-800 dark:text-surface-200 whitespace-pre-line leading-relaxed italic">
                  &ldquo;{evaluation.actionableFeedback}&rdquo;
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : isRecruiterUser ? (
        /* Recruiter has NOT submitted evaluation yet -> Show Evaluation Form */
        <Card className="border-primary-300 dark:border-primary-700">
          <CardHeader>
            <Badge variant="primary" size="sm">Recruiter Action Required</Badge>
            <CardTitle className="mt-2">Submit Candidate Evaluation Rubric</CardTitle>
            <CardDescription>
              Complete your assessment for candidate <strong>{fresher?.name}</strong>. This evaluation updates candidate readiness analytics.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmitEvaluation} className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-xs font-bold uppercase text-surface-600">Technical Knowledge</label>
                    <span className="text-sm font-bold text-primary-600">{technicalScore}/10</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    step="0.5"
                    value={technicalScore}
                    onChange={(e) => setTechnicalScore(e.target.value)}
                    className="w-full accent-primary-600"
                  />
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-xs font-bold uppercase text-surface-600">Problem Solving</label>
                    <span className="text-sm font-bold text-primary-600">{problemSolvingScore}/10</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    step="0.5"
                    value={problemSolvingScore}
                    onChange={(e) => setProblemSolvingScore(e.target.value)}
                    className="w-full accent-primary-600"
                  />
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-xs font-bold uppercase text-surface-600">Communication</label>
                    <span className="text-sm font-bold text-primary-600">{communicationScore}/10</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="10"
                    step="0.5"
                    value={communicationScore}
                    onChange={(e) => setCommunicationScore(e.target.value)}
                    className="w-full accent-primary-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-surface-600 mb-2">Hiring Recommendation</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { id: 'strong_hire', label: 'Strong Hire', color: 'border-emerald-500 text-emerald-600' },
                    { id: 'hire', label: 'Hire', color: 'border-primary-500 text-primary-600' },
                    { id: 'leaning_hire', label: 'Leaning Hire', color: 'border-amber-500 text-amber-600' },
                    { id: 'no_hire', label: 'No Hire', color: 'border-red-500 text-red-600' },
                  ].map((rec) => (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => setRecommendation(rec.id)}
                      className={`p-3 rounded-xl border text-xs font-bold transition-all ${
                        recommendation === rec.id
                          ? `${rec.color} glass-surface-strong shadow-sm ring-2 ring-[var(--btn-primary-bg)]`
                          : 'border-[var(--glass-border)] text-[var(--text-secondary)] hover:bg-[var(--glass-hover)]'
                      }`}
                    >
                      {rec.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-surface-600 mb-1">Key Strengths (comma-separated)</label>
                <input
                  type="text"
                  value={strengthsInput}
                  onChange={(e) => setStrengthsInput(e.target.value)}
                  className="input-field"
                  placeholder="e.g. Clean async architecture, Solid React hooks knowledge"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-surface-600 mb-1">Targeted Growth Areas (comma-separated)</label>
                <input
                  type="text"
                  value={growthAreasInput}
                  onChange={(e) => setGrowthAreasInput(e.target.value)}
                  className="input-field"
                  placeholder="e.g. Distributed caching, Complex query optimization"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-surface-600 mb-1">Detailed Actionable Feedback</label>
                <textarea
                  rows={4}
                  value={actionableFeedback}
                  onChange={(e) => setActionableFeedback(e.target.value)}
                  required
                  className="input-field !p-4 font-sans"
                  placeholder="Provide concrete examples, suggested readings, or design patterns that will help the candidate excel in future interviews..."
                />
              </div>

              <Button type="submit" size="lg" disabled={submittingEval} className="w-full justify-center">
                {submittingEval ? 'Saving Rubric...' : 'Submit Evaluation & Finalize'}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : (
        /* Fresher is waiting for recruiter to submit evaluation */
        <Card className="p-8 text-center space-y-3">
          <HiOutlineClock className="w-10 h-10 text-primary-500 mx-auto" />
          <h3 className="text-base font-bold">Interviewer Evaluation Pending</h3>
          <p className="text-xs text-surface-500 max-w-md mx-auto">
            Your senior recruiter ({recruiter?.name || 'Interviewer'}) is compiling your comprehensive performance scoring and written feedback. You will see it here once submitted.
          </p>
        </Card>
      )}

      {/* -------------------------------------------------- */}
      {/* SECTION 2: FRESHER RECRUITER REVIEW (AC-REP-2)     */}
      {/* -------------------------------------------------- */}
      {review ? (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base">Candidate Feedback for Interviewer</CardTitle>
                <CardDescription>Submitted by candidate {fresher?.name}</CardDescription>
              </div>
              <div className="flex items-center gap-1 text-amber-500">
                {[1, 2, 3, 4, 5].map((star) => (
                  <HiStar
                    key={star}
                    className={`w-5 h-5 ${star <= review.rating ? 'text-amber-400' : 'text-surface-300 dark:text-surface-700'}`}
                  />
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-3 p-3 rounded-xl glass-surface-subtle text-center text-xs">
              <div>
                <span className="text-surface-500 font-medium">Punctuality:</span>{' '}
                <strong className="text-surface-900 dark:text-white">{review.punctualityRating}/5</strong>
              </div>
              <div>
                <span className="text-surface-500 font-medium">Helpfulness:</span>{' '}
                <strong className="text-surface-900 dark:text-white">{review.helpfulnessRating}/5</strong>
              </div>
              <div>
                <span className="text-surface-500 font-medium">Feedback:</span>{' '}
                <strong className="text-surface-900 dark:text-white">{review.feedbackQualityRating}/5</strong>
              </div>
            </div>

            {review.reviewText && (
              <p className="text-xs text-surface-700 dark:text-surface-300 italic">
                &ldquo;{review.reviewText}&rdquo;
              </p>
            )}
          </CardContent>
        </Card>
      ) : !isRecruiterUser ? (
        /* Fresher has NOT reviewed recruiter yet -> Show Review Form */
        <Card className="glass-card-strong">
          <CardHeader>
            <Badge variant="primary" size="sm">Your Feedback Matters</Badge>
            <CardTitle className="mt-2 text-base">Rate Your Recruiter</CardTitle>
            <CardDescription>
              How was your experience interviewing with {recruiter?.name || 'your recruiter'} from {recruiter?.company || 'Top Tech'}?
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmitReview} className="space-y-5">
              {/* Star Rating */}
              <div>
                <label className="block text-xs font-bold uppercase text-surface-600 mb-2">Overall Rating (1 - 5 Stars)</label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setStarRating(star)}
                      className="p-1 text-amber-400 hover:scale-110 transition-transform"
                    >
                      {star <= starRating ? <HiStar className="w-8 h-8" /> : <HiOutlineStar className="w-8 h-8 text-surface-400" />}
                    </button>
                  ))}
                  <span className="ml-3 text-sm font-bold text-surface-700 dark:text-surface-300">
                    {starRating} out of 5 Stars
                  </span>
                </div>
              </div>

              {/* Sub-ratings */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] font-semibold text-surface-500 mb-1">Punctuality</label>
                  <select
                    value={punctualityRating}
                    onChange={(e) => setPunctualityRating(parseInt(e.target.value, 10))}
                    className="input-field !p-2 !text-xs"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>{n} Stars</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-surface-500 mb-1">Helpfulness</label>
                  <select
                    value={helpfulnessRating}
                    onChange={(e) => setHelpfulnessRating(parseInt(e.target.value, 10))}
                    className="input-field !p-2 !text-xs"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>{n} Stars</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-surface-500 mb-1">Feedback Quality</label>
                  <select
                    value={feedbackQualityRating}
                    onChange={(e) => setFeedbackQualityRating(parseInt(e.target.value, 10))}
                    className="input-field !p-2 !text-xs"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>{n} Stars</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase text-surface-600 mb-1">Optional Comments</label>
                <textarea
                  rows={2}
                  value={reviewText}
                  onChange={(e) => setReviewText(e.target.value)}
                  placeholder="Share details about what went well or how the interviewer conducted the mock..."
                  className="input-field !p-3 !text-xs font-sans"
                />
              </div>

              <Button type="submit" disabled={submittingReview}>
                {submittingReview ? 'Submitting...' : 'Submit Recruiter Rating'}
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
