import { useState, useEffect } from 'react';
import { integrityAPI } from '../api';
import PageHeader from '../components/layout/PageHeader';
import Card, { CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import toast from 'react-hot-toast';
import {
  ShieldAlert,
  ShieldCheck,
  Search,
  RefreshCw,
  Monitor,
  Sliders,
  Trash2,
  AlertTriangle,
  Clock,
  FileText,
} from 'lucide-react';

const STATUS_OPTIONS = [
  'ALL',
  'IN_PROGRESS',
  'SUBMITTED',
  'UNDER_REVIEW',
  'VERIFIED',
  'REASSESSMENT_REQUESTED',
  'REASSESSMENT_APPROVED',
  'REASSESSMENT_REQUIRED',
  'INVALIDATED',
];

const DECISION_OPTIONS = [
  { value: 'UNDER_REVIEW', label: 'Keep Under Review' },
  { value: 'VERIFIED', label: 'Mark Verified (No Issue)' },
  { value: 'REASSESSMENT_APPROVED', label: 'Approve Fresh Reassessment Attempt' },
  { value: 'REASSESSMENT_REQUIRED', label: 'Require Fresh Reassessment Attempt' },
  { value: 'INVALIDATED', label: 'Invalidate Attempt (Documented Reason Required)' },
];

function getStatusBadgeVariant(status) {
  switch (status) {
    case 'VERIFIED':
    case 'REASSESSMENT_APPROVED':
      return 'success';
    case 'INVALIDATED':
      return 'error';
    case 'UNDER_REVIEW':
    case 'REASSESSMENT_REQUESTED':
    case 'REASSESSMENT_REQUIRED':
      return 'warning';
    case 'IN_PROGRESS':
    case 'SUBMITTED':
      return 'info';
    default:
      return 'neutral';
  }
}

export default function AdminAssessmentIntegrityPage() {
  const [activeTab, setActiveTab] = useState('attempts');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [refreshTick, setRefreshTick] = useState(0);

  const [attempts, setAttempts] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  // Detail & Decision Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detail, setDetail] = useState(null);
  const [decision, setDecision] = useState('VERIFIED');
  const [explanation, setExplanation] = useState('');
  const [submittingDecision, setSubmittingDecision] = useState(false);
  const [purgingId, setPurgingId] = useState(null);

  // Policy State
  const [policy, setPolicy] = useState(null);
  const [policyLoading, setPolicyLoading] = useState(true);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [purgingExpired, setPurgingExpired] = useState(false);

  useEffect(() => {
    let active = true;
    integrityAPI
      .adminListAttempts({ status: statusFilter, flaggedOnly, search, page, limit: 20 })
      .then((res) => {
        if (!active) return;
        const payload = res.data?.data || {};
        setAttempts(payload.attempts || []);
        setPagination(payload.pagination || { page: 1, total: 0, totalPages: 1 });
      })
      .catch((err) => {
        if (active) toast.error(err.response?.data?.message || 'Failed to load integrity attempts');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [statusFilter, flaggedOnly, search, page, refreshTick]);

  useEffect(() => {
    let active = true;
    integrityAPI
      .getPolicy()
      .then((res) => {
        if (active && res.data?.data?.policy) {
          setPolicy(res.data.data.policy);
        }
      })
      .catch(() => {
        // Non-fatal
      })
      .finally(() => {
        if (active) setPolicyLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const triggerReload = () => {
    setLoading(true);
    setRefreshTick((t) => t + 1);
  };

  const handleOpenDetail = async (attemptId) => {
    setModalOpen(true);
    setDetailLoading(true);
    setDetail(null);
    setExplanation('');
    try {
      const res = await integrityAPI.adminGetAttemptDetail(attemptId);
      const data = res.data?.data || {};
      setDetail(data);
      const currentStatus = data.attempt?.reviewStatus;
      setDecision(
        ['UNDER_REVIEW', 'VERIFIED', 'REASSESSMENT_APPROVED', 'REASSESSMENT_REQUIRED', 'INVALIDATED'].includes(
          currentStatus
        )
          ? currentStatus
          : 'VERIFIED'
      );
      if (data.attempt?.adminDecision?.explanation) {
        setExplanation(data.attempt.adminDecision.explanation);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to inspect attempt timeline');
      setModalOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSubmitDecision = async (e) => {
    e.preventDefault();
    if (!detail?.attempt?._id) return;
    if (explanation.trim().length < 5) {
      toast.error('Please enter a documented explanation (at least 5 characters).');
      return;
    }
    setSubmittingDecision(true);
    try {
      await integrityAPI.adminSubmitDecision(detail.attempt._id, {
        decision,
        explanation: explanation.trim(),
      });
      toast.success(`Decision recorded: ${decision}`);
      const refreshed = await integrityAPI.adminGetAttemptDetail(detail.attempt._id);
      setDetail(refreshed.data?.data || null);
      triggerReload();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save decision');
    } finally {
      setSubmittingDecision(false);
    }
  };

  const handlePurgeAttemptEvidence = async (attemptId) => {
    setPurgingId(attemptId);
    try {
      await integrityAPI.adminPurgeAttemptEvidence(attemptId);
      toast.success('Encrypted event metadata purged cleanly while preserving audit headers.');
      const refreshed = await integrityAPI.adminGetAttemptDetail(attemptId);
      setDetail(refreshed.data?.data || null);
      triggerReload();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to purge attempt metadata');
    } finally {
      setPurgingId(null);
    }
  };

  const handleSavePolicy = async (e) => {
    e.preventDefault();
    if (!policy) return;
    setSavingPolicy(true);
    try {
      const payload = {
        name: policy.name,
        requireScreenShare: Boolean(policy.requireScreenShare),
        requireSystemAudio: Boolean(policy.requireSystemAudio),
        requireFullscreen: Boolean(policy.requireFullscreen),
        monitorTabVisibility: Boolean(policy.monitorTabVisibility),
        monitorCameraPermission: Boolean(policy.monitorCameraPermission),
        monitorMicrophonePermission: Boolean(policy.monitorMicrophonePermission),
        monitorNetwork: Boolean(policy.monitorNetwork),
        pauseOnMandatoryScreenShareStop: Boolean(policy.pauseOnMandatoryScreenShareStop),
        recordingEnabled: Boolean(policy.recordingEnabled),
        softWarningThreshold: Number(policy.softWarningThreshold || 1),
        strongWarningThreshold: Number(policy.strongWarningThreshold || 2),
        adminReviewFlagThreshold: Number(policy.adminReviewFlagThreshold || 4),
        maxAllowedPauseSeconds: Number(policy.maxAllowedPauseSeconds || 300),
        dataRetentionDays: Number(policy.dataRetentionDays || 30),
        purposeNotice: policy.purposeNotice,
        retentionNotice: policy.retentionNotice,
      };
      const res = await integrityAPI.adminUpdatePolicy(payload);
      if (res.data?.data?.policy) setPolicy(res.data.data.policy);
      toast.success('Verified assessment integrity policy saved.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update integrity policy');
    } finally {
      setSavingPolicy(false);
    }
  };

  const handlePurgeExpired = async () => {
    setPurgingExpired(true);
    try {
      const res = await integrityAPI.adminPurgeExpiredEvidence();
      const count = res.data?.data?.purgedAttemptsCount ?? 0;
      toast.success(`Retention purge complete: ${count} expired attempt(s) cleaned.`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Retention purge failed');
    } finally {
      setPurgingExpired(false);
    }
  };

  const flaggedCount = attempts.filter((a) => a.flaggedForAdminReview).length;
  const reassessRequestCount = attempts.filter((a) => a.reviewStatus === 'REASSESSMENT_REQUESTED').length;
  const activeCount = attempts.filter((a) => a.reviewStatus === 'IN_PROGRESS').length;

  return (
    <div className="page-container">
      <div className="max-w-7xl mx-auto space-y-6">
        <PageHeader
          title="Assessment Integrity &amp; Reassessment Governance"
          subtitle="Review transparent monitoring events, approve legitimate reassessment attempts, and manage configurable DPDPA-aligned integrity policies."
          actions={
            <div className="flex items-center gap-2">
              <Button
                variant={activeTab === 'attempts' ? 'primary' : 'outline'}
                size="sm"
                icon={ShieldAlert}
                onClick={() => setActiveTab('attempts')}
              >
                Verified Attempts
              </Button>
              <Button
                variant={activeTab === 'policy' ? 'primary' : 'outline'}
                size="sm"
                icon={Sliders}
                onClick={() => setActiveTab('policy')}
              >
                Policy &amp; Retention
              </Button>
            </div>
          }
        />

        {activeTab === 'attempts' && (
          <>
            {/* KPI Summary Row */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <Card>
                <CardContent className="p-4">
                  <span className="text-xs text-[var(--text-muted)] block">Visible Attempts</span>
                  <span className="text-2xl font-bold text-[var(--text-primary)]">{pagination.total ?? attempts.length}</span>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <span className="text-xs text-[var(--text-muted)] block">Flagged for Review</span>
                  <span className="text-2xl font-bold text-amber-600 dark:text-amber-400">{flaggedCount}</span>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <span className="text-xs text-[var(--text-muted)] block">Reassessment Requests</span>
                  <span className="text-2xl font-bold text-[var(--accent-primary)]">{reassessRequestCount}</span>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <span className="text-xs text-[var(--text-muted)] block">Active In Progress</span>
                  <span className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{activeCount}</span>
                </CardContent>
              </Card>
            </div>

            {/* Fairness Principle Notice */}
            <div className="p-3.5 rounded-lg border border-sky-200 dark:border-sky-800/60 bg-sky-50/70 dark:bg-sky-950/25 text-xs text-[var(--text-secondary)] flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-sky-600 dark:text-sky-400 mt-0.5 shrink-0" />
              <span>
                <strong>Privacy-Aware Governance:</strong> Recorded visibility, fullscreen, or connectivity transitions are integrity signals — never automated proof of misconduct. Always review timelines and candidate explanations before recording a reassessment or validation decision.
              </span>
            </div>

            {/* Filters */}
            <Card>
              <CardContent className="p-4 flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    className="input-field pl-9"
                    placeholder="Search candidate name, email, or assessment role..."
                    value={search}
                    onChange={(e) => {
                      setLoading(true);
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>

                <select
                  className="input-field w-auto min-w-[190px]"
                  aria-label="Filter by review status"
                  value={statusFilter}
                  onChange={(e) => {
                    setLoading(true);
                    setStatusFilter(e.target.value);
                    setPage(1);
                  }}
                >
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      Status: {st === 'ALL' ? 'All Statuses' : st}
                    </option>
                  ))}
                </select>

                <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer select-none px-2 py-1.5 rounded-lg border border-[var(--border-color)] bg-[var(--surface-subtle)]">
                  <input
                    type="checkbox"
                    checked={flaggedOnly}
                    onChange={(e) => {
                      setLoading(true);
                      setFlaggedOnly(e.target.checked);
                      setPage(1);
                    }}
                  />
                  <span>Flagged Only</span>
                </label>

                <Button variant="outline" size="sm" icon={RefreshCw} onClick={triggerReload}>
                  Refresh
                </Button>
              </CardContent>
            </Card>

            {/* Attempts Table */}
            <Card>
              <CardContent className="p-0 overflow-x-auto">
                {loading ? (
                  <div className="p-8 text-center text-xs text-[var(--text-secondary)]">
                    Loading verified assessment telemetry...
                  </div>
                ) : attempts.length === 0 ? (
                  <div className="p-10 text-center space-y-2">
                    <ShieldCheck className="w-8 h-8 text-[var(--text-muted)] mx-auto" />
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      No verified assessment attempts match the selected filter
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      Verified sessions started in Mode B will appear here with their privacy-aware event timelines.
                    </p>
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border-color)] bg-[var(--surface-subtle)] text-[var(--text-muted)] uppercase text-[11px]">
                        <th className="p-3.5 font-semibold">Candidate &amp; Assessment</th>
                        <th className="p-3.5 font-semibold">Attempt / Session</th>
                        <th className="p-3.5 font-semibold">Screen Share</th>
                        <th className="p-3.5 font-semibold">Visibility / Fullscreen / Tech</th>
                        <th className="p-3.5 font-semibold">Review Status</th>
                        <th className="p-3.5 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-color)]">
                      {attempts.map((a) => (
                        <tr key={a._id} className="hover:bg-[var(--surface-hover)] transition-colors">
                          <td className="p-3.5">
                            <p className="font-semibold text-[var(--text-primary)]">{a.candidateName}</p>
                            <p className="text-[11px] text-[var(--text-muted)]">{a.candidateEmail}</p>
                            <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">{a.assessmentTitle}</p>
                          </td>
                          <td className="p-3.5">
                            <div className="font-semibold text-[var(--text-primary)]">
                              Attempt #{a.attemptNumber || 1}
                            </div>
                            <div className="text-[11px] text-[var(--text-muted)] capitalize">
                              Interview: {a.interviewStatus || 'N/A'}
                              {a.overallScore !== null && a.overallScore !== undefined
                                ? ` · ${Number(a.overallScore).toFixed(1)}/10`
                                : ''}
                            </div>
                          </td>
                          <td className="p-3.5">
                            <Badge
                              variant={
                                a.monitoringState?.screenShareStatus === 'active'
                                  ? 'success'
                                  : a.monitoringState?.screenShareStatus === 'not_required'
                                    ? 'neutral'
                                    : 'warning'
                              }
                            >
                              <Monitor className="w-3 h-3" />
                              {a.monitoringState?.screenShareStatus || 'pending'}
                            </Badge>
                          </td>
                          <td className="p-3.5 space-y-0.5 text-[11px] text-[var(--text-secondary)]">
                            <div>Tab Hidden: <strong className="text-[var(--text-primary)]">{a.counters?.tabHiddenCount ?? 0}</strong></div>
                            <div>Fullscreen Exit: <strong className="text-[var(--text-primary)]">{a.counters?.fullscreenExitCount ?? 0}</strong></div>
                            <div>
                              Tech Interrupt:{' '}
                              <strong className="text-[var(--text-primary)]">
                                {(a.counters?.networkDisconnectCount ?? 0) +
                                  (a.counters?.cameraLostCount ?? 0) +
                                  (a.counters?.microphoneLostCount ?? 0)}
                              </strong>{' '}
                              · Warnings: <strong className="text-[var(--text-primary)]">{a.counters?.warningCount ?? 0}</strong>
                            </div>
                          </td>
                          <td className="p-3.5">
                            <div className="flex flex-col gap-1 items-start">
                              <Badge variant={getStatusBadgeVariant(a.reviewStatus)}>
                                {String(a.reviewStatus || '').replace(/_/g, ' ')}
                              </Badge>
                              {a.flaggedForAdminReview && (
                                <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                                  <AlertTriangle className="w-3 h-3" /> Admin Review Flagged
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-3.5 text-right">
                            <Button
                              variant="secondary"
                              size="sm"
                              icon={FileText}
                              onClick={() => handleOpenDetail(a._id)}
                            >
                              Inspect Timeline
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>
          </>
        )}

        {activeTab === 'policy' && (
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle>Verified Assessment Policy &amp; DPDPA Retention Settings</CardTitle>
                  <CardDescription>
                    Configure default monitoring capabilities, progressive warning thresholds, and encrypted evidence retention windows.
                  </CardDescription>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  icon={Trash2}
                  loading={purgingExpired}
                  onClick={handlePurgeExpired}
                >
                  Purge Expired Evidence Now
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {policyLoading || !policy ? (
                <div className="py-6 text-xs text-[var(--text-secondary)]">Loading active policy...</div>
              ) : (
                <form onSubmit={handleSavePolicy} className="space-y-6 text-xs">
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {[
                      ['requireScreenShare', 'Require Screen Sharing (getDisplayMedia)'],
                      ['requireSystemAudio', 'Request System Audio Track (Avoid unless required)'],
                      ['requireFullscreen', 'Require Fullscreen Monitoring'],
                      ['monitorTabVisibility', 'Monitor Tab Visibility (Page Visibility API)'],
                      ['monitorCameraPermission', 'Monitor Camera Permission Status'],
                      ['monitorMicrophonePermission', 'Monitor Microphone Permission Status'],
                      ['monitorNetwork', 'Monitor Network Interruptions & Auto-Pause'],
                      ['pauseOnMandatoryScreenShareStop', 'Pause Assessment When Mandatory Screen Share Stops'],
                      ['recordingEnabled', 'Require Separate Recording Consent (Strict Retention)'],
                    ].map(([key, label]) => (
                      <label
                        key={key}
                        className="flex items-start gap-2.5 p-3 rounded-lg border border-[var(--border-color)] bg-[var(--surface-subtle)] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(policy[key])}
                          onChange={(e) => setPolicy((prev) => ({ ...prev, [key]: e.target.checked }))}
                          className="mt-0.5"
                        />
                        <span className="font-medium text-[var(--text-primary)]">{label}</span>
                      </label>
                    ))}
                  </div>

                  <div className="grid sm:grid-cols-5 gap-3">
                    <div>
                      <label className="block font-semibold text-[var(--text-primary)] mb-1">Soft Warning After</label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        className="input-field"
                        value={policy.softWarningThreshold ?? 1}
                        onChange={(e) => setPolicy((p) => ({ ...p, softWarningThreshold: Number(e.target.value) }))}
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[var(--text-primary)] mb-1">Strong Warning After</label>
                      <input
                        type="number"
                        min={1}
                        max={30}
                        className="input-field"
                        value={policy.strongWarningThreshold ?? 2}
                        onChange={(e) => setPolicy((p) => ({ ...p, strongWarningThreshold: Number(e.target.value) }))}
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[var(--text-primary)] mb-1">Review Flag After</label>
                      <input
                        type="number"
                        min={2}
                        max={50}
                        className="input-field"
                        value={policy.adminReviewFlagThreshold ?? 4}
                        onChange={(e) => setPolicy((p) => ({ ...p, adminReviewFlagThreshold: Number(e.target.value) }))}
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[var(--text-primary)] mb-1">Max Pause Allowance (s)</label>
                      <input
                        type="number"
                        min={60}
                        max={3600}
                        className="input-field"
                        value={policy.maxAllowedPauseSeconds ?? 300}
                        onChange={(e) => setPolicy((p) => ({ ...p, maxAllowedPauseSeconds: Number(e.target.value) }))}
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[var(--text-primary)] mb-1">Data Retention (Days)</label>
                      <input
                        type="number"
                        min={1}
                        max={365}
                        className="input-field"
                        value={policy.dataRetentionDays ?? 30}
                        onChange={(e) => setPolicy((p) => ({ ...p, dataRetentionDays: Number(e.target.value) }))}
                      />
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-[var(--text-primary)] mb-1">
                        Pre-Assessment Purpose Notice
                      </label>
                      <textarea
                        className="input-field min-h-[84px]"
                        value={policy.purposeNotice || ''}
                        onChange={(e) => setPolicy((p) => ({ ...p, purposeNotice: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[var(--text-primary)] mb-1">
                        Data Retention &amp; Privacy Notice
                      </label>
                      <textarea
                        className="input-field min-h-[84px]"
                        value={policy.retentionNotice || ''}
                        onChange={(e) => setPolicy((p) => ({ ...p, retentionNotice: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <Button type="submit" variant="primary" loading={savingPolicy}>
                      Save Integrity Policy
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>
        )}

        {/* Attempt Inspection & Decision Modal */}
        <Modal
          isOpen={modalOpen}
          onClose={() => !submittingDecision && setModalOpen(false)}
          title={
            detail?.attempt
              ? `${detail.attempt.userId?.name || 'Candidate'} — Attempt #${detail.attempt.attemptNumber || 1}`
              : 'Verified Attempt Integrity Review'
          }
          description={
            detail?.attempt?.interviewId
              ? `${detail.attempt.interviewId.role} (${detail.attempt.interviewId.category}) · ${detail.attempt.interviewId.difficulty}`
              : 'Audit event timeline and record reassessment decision'
          }
          size="3xl"
        >
          {detailLoading || !detail?.attempt ? (
            <div className="py-8 text-center text-xs text-[var(--text-secondary)]">
              Loading decrypted timeline &amp; attempt telemetry...
            </div>
          ) : (
            <div className="space-y-5 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-2.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-color)] overflow-hidden">
                  <span className="text-[11px] text-[var(--text-muted)] block mb-0.5">Review Status</span>
                  <Badge variant={getStatusBadgeVariant(detail.attempt.reviewStatus)} className="text-[11px] leading-tight">
                    {String(detail.attempt.reviewStatus || '').replace(/_/g, ' ')}
                  </Badge>
                </div>
                <div className="p-2.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-color)]">
                  <span className="text-[11px] text-[var(--text-muted)] block">Total Paused</span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {detail.attempt.timing?.totalPausedSeconds ?? 0}s
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-color)]">
                  <span className="text-[11px] text-[var(--text-muted)] block">Consent Timestamp</span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {detail.attempt.consent?.acceptedAt
                      ? new Date(detail.attempt.consent.acceptedAt).toLocaleString()
                      : 'N/A'}
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-color)]">
                  <span className="text-[11px] text-[var(--text-muted)] block">Metadata Retention</span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {detail.attempt.retention?.evidenceDeletedAt
                      ? 'Purged'
                      : detail.attempt.retention?.retentionExpiresAt
                        ? `Expires ${new Date(detail.attempt.retention.retentionExpiresAt).toLocaleDateString()}`
                        : 'Active'}
                  </span>
                </div>
              </div>

              {detail.attempt.reassessmentRequest?.reason && (
                <div className="p-3 rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 space-y-1">
                  <div className="font-semibold text-amber-800 dark:text-amber-300">
                    Candidate Reassessment Request
                  </div>
                  <p className="text-[var(--text-primary)] font-medium">
                    Reason: {detail.attempt.reassessmentRequest.reason}
                  </p>
                  {detail.attempt.reassessmentRequest.candidateExplanation && (
                    <p className="text-[var(--text-secondary)]">
                      {detail.attempt.reassessmentRequest.candidateExplanation}
                    </p>
                  )}
                </div>
              )}

              {/* Chronological Event Timeline */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" /> Integrity Event Timeline ({detail.timeline?.length || 0})
                  </h4>
                  {!detail.attempt.retention?.evidenceDeletedAt && (
                    <Button
                      variant="outline"
                      size="sm"
                      icon={Trash2}
                      loading={purgingId === detail.attempt._id}
                      onClick={() => handlePurgeAttemptEvidence(detail.attempt._id)}
                    >
                      Purge Encrypted Metadata
                    </Button>
                  )}
                </div>

                <div className="max-h-60 overflow-y-auto border border-[var(--border-color)] rounded-lg divide-y divide-[var(--border-color)]">
                  {(!detail.timeline || detail.timeline.length === 0) ? (
                    <div className="p-4 text-center text-[var(--text-muted)]">
                      No integrity interruptions recorded during this attempt.
                    </div>
                  ) : (
                    detail.timeline.map((ev) => (
                      <div key={ev._id || ev.eventId} className="p-2.5 flex flex-col gap-1 bg-[var(--surface-card)]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-[var(--text-primary)]">{ev.eventType}</span>
                            {ev.warningLevel && ev.warningLevel !== 'none' && (
                              <Badge variant={ev.warningLevel === 'review_flag' ? 'error' : 'warning'}>
                                {ev.warningLevel}
                              </Badge>
                            )}
                            {ev.durationSeconds !== null && ev.durationSeconds !== undefined && (
                              <span className="text-[11px] font-mono text-[var(--text-muted)]">
                                Duration: {ev.durationSeconds}s
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {new Date(ev.eventTimestamp).toLocaleString()}
                          </span>
                        </div>
                        {ev.warningMessage && (
                          <p className="text-[11px] text-[var(--text-secondary)]">{ev.warningMessage}</p>
                        )}
                        {ev.decryptedDetails && Object.keys(ev.decryptedDetails).length > 0 && (
                          <p className="text-[10px] font-mono text-[var(--text-muted)]">
                            {JSON.stringify(ev.decryptedDetails)}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Administrator Decision Form */}
              <form onSubmit={handleSubmitDecision} className="space-y-3 pt-2 border-t border-[var(--border-color)]">
                <h4 className="font-semibold text-[var(--text-primary)]">
                  Record Administrator Decision (Original attempt &amp; scores remain preserved)
                </h4>
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-[var(--text-secondary)] mb-1">Decision Status</label>
                    <select
                      className="input-field"
                      value={decision}
                      onChange={(e) => setDecision(e.target.value)}
                    >
                      {DECISION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block font-medium text-[var(--text-secondary)] mb-1">
                    Documented Explanation <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    className="input-field min-h-[80px]"
                    placeholder="Document why this attempt is verified, approved for reassessment, or invalidated..."
                    value={explanation}
                    onChange={(e) => setExplanation(e.target.value)}
                    required
                    minLength={5}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" onClick={() => setModalOpen(false)} disabled={submittingDecision}>
                    Close
                  </Button>
                  <Button type="submit" variant="primary" loading={submittingDecision}>
                    Save Administrator Decision
                  </Button>
                </div>
              </form>
            </div>
          )}
        </Modal>
      </div>
    </div>
  );
}
