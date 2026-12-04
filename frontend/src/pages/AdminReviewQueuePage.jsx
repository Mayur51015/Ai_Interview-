import { useState, useEffect, useCallback } from 'react';
import {
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  CheckCircle,
  XCircle,
  Search,
  Filter,
  Clock,
  User,
  RefreshCw,
  FileText,
  Edit3,
  Scale,
  History,
  Award,
  ChevronRight,
  Sliders,
} from 'lucide-react';
import { reviewQueueAPI } from '../api';
import Card, { CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import toast from 'react-hot-toast';

export default function AdminReviewQueuePage() {
  const [activeTab, setActiveTab] = useState('pending'); // 'pending' | 'resolved' | 'all'
  const [filterType, setFilterType] = useState('all'); // 'all' | 'adversarial' | 'confidence' | 'divergence'
  const [search, setSearch] = useState('');
  const [queueItems, setQueueItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    pendingCount: 0,
    resolvedCount: 0,
    adversarialCount: 0,
    overrideCount: 0,
    dismissedCount: 0,
    divergentCount: 0,
    totalFlagged: 0,
  });
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [page, setPage] = useState(1);

  // Detail & Resolution Modal
  const [selectedSessionId, setSelectedSessionId] = useState(null);
  const [sessionDetail, setSessionDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  // Form State
  const [resolveAction, setResolveAction] = useState('OVERRIDE_SCORE');
  const [reasonCode, setReasonCode] = useState('SCORING_CALIBRATION');
  const [adjustedScore, setAdjustedScore] = useState('');
  const [targetQuestionNumber, setTargetQuestionNumber] = useState('');
  const [reviewerNotes, setReviewerNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Load review queue statistics
  const loadStats = useCallback(async () => {
    try {
      const res = await reviewQueueAPI.getStats();
      if (res.data?.success) {
        setStats(res.data.data);
      }
    } catch {
      // silently handle stats failure
    }
  }, []);

  // Load review queue list
  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await reviewQueueAPI.getQueue({
        status: activeTab,
        filter: filterType !== 'all' ? filterType : undefined,
        search: search.trim() || undefined,
        page,
        limit: 15,
      });

      if (res.data?.success) {
        setQueueItems(res.data.data || []);
        setPagination(res.data.pagination || { page: 1, total: 0, totalPages: 1 });
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load review queue');
    } finally {
      setLoading(false);
    }
  }, [activeTab, filterType, search, page]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  // Open inspection modal
  const handleInspectSession = async (interviewId) => {
    setSelectedSessionId(interviewId);
    setModalOpen(true);
    setDetailLoading(true);

    // Reset resolution form
    setResolveAction('OVERRIDE_SCORE');
    setReasonCode('SCORING_CALIBRATION');
    setAdjustedScore('');
    setTargetQuestionNumber('');
    setReviewerNotes('');

    try {
      const res = await reviewQueueAPI.getItem(interviewId);
      if (res.data?.success) {
        setSessionDetail(res.data.data);
        if (res.data.data.report?.overallScore !== undefined) {
          setAdjustedScore(String(res.data.data.report.overallScore));
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load session details');
      setModalOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  // Submit resolution decision
  const handleSubmitResolution = async (e) => {
    e.preventDefault();
    if (!reviewerNotes.trim() || reviewerNotes.trim().length < 10) {
      toast.error('Reviewer notes must be at least 10 characters detailing your audit rationale.');
      return;
    }

    if (resolveAction === 'OVERRIDE_SCORE') {
      const scoreNum = parseFloat(adjustedScore);
      if (isNaN(scoreNum) || scoreNum < 0 || scoreNum > 10) {
        toast.error('Adjusted score must be a number between 0.0 and 10.0');
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        action: resolveAction,
        reasonCode,
        reviewerNotes: reviewerNotes.trim(),
        adjustedScore: resolveAction === 'OVERRIDE_SCORE' ? parseFloat(adjustedScore) : undefined,
        questionNumber: targetQuestionNumber ? parseInt(targetQuestionNumber, 10) : undefined,
      };

      const res = await reviewQueueAPI.resolve(selectedSessionId, payload);
      if (res.data?.success) {
        toast.success(`Session resolved: ${resolveAction}`);
        setModalOpen(false);
        loadQueue();
        loadStats();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit resolution');
    } finally {
      setSubmitting(false);
    }
  };

  // Render Flag Type Badge
  const renderFlagBadge = (flagType) => {
    switch (flagType) {
      case 'ADVERSARIAL':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-400 border border-rose-500/30">
            <ShieldAlert className="w-3 h-3" /> Adversarial Flag
          </span>
        );
      case 'SCORE_DIVERGENCE':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--glass-surface-strong)] text-[var(--text-primary)] border border-[var(--glass-border-strong)]">
            <Scale className="w-3 h-3" /> Score Divergence
          </span>
        );
      case 'LOW_CONFIDENCE':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
            <AlertTriangle className="w-3 h-3" /> Low Confidence
          </span>
        );
      case 'FACTUAL_ERROR':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border)]">
            <Sliders className="w-3 h-3" /> Factual Discrepancy
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--glass-surface)] text-[var(--text-secondary)] border border-[var(--glass-border)]">
            <Clock className="w-3 h-3" /> Review Flagged
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] flex items-center gap-2">
            <ShieldCheck className="w-7 h-7 text-emerald-500" />
            Evaluation Review Queue
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Audit flagged AI evaluations, resolve adversarial input detections, and arbitrate score disputes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              loadStats();
              loadQueue();
            }}
            className="flex items-center gap-1.5"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* KPI Stats Bar */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <Card className="glass-card border-amber-500/25">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-amber-600 dark:text-amber-400 uppercase tracking-wider">Pending Audit</p>
            <p className="text-2xl font-bold text-[var(--text-primary)] mt-1">{stats.pendingCount}</p>
          </CardContent>
        </Card>
        <Card className="glass-card border-emerald-500/25">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">Resolved</p>
            <p className="text-2xl font-bold text-[var(--text-primary)] mt-1">{stats.resolvedCount}</p>
          </CardContent>
        </Card>
        <Card className="glass-card border-rose-500/25">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400 uppercase tracking-wider">Adversarial</p>
            <p className="text-2xl font-bold text-[var(--text-primary)] mt-1">{stats.adversarialCount}</p>
          </CardContent>
        </Card>
        <Card className="glass-card border-[var(--glass-border-strong)]">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">Overridden</p>
            <p className="text-2xl font-bold text-[var(--text-primary)] mt-1">{stats.overrideCount}</p>
          </CardContent>
        </Card>
        <Card className="glass-card">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[var(--text-muted)] uppercase tracking-wider">Dismissed</p>
            <p className="text-2xl font-bold text-[var(--text-primary)] mt-1">{stats.dismissedCount}</p>
          </CardContent>
        </Card>
        <Card className="glass-card border-[var(--glass-border-strong)]">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-[var(--text-secondary)] uppercase tracking-wider">Divergent Duals</p>
            <p className="text-2xl font-bold text-[var(--text-primary)] mt-1">{stats.divergentCount}</p>
          </CardContent>
        </Card>
      </div>

      {/* Main Table Card with Controls */}
      <Card className="glass-card">
        <CardHeader className="border-b border-[var(--glass-border)] pb-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* Status Tabs */}
            <div className="flex items-center space-x-1 glass-surface p-1 rounded-lg border border-[var(--glass-border)]">
              <button
                onClick={() => {
                  setActiveTab('pending');
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  activeTab === 'pending'
                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                Pending Review ({stats.pendingCount})
              </button>
              <button
                onClick={() => {
                  setActiveTab('resolved');
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  activeTab === 'resolved'
                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                Resolved ({stats.resolvedCount})
              </button>
              <button
                onClick={() => {
                  setActiveTab('all');
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  activeTab === 'all'
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                All Flagged
              </button>
            </div>

            {/* Filter & Search Bar */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5 glass-surface border border-[var(--glass-border)] rounded-lg px-2.5 py-1">
                <Filter className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                <select
                  value={filterType}
                  onChange={(e) => {
                    setFilterType(e.target.value);
                    setPage(1);
                  }}
                  className="bg-transparent text-xs text-[var(--text-primary)] border-none focus:outline-none cursor-pointer"
                >
                  <option value="all">All Flag Types</option>
                  <option value="adversarial">Adversarial / Cheating</option>
                  <option value="divergence">Score Divergence</option>
                  <option value="confidence">Low Model Confidence</option>
                </select>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  placeholder="Search role or category..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className="glass-surface border border-[var(--glass-border)] rounded-lg pl-8 pr-3 py-1 text-xs text-[var(--text-primary)] focus:border-[var(--glass-border-strong)] focus:outline-none w-48"
                />
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="p-12 text-center text-[var(--text-muted)]">
              <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-500" />
              Loading review queue sessions...
            </div>
          ) : queueItems.length === 0 ? (
            <div className="p-12 text-center text-[var(--text-muted)]">
              <CheckCircle className="w-10 h-10 text-emerald-500/60 mx-auto mb-2" />
              <p className="text-sm font-medium text-[var(--text-primary)]">No sessions currently in this review queue</p>
              <p className="text-xs text-[var(--text-secondary)] mt-1">All flagged sessions have been arbitrated and resolved.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-[var(--text-secondary)]">
                <thead className="glass-surface-subtle text-[var(--text-muted)] uppercase tracking-wider text-[11px] border-b border-[var(--glass-border)]">
                  <tr>
                    <th className="py-3 px-4">Candidate</th>
                    <th className="py-3 px-4">Role & Track</th>
                    <th className="py-3 px-4">Flag Reason</th>
                    <th className="py-3 px-4">Score</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--glass-border)]">
                  {queueItems.map((item) => (
                    <tr key={item.interviewId} className="hover:bg-[var(--glass-hover)] transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-xs border border-emerald-500/25">
                            {item.candidate.name?.charAt(0) || 'C'}
                          </div>
                          <div>
                            <p className="font-semibold text-[var(--text-primary)]">{item.candidate.name}</p>
                            <p className="text-[11px] text-[var(--text-muted)]">{item.candidate.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-[var(--text-primary)]">{item.role}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {item.category} • <span className="uppercase">{item.experienceLevel}</span>
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <div className="space-y-1">
                          {renderFlagBadge(item.flagType)}
                          <p className="text-[11px] text-[var(--text-muted)] line-clamp-1 max-w-xs">{item.flagReason}</p>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-baseline gap-1">
                          <span className="text-sm font-bold text-[var(--text-primary)]">
                            {item.overallScore !== null ? Number(item.overallScore).toFixed(1) : '—'}
                          </span>
                          <span className="text-[var(--text-muted)] text-[10px]">/ 10</span>
                        </div>
                        {item.hasDualEvaluation && item.dualAgreementLevel && (
                          <p className="text-[10px] text-[var(--text-secondary)] mt-0.5">Dual: {item.dualAgreementLevel}</p>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        {item.isResolved ? (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 text-xs">
                            <CheckCircle className="w-3.5 h-3.5" />
                            {item.auditResolution?.actionTaken || 'Resolved'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 text-xs">
                            <AlertTriangle className="w-3.5 h-3.5" /> Pending Audit
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Button
                          size="xs"
                          variant={item.isResolved ? 'outline' : 'primary'}
                          onClick={() => handleInspectSession(item.interviewId)}
                          className="inline-flex items-center gap-1 text-xs"
                        >
                          <Edit3 className="w-3 h-3" />
                          {item.isResolved ? 'Audit History' : 'Arbitrate'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-[var(--glass-border)] text-xs text-[var(--text-muted)]">
              <div>
                Showing page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="xs"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <Button
                  size="xs"
                  variant="outline"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Inspect & Arbitrate Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Human Reviewer Audit & Dispute Resolution"
        className="max-w-4xl"
      >
        {detailLoading || !sessionDetail ? (
          <div className="p-8 text-center text-[var(--text-muted)]">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-500" />
            Loading session details and audit trail...
          </div>
        ) : (
          <div className="space-y-6">
            {/* Session Top Card */}
            <div className="glass-surface-strong rounded-lg p-4 border border-[var(--glass-border)] flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <p className="text-xs text-[var(--text-muted)] uppercase tracking-wider">Candidate Session</p>
                <h3 className="text-lg font-bold text-[var(--text-primary)]">
                  {sessionDetail.candidate.name} ({sessionDetail.candidate.email})
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  Track: <span className="text-[var(--text-primary)]">{sessionDetail.interview.category}</span> • Role:{' '}
                  <span className="text-[var(--text-primary)]">{sessionDetail.interview.role}</span> • Level:{' '}
                  <span className="text-[var(--text-primary)] uppercase">{sessionDetail.interview.experienceLevel}</span>
                </p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="text-xs text-[var(--text-muted)]">Current AI Score</p>
                  <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                    {sessionDetail.report?.overallScore !== undefined ? Number(sessionDetail.report.overallScore).toFixed(1) : '—'}
                    <span className="text-xs text-[var(--text-muted)] font-normal"> / 10</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Flag Trigger Details */}
            <div className="bg-rose-500/10 border border-rose-500/25 rounded-lg p-3">
              <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 flex items-center gap-1.5 uppercase tracking-wide">
                <ShieldAlert className="w-4 h-4" /> Trigger Rationale:
              </p>
              <p className="text-xs text-[var(--text-primary)] mt-1">
                {sessionDetail.interview.reviewReason || sessionDetail.report?.reviewReason || 'Flagged for human reviewer assessment.'}
              </p>
            </div>

            {/* Flagged Questions List */}
            {sessionDetail.flaggedQuestions && sessionDetail.flaggedQuestions.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-[var(--text-primary)]" />
                  Flagged Candidate Answers ({sessionDetail.flaggedQuestions.length})
                </h4>
                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                  {sessionDetail.flaggedQuestions.map((q) => (
                    <div key={q.questionNumber} className="glass-surface-subtle p-3 rounded-lg border border-[var(--glass-border)] text-xs">
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-semibold text-[var(--text-primary)]">Question {q.questionNumber}: {q.questionText}</span>
                        <span className="font-bold text-amber-600 dark:text-amber-400">{q.score}/10</span>
                      </div>
                      <p className="text-[var(--text-secondary)] bg-[var(--glass-surface)] p-2 rounded border border-[var(--glass-border)] italic font-mono text-[11px] line-clamp-3">
                        "{q.answerText || 'No answer recorded'}"
                      </p>
                      {q.evaluationLimitations && q.evaluationLimitations.length > 0 && (
                        <div className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                          <strong>Limitations:</strong> {q.evaluationLimitations.join('; ')}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Dual Scorecard Divergence Comparison (if applicable) */}
            {sessionDetail.dualScorecard && sessionDetail.dualScorecard.hasDualEvaluation && (
              <div className="glass-surface-strong border border-[var(--glass-border-strong)] rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5 uppercase tracking-wide">
                    <Scale className="w-4 h-4" /> Dual Evaluation Variance
                  </p>
                  <span className="text-xs px-2 py-0.5 rounded font-bold bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]">
                    {sessionDetail.dualScorecard.overallComparison.agreementLevel} (Δ {sessionDetail.dualScorecard.overallComparison.variance})
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-[var(--text-muted)]">AI Overall Score:</span>{' '}
                    <span className="font-bold text-[var(--text-primary)]">{sessionDetail.dualScorecard.overallComparison.aiOverallScore}/10</span>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)]">Human Expert Score:</span>{' '}
                    <span className="font-bold text-[var(--text-primary)]">{sessionDetail.dualScorecard.overallComparison.humanOverallScore}/10</span>
                  </div>
                </div>
              </div>
            )}

            {/* Audit History Log */}
            {sessionDetail.auditLogs && sessionDetail.auditLogs.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-[var(--text-secondary)] uppercase tracking-wider flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                  Audit Trail & Decision History ({sessionDetail.auditLogs.length})
                </h4>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {sessionDetail.auditLogs.map((log) => (
                    <div key={log.id} className="glass-surface-subtle p-2.5 rounded border border-[var(--glass-border)] text-xs flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-emerald-600 dark:text-emerald-400">{log.action}</span>
                          <span className="text-[10px] text-[var(--text-muted)] font-mono">[{log.reason_code}]</span>
                          {log.adjusted_score !== null && (
                            <span className="text-[11px] text-[var(--text-secondary)]">
                              (Score: {log.original_score ?? '—'} → <strong className="text-[var(--text-primary)]">{log.adjusted_score}</strong>)
                            </span>
                          )}
                        </div>
                        <p className="text-[var(--text-secondary)] text-[11px] mt-0.5">{log.reviewer_notes}</p>
                      </div>
                      <div className="text-right text-[10px] text-[var(--text-muted)] shrink-0 ml-2">
                        <p>{log.reviewer_email || 'Admin'}</p>
                        <p>{new Date(log.created_at).toLocaleDateString()}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Resolution Action Form */}
            <form onSubmit={handleSubmitResolution} className="border-t border-[var(--glass-border)] pt-4 space-y-4">
              <h4 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider flex items-center gap-1.5">
                <Edit3 className="w-3.5 h-3.5 text-emerald-500" />
                Submit Audit Determination
              </h4>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Decision Action Selector */}
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Audit Decision Action *
                  </label>
                  <select
                    value={resolveAction}
                    onChange={(e) => setResolveAction(e.target.value)}
                    className="input-field !p-2 !text-xs"
                  >
                    <option value="OVERRIDE_SCORE">OVERRIDE_SCORE — Calibrate & Adjust Score</option>
                    <option value="CONFIRM_ADVERSARIAL">CONFIRM_ADVERSARIAL — Confirm Cheating / Injection</option>
                    <option value="DISMISS_FLAG">DISMISS_FLAG — Dismiss Flag (False Positive)</option>
                    <option value="RE_EVALUATE">RE_EVALUATE — Request Full Re-evaluation</option>
                  </select>
                </div>

                {/* Reason Code */}
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Reason Code *
                  </label>
                  <select
                    value={reasonCode}
                    onChange={(e) => setReasonCode(e.target.value)}
                    className="input-field !p-2 !text-xs"
                  >
                    <option value="SCORING_CALIBRATION">SCORING_CALIBRATION — AI Score Too Lenient/Harsh</option>
                    <option value="PROMPT_INJECTION_CONFIRMED">PROMPT_INJECTION_CONFIRMED — Malicious Answer Pattern</option>
                    <option value="FALSE_POSITIVE">FALSE_POSITIVE — Flag Was Erroneous</option>
                    <option value="DUAL_SYNTHESIS_ARBITRATION">DUAL_SYNTHESIS_ARBITRATION — Human/AI Divergence Resolved</option>
                    <option value="CANDIDATE_DISPUTE_UPHELD">CANDIDATE_DISPUTE_UPHELD — Candidate Grievance Valid</option>
                    <option value="CANDIDATE_DISPUTE_DENIED">CANDIDATE_DISPUTE_DENIED — Candidate Grievance Invalid</option>
                  </select>
                </div>
              </div>

              {/* Dynamic Adjusted Score & Question Number when OVERRIDE_SCORE */}
              {resolveAction === 'OVERRIDE_SCORE' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 glass-surface-subtle p-3 rounded-lg border border-[var(--glass-border)]">
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                      Adjusted Score (0.0 – 10.0) *
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="10"
                      value={adjustedScore}
                      onChange={(e) => setAdjustedScore(e.target.value)}
                      placeholder="e.g. 7.5"
                      className="input-field !p-2 !text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                      Target Question Number (Optional)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={targetQuestionNumber}
                      onChange={(e) => setTargetQuestionNumber(e.target.value)}
                      placeholder="Leave blank for entire session"
                      className="input-field !p-2 !text-xs"
                    />
                  </div>
                </div>
              )}

              {/* Reviewer Notes (Mandatory) */}
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Reviewer Audit Rationale Notes (Mandatory, min 10 chars) *
                </label>
                <textarea
                  rows={3}
                  value={reviewerNotes}
                  onChange={(e) => setReviewerNotes(e.target.value)}
                  placeholder="Detail the technical rationale for this determination. This record is immutable and stored in the security audit trail."
                  className="input-field !p-2.5 !text-xs"
                />
              </div>

              {/* Form Buttons */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <Button variant="outline" type="button" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" type="submit" disabled={submitting}>
                  {submitting ? 'Recording Audit...' : 'Confirm & Save Audit Resolution'}
                </Button>
              </div>
            </form>
          </div>
        )}
      </Modal>
    </div>
  );
}
