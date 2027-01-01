import { useState, useEffect } from 'react';
import { useLocation, useSearchParams, Link } from 'react-router-dom';
import { learningAPI, settingsAPI } from '../api';
import PageHeader from '../components/layout/PageHeader';
import Card, { CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import { formatInUserTimezone, toDateInputValue } from '../utils/timezone';
import toast from 'react-hot-toast';
import {
  BookOpen,
  Plus,
  CheckCircle2,
  Clock,
  RefreshCw,
  Flame,
  AlertTriangle,
  Sparkles,
  Play,
  Calendar,
  Award,
  Trash2,
  Sliders,
} from 'lucide-react';

export default function LearningPlannerPage() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const queryPlanId = searchParams.get('planId');
  const queryAppId = searchParams.get('applicationId');
  const prefillPlan = location.state?.prefillPlan || null;

  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  const [timezone, setTimezone] = useState('UTC');

  const [dashboard, setDashboard] = useState(null);
  const [plans, setPlans] = useState([]);
  const [gapCandidates, setGapCandidates] = useState([]);
  const [selectedPlanId, setSelectedPlanId] = useState(queryPlanId || null);
  const [activePlan, setActivePlan] = useState(null);
  const [expandedTaskId, setExpandedTaskId] = useState(null);

  // Plan Generation Modal (Consent-Gated)
  const [genOpen, setGenOpen] = useState(Boolean(prefillPlan));
  const [genForm, setGenForm] = useState(() => ({
    skillName: prefillPlan?.skillName || '',
    targetRole: prefillPlan?.targetRole || '',
    difficultyLevel: 'intermediate',
    sourceType: prefillPlan?.sourceType || 'manual',
    sourceId: prefillPlan?.sourceId || '',
    sourceLabel: prefillPlan?.sourceLabel || '',
    baselineScore: prefillPlan?.baselineScore ?? '',
    baselineSummary: prefillPlan?.baselineSummary || '',
    identifiedGapsText: Array.isArray(prefillPlan?.identifiedGaps) ? prefillPlan.identifiedGaps.join('\n') : '',
    applicationId: prefillPlan?.applicationId || queryAppId || '',
    debriefId: prefillPlan?.debriefId || '',
    consentAccepted: false,
  }));
  const [generatingPlan, setGeneratingPlan] = useState(false);

  // Task Modals (Skip / Reschedule / Notes)
  const [skipTaskTarget, setSkipTaskTarget] = useState(null);
  const [skipReason, setSkipReason] = useState('');
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [taskNotesDrafts, setTaskNotesDrafts] = useState({});
  const [taskBusyId, setTaskBusyId] = useState(null);

  // Spaced Review Interval Config
  const [cadenceInput, setCadenceInput] = useState('0, 1, 3, 5, 7');
  const [savingCadence, setSavingCadence] = useState(false);

  // Reassessment Modal
  const [reassessModalOpen, setReassessModalOpen] = useState(false);
  const [activeReassessment, setActiveReassessment] = useState(null);
  const [reassessAnswers, setReassessAnswers] = useState({});
  const [creatingReassess, setCreatingReassess] = useState(false);
  const [submittingReassess, setSubmittingReassess] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      learningAPI.getDashboard(),
      learningAPI.listPlans(queryAppId ? { applicationId: queryAppId } : {}),
      learningAPI.discoverGaps(),
      settingsAPI.getSettings(),
    ])
      .then(([dashRes, plansRes, gapsRes, setRes]) => {
        if (!active) return;
        if (dashRes.status === 'fulfilled' && dashRes.value?.data?.data) {
          setDashboard(dashRes.value.data.data);
          if (dashRes.value.data.data.timezone) setTimezone(dashRes.value.data.data.timezone);
        }
        if (plansRes.status === 'fulfilled' && plansRes.value?.data?.data) {
          const list = plansRes.value.data.data.plans || [];
          setPlans(list);
          if (!selectedPlanId && list.length > 0) {
            setSelectedPlanId(list[0]._id);
          }
        }
        if (gapsRes.status === 'fulfilled' && gapsRes.value?.data?.data) {
          setGapCandidates(gapsRes.value.data.data.gapCandidates || []);
        }
        if (setRes.status === 'fulfilled' && setRes.value?.data?.data?.settings?.preferences?.timezone) {
          setTimezone(setRes.value.data.data.settings.preferences.timezone);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshTick, queryAppId, selectedPlanId]);

  useEffect(() => {
    if (!selectedPlanId) return undefined;
    let active = true;
    learningAPI
      .getPlan(selectedPlanId)
      .then((res) => {
        if (!active || !res.data?.data?.plan) return;
        const plan = res.data.data.plan;
        setActivePlan(plan);
        setCadenceInput((plan.spacedReview?.intervalConfigDays || [0, 1, 3, 5, 7]).join(', '));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedPlanId, refreshTick]);

  const triggerReload = () => setRefreshTick((t) => t + 1);

  const openGeneratorFromGap = (gap) => {
    if (gap.hasActivePlan && gap.activePlanId) {
      setSelectedPlanId(gap.activePlanId);
      toast('An active plan already exists for this skill; opened it below.');
      return;
    }
    setGenForm({
      skillName: gap.skillName || '',
      targetRole: gap.targetRole || '',
      difficultyLevel: 'intermediate',
      sourceType: gap.sourceType || 'manual',
      sourceId: gap.sourceId || '',
      sourceLabel: gap.sourceLabel || '',
      baselineScore: gap.baselineScore ?? '',
      baselineSummary: gap.baselineSummary || '',
      identifiedGapsText: (gap.identifiedGaps || []).join('\n'),
      applicationId: gap.applicationId || queryAppId || '',
      debriefId: gap.debriefId || '',
      consentAccepted: false,
    });
    setGenOpen(true);
  };

  const handleGeneratePlan = async (e) => {
    e.preventDefault();
    if (!genForm.consentAccepted) {
      toast.error('Please confirm your consent before generating a personalized plan.');
      return;
    }
    if (genForm.skillName.trim().length < 2) {
      toast.error('Skill name is required.');
      return;
    }

    setGeneratingPlan(true);
    try {
      const payload = {
        skillName: genForm.skillName.trim(),
        targetRole: genForm.targetRole.trim(),
        difficultyLevel: genForm.difficultyLevel,
        sourceType: genForm.sourceType,
        sourceId: genForm.sourceId,
        sourceLabel: genForm.sourceLabel,
        baselineScore: genForm.baselineScore !== '' ? Number(genForm.baselineScore) : null,
        baselineSummary: genForm.baselineSummary.trim(),
        identifiedGaps: genForm.identifiedGapsText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        applicationId: genForm.applicationId || null,
        debriefId: genForm.debriefId || null,
        consentAccepted: true,
      };
      const res = await learningAPI.createPlan(payload);
      const created = res.data?.data?.plan;
      toast.success(`Microlearning plan created for ${created?.skillName || genForm.skillName}`);
      setGenOpen(false);
      if (created?._id) {
        setSelectedPlanId(created._id);
        setActivePlan(created);
      }
      triggerReload();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to generate learning plan');
    } finally {
      setGeneratingPlan(false);
    }
  };

  const runTaskAction = async (planId, taskId, data, successMessage = '') => {
    setTaskBusyId(taskId);
    try {
      const res = await learningAPI.updateTask(planId, taskId, data);
      if (res.data?.data?.plan) setActivePlan(res.data.data.plan);
      if (successMessage) toast.success(successMessage);
      triggerReload();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Task action failed');
    } finally {
      setTaskBusyId(null);
    }
  };

  const handleSaveCadence = async () => {
    if (!activePlan) return;
    const nums = cadenceInput
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => !Number.isNaN(n) && n >= 0);
    if (nums.length < 5) {
      toast.error('Provide 5 comma-separated day offsets (e.g., 0, 1, 3, 5, 7).');
      return;
    }
    setSavingCadence(true);
    try {
      const res = await learningAPI.updatePlan(activePlan._id, { intervalConfigDays: nums.slice(0, 5) });
      setActivePlan(res.data?.data?.plan);
      toast.success('Spaced review schedule updated');
      triggerReload();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update spaced review schedule');
    } finally {
      setSavingCadence(false);
    }
  };

  const handleOpenReassessment = async () => {
    if (!activePlan) return;
    setCreatingReassess(true);
    try {
      const res = await learningAPI.createReassessment(activePlan._id);
      const rec = res.data?.data?.reassessment;
      setActiveReassessment(rec);
      const initAns = {};
      (rec?.questions || []).forEach((q) => {
        initAns[q.questionId] = '';
      });
      setReassessAnswers(initAns);
      setReassessModalOpen(true);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to prepare targeted reassessment');
    } finally {
      setCreatingReassess(false);
    }
  };

  const handleSubmitReassessment = async (e) => {
    e.preventDefault();
    if (!activePlan || !activeReassessment) return;
    const answers = Object.entries(reassessAnswers).map(([questionId, answerText]) => ({
      questionId,
      answerText: String(answerText || '').trim(),
    }));
    if (answers.every((a) => !a.answerText)) {
      toast.error('Please write at least one reassessment response.');
      return;
    }
    setSubmittingReassess(true);
    try {
      const res = await learningAPI.submitReassessment(
        activePlan._id,
        activeReassessment.reassessmentId,
        answers
      );
      if (res.data?.data?.plan) setActivePlan(res.data.data.plan);
      toast.success('Reassessment evaluated and compared against baseline!');
      setReassessModalOpen(false);
      triggerReload();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Reassessment evaluation failed');
    } finally {
      setSubmittingReassess(false);
    }
  };

  const stats = dashboard?.stats || {
    activeLearningPlans: 0,
    completedPlans: 0,
    completedActivities: 0,
    pendingActivities: 0,
    learningStreak: 0,
  };

  return (
    <div className="page-container">
      <div className="max-w-7xl mx-auto space-y-6">
        <PageHeader
          title="Microlearning & Skill Recovery Planner"
          subtitle="Turn real assessment weaknesses and interview debrief gaps into structured practice activities, configurable spaced reviews, and evidence-backed reassessments."
          actions={
            <Button
              variant="primary"
              size="sm"
              icon={Plus}
              onClick={() => {
                setGenForm({
                  skillName: '',
                  targetRole: '',
                  difficultyLevel: 'intermediate',
                  sourceType: 'manual',
                  sourceId: '',
                  sourceLabel: 'Custom Skill Focus',
                  baselineScore: '',
                  baselineSummary: '',
                  identifiedGapsText: '',
                  applicationId: queryAppId || '',
                  debriefId: '',
                  consentAccepted: false,
                });
                setGenOpen(true);
              }}
            >
              Custom Recovery Plan
            </Button>
          }
        />

        {/* Learning Dashboard KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          {[
            ['Active Plans', stats.activeLearningPlans, BookOpen],
            ['Completed Activities', stats.completedActivities, CheckCircle2],
            ['Pending Activities', stats.pendingActivities, Clock],
            ['Learning Streak', `${stats.learningStreak} ${stats.learningStreak === 1 ? 'Day' : 'Days'}`, Flame],
            ['Completed Plans', stats.completedPlans, Award],
          ].map(([label, val, IconComp]) => (
            <Card key={label}>
              <CardContent className="p-4 flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-medium text-[var(--text-muted)] block">{label}</span>
                  <span className="text-xl font-semibold text-[var(--text-primary)] mt-1 block tabular-nums">{val}</span>
                </div>
                <IconComp className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Detected Assessment Gaps Ready to Convert */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              Detected Competency Gaps from Assessments &amp; Debriefs ({gapCandidates.length})
            </CardTitle>
            <CardDescription>
              Sourced strictly from your completed AI Mock Reports, Real Interview Debriefs, Skill Gap Analysis, and Project Defense records.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-xs">
            {gapCandidates.length === 0 ? (
              <p className="text-[var(--text-muted)] py-2">
                No unaddressed assessment gaps detected yet. Complete an AI mock, real interview debrief, or create a custom plan above.
              </p>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {gapCandidates.slice(0, 6).map((gap) => (
                  <div key={gap.competencyKey} className="p-3 rounded-md border border-[var(--border-color)] bg-[var(--surface-subtle)] flex flex-col justify-between gap-2.5">
                    <div className="space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-[var(--text-primary)]">{gap.skillName}</span>
                        <Badge variant="info">{gap.sourceType.replace(/_/g, ' ')}</Badge>
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)]">{gap.sourceLabel}</p>
                      <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2">{gap.baselineSummary}</p>
                    </div>
                    <Button
                      variant={gap.hasActivePlan ? 'secondary' : 'outline'}
                      size="sm"
                      onClick={() => openGeneratorFromGap(gap)}
                    >
                      {gap.hasActivePlan ? 'Open Active Plan' : 'Build Recovery Plan'}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Rail: Saved Plans + Spaced Review Schedule Queue */}
          <div className="lg:col-span-4 space-y-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Your Learning Plans ({plans.length})</CardTitle>
              </CardHeader>
              <CardContent className="p-2 space-y-1.5 text-xs">
                {loading ? (
                  <p className="p-4 text-center text-[var(--text-muted)]">Loading plans...</p>
                ) : plans.length === 0 ? (
                  <p className="p-4 text-center text-[var(--text-muted)]">
                    No active learning plans yet. Choose a detected gap above or create a custom plan.
                  </p>
                ) : (
                  plans.map((p) => {
                    const done = (p.tasks || []).filter((t) => t.taskStatus === 'completed').length;
                    const total = (p.tasks || []).length;
                    const isSelected = selectedPlanId === p._id;
                    return (
                      <button
                        key={p._id}
                        type="button"
                        onClick={() => setSelectedPlanId(p._id)}
                        className={`w-full text-left p-3 rounded-md border transition-colors ${
                          isSelected
                            ? 'bg-[var(--accent-subtle)] border-[var(--accent-border)]'
                            : 'border-[var(--border-color)] hover:bg-[var(--surface-hover)]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-[var(--text-primary)]">{p.skillName}</span>
                          <Badge variant={p.status === 'completed' ? 'success' : 'primary'}>{p.status}</Badge>
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 capitalize">
                          {p.difficultyLevel} · {done}/{total} activities completed
                        </p>
                      </button>
                    );
                  })
                )}
              </CardContent>
            </Card>

            {/* Recent Improvements & Upcoming Reviews */}
            {(dashboard?.recentImprovements?.length || 0) > 0 && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Award className="w-4 h-4 text-emerald-500" />
                    Recent Reassessment Results
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-xs">
                  {dashboard.recentImprovements.slice(0, 5).map((imp) => (
                    <div key={imp.reassessmentId} className="p-2.5 rounded-md border border-[var(--border-color)] bg-[var(--surface-subtle)]">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[var(--text-primary)]">{imp.skillName}</span>
                        <Badge variant="success">{imp.newScore}/10</Badge>
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                        {imp.baselineScore !== null ? `Baseline ${imp.baselineScore}/10 -> ${imp.newScore}/10 (${imp.scoreDelta >= 0 ? '+' : ''}${imp.scoreDelta})` : `Score recorded: ${imp.newScore}/10`}
                      </p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>

          {/* Right Workspace: Selected Plan Tasks, Spaced Review & Reassessment Comparison */}
          <div className="lg:col-span-8 space-y-5">
            {!activePlan ? (
              <Card>
                <CardContent className="p-10 text-center text-xs text-[var(--text-muted)]">
                  Select a learning plan on the left or convert a detected competency gap above to begin structured practice.
                </CardContent>
              </Card>
            ) : (
              <>
                <Card>
                  <CardHeader>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <CardTitle>{activePlan.skillName} Recovery Plan</CardTitle>
                        <CardDescription>
                          Difficulty: <span className="capitalize">{activePlan.difficultyLevel}</span> · Source:{' '}
                          {activePlan.sourceEvidence?.sourceLabel || activePlan.sourceEvidence?.sourceType}
                          {activePlan.sourceEvidence?.baselineScore !== null &&
                            activePlan.sourceEvidence?.baselineScore !== undefined &&
                            ` · Baseline: ${activePlan.sourceEvidence.baselineScore}/10`}
                        </CardDescription>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="primary"
                          size="sm"
                          icon={Play}
                          loading={creatingReassess}
                          onClick={handleOpenReassessment}
                        >
                          Take Competency Reassessment
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={Trash2}
                          onClick={async () => {
                            await learningAPI.deletePlan(activePlan._id);
                            toast.success('Learning plan deleted');
                            setActivePlan(null);
                            setSelectedPlanId(null);
                            triggerReload();
                          }}
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4 text-xs">
                    {activePlan.applicationId && (
                      <div>
                        <Link
                          to={`/applications/${activePlan.applicationId}`}
                          className="text-xs font-medium text-[var(--accent-primary)] hover:underline"
                        >
                          View Linked Job Application →
                        </Link>
                      </div>
                    )}

                    {/* Learning Tasks List */}
                    <div className="space-y-3">
                      {(activePlan.tasks || []).map((task) => {
                        const isExpanded = expandedTaskId === task._id;
                        const isBusy = taskBusyId === task._id;
                        const noteValue =
                          taskNotesDrafts[task._id] !== undefined
                            ? taskNotesDrafts[task._id]
                            : (task.personalNotes || '');
                        return (
                          <div key={task._id} className="p-4 rounded-md border border-[var(--border-color)] bg-[var(--surface-card)] space-y-3">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-mono text-[11px] font-semibold text-[var(--accent-primary)]">
                                    Day {task.dayNumber}
                                  </span>
                                  <span className="font-semibold text-[var(--text-primary)]">{task.title}</span>
                                  <Badge
                                    variant={
                                      task.taskStatus === 'completed'
                                        ? 'success'
                                        : task.taskStatus === 'in_progress'
                                          ? 'primary'
                                          : task.taskStatus === 'skipped'
                                            ? 'warning'
                                            : 'neutral'
                                    }
                                  >
                                    {task.taskStatus.replace('_', ' ')}
                                  </Badge>
                                </div>
                                <p className="text-[11px] text-[var(--text-muted)]">
                                  Scheduled: {formatInUserTimezone(task.scheduledDate, timezone)} · ~{task.estimatedMinutes} min · Gap: {task.identifiedKnowledgeGap}
                                </p>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5">
                                {task.taskStatus === 'pending' && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    loading={isBusy}
                                    onClick={() => runTaskAction(activePlan._id, task._id, { action: 'start' }, 'Task started')}
                                  >
                                    Start
                                  </Button>
                                )}
                                {task.taskStatus !== 'completed' ? (
                                  <Button
                                    size="sm"
                                    variant="primary"
                                    loading={isBusy}
                                    onClick={() => runTaskAction(activePlan._id, task._id, { action: 'complete' }, 'Activity completed')}
                                  >
                                    Complete
                                  </Button>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    loading={isBusy}
                                    onClick={() => runTaskAction(activePlan._id, task._id, { action: 'reopen' }, 'Task reopened')}
                                  >
                                    Reopen
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setExpandedTaskId(isExpanded ? null : task._id)}
                                >
                                  {isExpanded ? 'Hide Details' : 'Details & Notes'}
                                </Button>
                              </div>
                            </div>

                            <div className="p-3 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] space-y-1.5">
                              <p>
                                <strong>Objective:</strong> {task.learningObjective}
                              </p>
                              <p className="text-[var(--text-secondary)]">
                                <strong>Concept Guide:</strong> {task.shortExplanation}
                              </p>
                              <p className="text-[var(--text-primary)]">
                                <strong>Practical Exercise:</strong> {task.practicalExercise}
                              </p>
                              <p className="text-[11px] text-[var(--text-muted)]">
                                <strong>Completion Criteria:</strong> {task.completionCriteria} · <strong>Check Activity:</strong> {task.reassessmentActivity}
                              </p>
                            </div>

                            {isExpanded && (
                              <div className="pt-2 border-t border-[var(--border-color)] space-y-3">
                                {task.suggestedResources?.length > 0 && (
                                  <div>
                                    <span className="font-semibold text-[var(--text-primary)] block mb-1">Suggested Resources</span>
                                    <ul className="list-disc pl-4 space-y-0.5 text-[var(--text-secondary)]">
                                      {task.suggestedResources.map((r, ri) => (
                                        <li key={ri}>
                                          [{r.resourceType}] {r.label} {r.urlOrQuery ? `— ${r.urlOrQuery}` : ''}
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                )}

                                {task.additionalPracticeNotes?.length > 0 && (
                                  <div className="p-2.5 rounded-md bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-800 space-y-1">
                                    <span className="font-semibold block">Extra Practice Prompts</span>
                                    {task.additionalPracticeNotes.map((pn, pi) => (
                                      <p key={pi} className="text-[var(--text-secondary)]">{pn}</p>
                                    ))}
                                  </div>
                                )}

                                <div className="space-y-1.5">
                                  <label className="font-semibold block">Personal Study Notes</label>
                                  <textarea
                                    className="input-field min-h-[60px]"
                                    placeholder="Record solutions, SQL queries, edge cases, or mistakes to remember..."
                                    value={noteValue}
                                    onChange={(e) =>
                                      setTaskNotesDrafts((prev) => ({ ...prev, [task._id]: e.target.value }))
                                    }
                                  />
                                  <div className="flex flex-wrap items-center gap-2">
                                    <Button
                                      size="sm"
                                      variant="secondary"
                                      loading={isBusy}
                                      onClick={() =>
                                        runTaskAction(
                                          activePlan._id,
                                          task._id,
                                          { action: 'save_notes', personalNotes: noteValue },
                                          'Notes saved'
                                        )
                                      }
                                    >
                                      Save Notes
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      icon={Calendar}
                                      onClick={() => {
                                        setRescheduleTarget(task);
                                        setRescheduleDate(toDateInputValue(task.scheduledDate));
                                      }}
                                    >
                                      Reschedule
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => {
                                        setSkipTaskTarget(task);
                                        setSkipReason('');
                                      }}
                                    >
                                      Skip Task
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      icon={Sparkles}
                                      loading={isBusy}
                                      onClick={() =>
                                        runTaskAction(
                                          activePlan._id,
                                          task._id,
                                          { action: 'request_practice' },
                                          'Generated additional practice drill'
                                        )
                                      }
                                    >
                                      More Practice
                                    </Button>
                                  </div>
                                </div>

                                {task.history?.length > 0 && (
                                  <div className="text-[11px] text-[var(--text-muted)]">
                                    History: {task.history.slice(-3).map((h) => `${h.action} (${formatInUserTimezone(h.timestamp, timezone)})`).join(' · ')}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>

                {/* Configurable Spaced Review Cadence */}
                <Card>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <CardTitle className="text-sm flex items-center gap-2">
                          <Sliders className="w-4 h-4 text-[var(--accent-primary)]" />
                          Configurable Spaced Review Cycle
                        </CardTitle>
                        <CardDescription>
                          Completing tasks builds familiarity; retention is verified only after spaced review and reassessment.
                        </CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="font-medium text-[var(--text-secondary)]">Day Offsets (5 checkpoints):</label>
                      <input
                        type="text"
                        className="input-field w-44"
                        value={cadenceInput}
                        onChange={(e) => setCadenceInput(e.target.value)}
                      />
                      <Button variant="secondary" size="sm" loading={savingCadence} onClick={handleSaveCadence}>
                        Update Intervals
                      </Button>
                    </div>

                    <div className="space-y-2">
                      {(activePlan.spacedReview?.stages || []).map((st) => (
                        <div key={st.stageKey} className="p-2.5 rounded-md border border-[var(--border-color)] flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-semibold text-[var(--text-primary)]">{st.label}</span>
                            <span className="text-[11px] text-[var(--text-muted)] ml-2">
                              Due {formatInUserTimezone(st.dueAt, timezone)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant={st.status === 'completed' ? 'success' : st.status === 'due' ? 'warning' : 'neutral'}>
                              {st.status}
                            </Badge>
                            {st.status !== 'completed' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  learningAPI.completeReviewStage(activePlan._id, st.stageKey).then((res) => {
                                    setActivePlan(res.data?.data?.plan);
                                    toast.success('Review stage completed');
                                    triggerReload();
                                  })
                                }
                              >
                                Complete Review
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                {/* Pre/Post Reassessment & Progress Comparisons */}
                {activePlan.reassessments?.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm flex items-center gap-2">
                        <RefreshCw className="w-4 h-4 text-[var(--accent-primary)]" />
                        Reassessment &amp; Progress Comparison History
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3 text-xs">
                      {activePlan.reassessments.map((r) => (
                        <div key={r.reassessmentId} className="p-3.5 rounded-md border border-[var(--border-color)] bg-[var(--surface-subtle)] space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-[var(--text-primary)]">
                              Competency Reassessment ({r.competencyTested} · {r.difficultyLevel})
                            </span>
                            {r.status === 'completed' ? (
                              <Badge variant="success">
                                Score: {r.newScore}/10
                                {r.scoreDelta !== null ? ` (${r.scoreDelta >= 0 ? '+' : ''}${r.scoreDelta} vs baseline)` : ''}
                              </Badge>
                            ) : (
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() => {
                                  setActiveReassessment(r);
                                  setReassessModalOpen(true);
                                }}
                              >
                                Resume Pending Quiz
                              </Button>
                            )}
                          </div>
                          {r.status === 'completed' && (
                            <>
                              <p className="text-[var(--text-secondary)]">
                                <strong>Activities Completed Prior:</strong> {r.activitiesCompletedCount} ·{' '}
                                <strong>Summary:</strong> {r.improvementSummary}
                              </p>
                              {r.remainingKnowledgeGaps?.length > 0 && (
                                <p className="text-amber-700 dark:text-amber-300">
                                  <strong>Remaining Gaps:</strong> {r.remainingKnowledgeGaps.join(', ')}
                                </p>
                              )}
                              <p className="text-[11px] text-[var(--text-muted)]">{r.disclaimer}</p>
                            </>
                          )}
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                )}
              </>
            )}
          </div>
        </div>

        {/* Consent-Gated Plan Generation Modal */}
        <Modal
          isOpen={genOpen}
          onClose={() => !generatingPlan && setGenOpen(false)}
          title="Generate Personalized Microlearning Plan"
          description="Convert verified knowledge gaps into structured daily practice exercises and spaced-review checkpoints."
          size="xl"
        >
          <form onSubmit={handleGeneratePlan} className="space-y-4 text-xs">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[var(--text-primary)] mb-1">
                  Skill / Competency <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  className="input-field"
                  placeholder="e.g. SQL JOIN operations"
                  value={genForm.skillName}
                  onChange={(e) => setGenForm((p) => ({ ...p, skillName: e.target.value }))}
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-primary)] mb-1">Difficulty Level</label>
                <select
                  className="input-field"
                  value={genForm.difficultyLevel}
                  onChange={(e) => setGenForm((p) => ({ ...p, difficultyLevel: e.target.value }))}
                >
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[var(--text-primary)] mb-1">
                Identified Gaps to Target (One per line)
              </label>
              <textarea
                className="input-field min-h-[85px]"
                placeholder="e.g. Distinguishing LEFT JOIN vs INNER JOIN filtering in ON vs WHERE clauses"
                value={genForm.identifiedGapsText}
                onChange={(e) => setGenForm((p) => ({ ...p, identifiedGapsText: e.target.value }))}
              />
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-md border border-[var(--border-color)] bg-[var(--surface-subtle)] cursor-pointer">
              <input
                type="checkbox"
                checked={genForm.consentAccepted}
                onChange={(e) => setGenForm((p) => ({ ...p, consentAccepted: e.target.checked }))}
                className="mt-0.5"
              />
              <span className="text-[var(--text-primary)]">
                I consent to using my recorded assessment results and interview debrief observations to generate this personalized learning recovery plan.
              </span>
            </label>

            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setGenOpen(false)} disabled={generatingPlan}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" icon={Sparkles} loading={generatingPlan}>
                Generate Learning Plan
              </Button>
            </div>
          </form>
        </Modal>

        {/* Reschedule Task Modal */}
        <Modal
          isOpen={Boolean(rescheduleTarget)}
          onClose={() => setRescheduleTarget(null)}
          title="Reschedule Learning Activity"
          description={rescheduleTarget?.title}
        >
          <div className="space-y-4 text-xs">
            <input
              type="date"
              className="input-field"
              value={rescheduleDate}
              onChange={(e) => setRescheduleDate(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setRescheduleTarget(null)}>Cancel</Button>
              <Button
                variant="primary"
                onClick={async () => {
                  if (!rescheduleDate) return;
                  await runTaskAction(
                    activePlan._id,
                    rescheduleTarget._id,
                    { action: 'reschedule', scheduledDate: rescheduleDate },
                    'Activity rescheduled'
                  );
                  setRescheduleTarget(null);
                }}
              >
                Save New Date
              </Button>
            </div>
          </div>
        </Modal>

        {/* Skip Task Modal */}
        <Modal
          isOpen={Boolean(skipTaskTarget)}
          onClose={() => setSkipTaskTarget(null)}
          title="Skip Learning Activity"
          description="Record a brief reason for skipping so your revision history stays transparent."
        >
          <div className="space-y-4 text-xs">
            <input
              type="text"
              className="input-field"
              placeholder="e.g. Already covered in database course lab"
              value={skipReason}
              onChange={(e) => setSkipReason(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setSkipTaskTarget(null)}>Cancel</Button>
              <Button
                variant="primary"
                onClick={async () => {
                  if (skipReason.trim().length < 3) {
                    toast.error('Please enter a brief skip reason (min 3 characters).');
                    return;
                  }
                  await runTaskAction(
                    activePlan._id,
                    skipTaskTarget._id,
                    { action: 'skip', skipReason: skipReason.trim() },
                    'Task skipped cleanly'
                  );
                  setSkipTaskTarget(null);
                }}
              >
                Confirm Skip
              </Button>
            </div>
          </div>
        </Modal>

        {/* Comparable Competency Reassessment Quiz Modal */}
        <Modal
          isOpen={reassessModalOpen}
          onClose={() => !submittingReassess && setReassessModalOpen(false)}
          title={`Competency Reassessment — ${activePlan?.skillName || ''}`}
          description={`Difficulty: ${activeReassessment?.difficultyLevel || 'intermediate'} · Evaluates improvement against your baseline evidence.`}
          size="2xl"
        >
          <form onSubmit={handleSubmitReassessment} className="space-y-4 text-xs">
            {(activeReassessment?.questions || []).map((q, idx) => (
              <div key={q.questionId} className="space-y-1.5">
                <label className="block font-semibold text-[var(--text-primary)]">
                  Q{idx + 1}. {q.questionText}
                </label>
                <textarea
                  className="input-field min-h-[80px]"
                  placeholder="Write your clear, structured response..."
                  value={reassessAnswers[q.questionId] || ''}
                  onChange={(e) =>
                    setReassessAnswers((prev) => ({ ...prev, [q.questionId]: e.target.value }))
                  }
                />
              </div>
            ))}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setReassessModalOpen(false)} disabled={submittingReassess}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={submittingReassess}>
                Submit &amp; Compare Against Baseline
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </div>
  );
}
