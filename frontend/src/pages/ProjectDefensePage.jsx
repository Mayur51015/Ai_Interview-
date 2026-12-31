import { useState, useEffect, useCallback } from 'react';
import PageHeader from '../components/layout/PageHeader';
import Card, { CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import { Tabs, TabList, TabTrigger, TabContent } from '../components/ui/Tabs';
import LoadingSpinner from '../components/common/LoadingSpinner';
import TransparentAssessmentCard from '../components/common/TransparentAssessmentCard';
import { projectDefenseAPI } from '../api';
import { getScoreColor } from '../utils/constants';
import toast from 'react-hot-toast';
import {
  ShieldCheck,
  Code2,
  GitBranch,
  Play,
  CheckCircle2,
  AlertTriangle,
  FileCode2,
  Trash2,
  Eye,
  Sparkles,
  BookOpen,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';

const REPO_STATUS_META = {
  inspected: { label: 'Public Repo Inspected', variant: 'success' },
  not_provided: { label: 'No Repository Provided', variant: 'neutral' },
  not_found: { label: 'Repository Not Accessible (404)', variant: 'warning' },
  inaccessible: { label: 'Private or Unreachable', variant: 'warning' },
  rate_limited: { label: 'GitHub Rate Limited', variant: 'warning' },
  invalid_url: { label: 'Invalid GitHub URL Format', variant: 'error' },
};

const EMPTY_FORM = {
  projectTitle: '',
  technologies: '',
  githubUrl: '',
  description: '',
  personalContribution: '',
  implementationDetails: '',
  documentation: '',
  sourceProjectRef: '',
  questionCount: 8,
};

export default function ProjectDefensePage() {
  const [activeTab, setActiveTab] = useState('setup');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [inspectingRepo, setInspectingRepo] = useState(false);
  const [repoPreview, setRepoPreview] = useState(null);
  const [importableProjects, setImportableProjects] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [lastAnswerResult, setLastAnswerResult] = useState(null);
  const [viewedReportSession, setViewedReportSession] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [answerText, setAnswerText] = useState('');

  const loadWorkspaceData = useCallback(async () => {
    try {
      const [impRes, listRes] = await Promise.allSettled([
        projectDefenseAPI.getImportableProjects(),
        projectDefenseAPI.listSessions({ limit: 20 }),
      ]);
      if (impRes.status === 'fulfilled') {
        setImportableProjects(impRes.value?.data?.data?.projects || []);
      }
      if (listRes.status === 'fulfilled') {
        const fetched = listRes.value?.data?.data?.sessions || [];
        setSessions(fetched);
      }
    } catch {
      // Non-fatal bootstrap
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    Promise.allSettled([
      projectDefenseAPI.getImportableProjects(),
      projectDefenseAPI.listSessions({ limit: 20 }),
    ]).then(([impRes, listRes]) => {
      if (!mounted) return;
      if (impRes.status === 'fulfilled') {
        setImportableProjects(impRes.value?.data?.data?.projects || []);
      }
      if (listRes.status === 'fulfilled') {
        setSessions(listRes.value?.data?.data?.sessions || []);
      }
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handleImportProject = (proj) => {
    setForm((prev) => ({
      ...prev,
      projectTitle: proj.projectTitle || '',
      technologies: Array.isArray(proj.technologies) ? proj.technologies.join(', ') : '',
      githubUrl: proj.githubUrl || '',
      description: proj.description || '',
      personalContribution: proj.personalContribution || '',
      implementationDetails: proj.implementationDetails || '',
      sourceProjectRef: proj.sourceProjectRef || '',
    }));
    setRepoPreview(null);
    toast.success(`Loaded "${proj.projectTitle}" from your ${proj.source === 'resume' ? 'Resume' : 'Profile'}`);
  };

  const handleInspectRepo = async () => {
    if (!form.githubUrl.trim()) {
      toast.error('Enter a GitHub repository URL first');
      return;
    }
    setInspectingRepo(true);
    try {
      const res = await projectDefenseAPI.inspectRepo(form.githubUrl.trim());
      const inspection = res.data?.data?.inspection;
      setRepoPreview(inspection);
      if (inspection?.status === 'inspected') {
        toast.success(`Inspected public metadata for ${inspection.repoFullName}`);
      } else {
        toast(inspection?.limitationNotice || 'Repository could not be inspected publicly');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to inspect GitHub URL');
    } finally {
      setInspectingRepo(false);
    }
  };

  const handleStartDefense = async (e) => {
    e.preventDefault();
    if (!form.projectTitle.trim() || form.description.trim().length < 15) {
      toast.error('Please enter a project title and at least 15 characters describing the project.');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        ...form,
        technologies: form.technologies
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        questionCount: Number(form.questionCount) || 8,
      };
      const res = await projectDefenseAPI.startSession(payload);
      const created = res.data?.data?.session;
      setActiveSession(created);
      setLastAnswerResult(null);
      setAnswerText('');
      setActiveTab('viva');
      toast.success(`Defense session started (${created.totalQuestions} questions across core project areas)`);
      loadWorkspaceData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to start project defense');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenSession = async (sessionId) => {
    setLoading(true);
    try {
      const res = await projectDefenseAPI.getSession(sessionId);
      const session = res.data?.data?.session;
      if (session.status === 'COMPLETED') {
        setViewedReportSession(session);
        setActiveTab('reports');
      } else {
        setActiveSession(session);
        setLastAnswerResult(null);
        setAnswerText('');
        setActiveTab('viva');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not load project defense session');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitDefenseAnswer = async () => {
    if (!activeSession) return;
    const trimmed = answerText.trim();
    if (trimmed.length < 5) {
      toast.error('Please enter a detailed answer (at least 5 characters)');
      return;
    }
    setSubmitting(true);
    try {
      const res = await projectDefenseAPI.submitAnswer(activeSession._id, { answerText: trimmed });
      const data = res.data?.data;
      setActiveSession(data.session);
      setLastAnswerResult(data);
      setAnswerText('');
      toast.success(
        data.isFollowUpGenerated
          ? 'Answer evaluated — contextual follow-up added to probe deeper'
          : 'Defense answer evaluated'
      );
    } catch (err) {
      toast.error(err.response?.data?.message || 'Evaluation failed. Please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleNextDefenseQuestion = () => {
    setLastAnswerResult(null);
    setAnswerText('');
  };

  const handleCompleteSession = async (overrideSession = null) => {
    const target = overrideSession || activeSession;
    if (!target) return;
    setSubmitting(true);
    try {
      const res = await projectDefenseAPI.completeSession(target._id);
      const completed = res.data?.data?.session;
      setActiveSession(null);
      setLastAnswerResult(null);
      setViewedReportSession(completed);
      setActiveTab('reports');
      toast.success('Project defense report generated');
      loadWorkspaceData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to generate defense report');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteSession = async (id) => {
    try {
      await projectDefenseAPI.deleteSession(id);
      if (activeSession?._id === id) setActiveSession(null);
      if (viewedReportSession?._id === id) setViewedReportSession(null);
      toast.success('Session removed');
      loadWorkspaceData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete session');
    }
  };

  if (loading && !activeSession && sessions.length === 0) {
    return <LoadingSpinner size="lg" text="Loading Project Defense & Viva Simulator..." />;
  }

  const currentQuestion =
    activeSession && activeSession.status === 'IN_PROGRESS'
      ? activeSession.questions?.[activeSession.currentQuestionIndex || 0]
      : null;

  return (
    <div className="page-container space-y-6 pb-12">
      <PageHeader
        title="Project Defense & Viva Simulator"
        subtitle="Defend your architecture, implementation choices, and personal engineering contributions with evidence-based AI questioning."
        breadcrumbs={[{ label: 'Practice & Interviews' }, { label: 'Project Defense' }]}
      />

      {/* Non-Ownership & Access Honesty Banner */}
      <div className="erp-card p-3.5 bg-[var(--surface-subtle)] border border-[var(--border-color)] flex items-start gap-2.5 text-xs text-[var(--text-secondary)]">
        <ShieldCheck className="w-4 h-4 text-[var(--accent-primary)] mt-0.5 shrink-0" />
        <p className="leading-relaxed">
          <strong className="text-[var(--text-primary)]">Assessment Integrity Policy:</strong> Public GitHub links inspect metadata &amp; README documentation when accessible. Private or unreachable repositories are never fabricated as inspected, and providing a repository URL never asserts authorship or code originality.
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabList>
          <TabTrigger value="setup">
            <Code2 className="w-4 h-4" />
            <span>Configure Project Defense</span>
          </TabTrigger>
          <TabTrigger value="viva">
            <Play className="w-4 h-4" />
            <span>Viva Simulator {activeSession ? '(Active)' : ''}</span>
          </TabTrigger>
          <TabTrigger value="reports">
            <BookOpen className="w-4 h-4" />
            <span>Defense Sessions &amp; Reports ({sessions.length})</span>
          </TabTrigger>
        </TabList>

        {/* ── TAB 1: SETUP & PROJECT INPUTS ── */}
        <TabContent value="setup">
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <Card>
                <CardHeader>
                  <CardTitle>Submit Project Details for Defense</CardTitle>
                  <CardDescription>
                    Provide accurate architectural context, technology stack, and your personal engineering role.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleStartDefense} className="space-y-4">
                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">
                          Project Title <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={form.projectTitle}
                          onChange={(e) => setForm((p) => ({ ...p, projectTitle: e.target.value }))}
                          placeholder="e.g., Distributed Telemetry Pipeline"
                          className="input-field"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">
                          Question Count
                        </label>
                        <select
                          value={form.questionCount}
                          onChange={(e) => setForm((p) => ({ ...p, questionCount: Number(e.target.value) }))}
                          className="input-field"
                        >
                          <option value={6}>6 Questions (Focused Viva)</option>
                          <option value={8}>8 Questions (Standard Viva)</option>
                          <option value={10}>10 Questions (Comprehensive)</option>
                          <option value={12}>12 Questions (Full 12-Area Audit)</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">
                        Technologies Used (comma-separated)
                      </label>
                      <input
                        type="text"
                        value={form.technologies}
                        onChange={(e) => setForm((p) => ({ ...p, technologies: e.target.value }))}
                        placeholder="e.g., React, Node.js, Express, MongoDB, Redis, JWT"
                        className="input-field"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">
                        Public GitHub Repository URL (Optional)
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="url"
                          value={form.githubUrl}
                          onChange={(e) => {
                            setForm((p) => ({ ...p, githubUrl: e.target.value }));
                            setRepoPreview(null);
                          }}
                          placeholder="https://github.com/username/repository"
                          className="input-field flex-1"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          onClick={handleInspectRepo}
                          loading={inspectingRepo}
                          icon={GitBranch}
                        >
                          Inspect Repo
                        </Button>
                      </div>

                      {repoPreview && (
                        <div className="mt-2 p-3 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] text-xs space-y-1.5">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {repoPreview.repoFullName || 'Repository Check'}
                            </span>
                            <Badge variant={REPO_STATUS_META[repoPreview.status]?.variant || 'neutral'}>
                              {REPO_STATUS_META[repoPreview.status]?.label || repoPreview.status}
                            </Badge>
                          </div>
                          {repoPreview.languages?.length > 0 && (
                            <p className="text-[var(--text-secondary)]">
                              Detected Languages: <span className="font-mono">{repoPreview.languages.join(', ')}</span>
                            </p>
                          )}
                          <p className="text-[var(--text-muted)]">{repoPreview.limitationNotice}</p>
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">
                        Project Description &amp; Purpose <span className="text-red-500">*</span>
                      </label>
                      <textarea
                        rows={3}
                        value={form.description}
                        onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                        placeholder="Describe what problem the project solves, core users, and major workflows..."
                        className="input-field resize-y"
                        required
                      />
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">
                          Your Personal Contribution
                        </label>
                        <textarea
                          rows={3}
                          value={form.personalContribution}
                          onChange={(e) => setForm((p) => ({ ...p, personalContribution: e.target.value }))}
                          placeholder="What specific modules, APIs, schemas, or UI flows did you personally own?"
                          className="input-field resize-y"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">
                          Major Implementation Details
                        </label>
                        <textarea
                          rows={3}
                          value={form.implementationDetails}
                          onChange={(e) => setForm((p) => ({ ...p, implementationDetails: e.target.value }))}
                          placeholder="Key database schemas, auth mechanisms, bottlenecks solved, testing or deployment setup..."
                          className="input-field resize-y"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">
                        Project Documentation / Notes (Optional)
                      </label>
                      <textarea
                        rows={3}
                        value={form.documentation}
                        onChange={(e) => setForm((p) => ({ ...p, documentation: e.target.value }))}
                        placeholder="Paste relevant architecture notes, README excerpts, or API contracts if repository is private..."
                        className="input-field resize-y"
                      />
                    </div>

                    <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs text-[var(--text-muted)]">
                        Covers architecture, stack choices, DB, APIs, auth, security, testing &amp; challenges.
                      </span>
                      <Button type="submit" loading={submitting} icon={Play}>
                        Start Project Defense Viva
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            </div>

            {/* Right Sidebar: Import from Profile / Resume */}
            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Import Saved Project</CardTitle>
                  <CardDescription>
                    Pre-fill from your Profile or latest Resume without re-typing.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {importableProjects.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">
                      No projects found in your Profile or Resume yet. Enter details manually in the form.
                    </p>
                  ) : (
                    importableProjects.map((proj, idx) => (
                      <div
                        key={proj.sourceProjectRef || idx}
                        className="p-3 rounded-md border border-[var(--border-color)] bg-[var(--surface-subtle)] space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-semibold text-[var(--text-primary)]">
                            {proj.projectTitle}
                          </span>
                          <Badge variant="neutral">{proj.source}</Badge>
                        </div>
                        {proj.technologies?.length > 0 && (
                          <p className="text-[11px] text-[var(--text-muted)] font-mono truncate">
                            {proj.technologies.slice(0, 5).join(', ')}
                          </p>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          className="w-full mt-1"
                          onClick={() => handleImportProject(proj)}
                          icon={FileCode2}
                        >
                          Use This Project
                        </Button>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </TabContent>

        {/* ── TAB 2: ACTIVE VIVA SIMULATOR ── */}
        <TabContent value="viva">
          {!activeSession ? (
            <Card>
              <CardContent className="py-10 text-center space-y-3">
                <Code2 className="w-9 h-9 text-[var(--text-muted)] mx-auto" />
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  No Active Viva Session Selected
                </h3>
                <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
                  Start a new defense from Configure Project Defense, or resume an in-progress session from your Defense Sessions history.
                </p>
                <Button variant="primary" size="sm" onClick={() => setActiveTab('setup')}>
                  Configure a Project Defense
                </Button>
              </CardContent>
            </Card>
          ) : (
            <div className="max-w-4xl mx-auto space-y-5">
              {/* Session Header */}
              <Card>
                <CardContent className="py-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-base font-semibold text-[var(--text-primary)]">
                        {activeSession.projectTitle}
                      </h3>
                      <Badge variant="primary">
                        {activeSession.responses?.length || 0} / {activeSession.totalQuestions} Answered
                      </Badge>
                    </div>
                    {activeSession.repoInspection?.limitationNotice && (
                      <p className="text-[11px] text-[var(--text-muted)] mt-1">
                        Repo Check ({activeSession.repoInspection.status}): {activeSession.repoInspection.limitationNotice}
                      </p>
                    )}
                  </div>
                  {(activeSession.responses?.length || 0) > 0 && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleCompleteSession(activeSession)}
                      loading={submitting}
                      icon={CheckCircle2}
                    >
                      Finish &amp; Generate Report
                    </Button>
                  )}
                </CardContent>
              </Card>

              {/* Post-Answer Evaluation & Follow-up View */}
              {lastAnswerResult ? (
                <div className="space-y-4">
                  <Card>
                    <CardContent className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border-color)]">
                        <div>
                          <span className="text-xs uppercase font-semibold text-[var(--text-muted)] block">
                            Defense Answer Score
                          </span>
                          <span className={`text-3xl font-bold ${getScoreColor(lastAnswerResult.evaluation?.score)}`}>
                            {lastAnswerResult.evaluation?.score ?? 0} / 10
                          </span>
                        </div>
                        {lastAnswerResult.isFollowUpGenerated && (
                          <Badge variant="warning" dot>
                            Contextual Viva Follow-up Triggered
                          </Badge>
                        )}
                      </div>

                      <p className="text-sm text-[var(--text-primary)] leading-relaxed">
                        {lastAnswerResult.evaluation?.feedback}
                      </p>

                      {lastAnswerResult.evaluation?.transparentAssessment && (
                        <TransparentAssessmentCard assessment={lastAnswerResult.evaluation.transparentAssessment} />
                      )}

                      {lastAnswerResult.evaluation?.suggestedReferenceAnswer && (
                        <div className="p-3.5 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] text-xs space-y-1">
                          <span className="font-semibold uppercase tracking-wide text-[var(--text-muted)] block">
                            Benchmark Defense Expectation
                          </span>
                          <p className="text-[var(--text-secondary)] leading-relaxed">
                            {lastAnswerResult.evaluation.suggestedReferenceAnswer}
                          </p>
                        </div>
                      )}

                      <div className="flex justify-end gap-3 pt-2">
                        {!lastAnswerResult.isLastQuestion && lastAnswerResult.nextQuestion ? (
                          <Button onClick={handleNextDefenseQuestion} iconRight={ArrowRight}>
                            {lastAnswerResult.isFollowUpGenerated
                              ? 'Answer Contextual Follow-Up Question'
                              : 'Proceed to Next Defense Question'}
                          </Button>
                        ) : (
                          <Button onClick={() => handleCompleteSession(activeSession)} loading={submitting} icon={Sparkles}>
                            Generate 6-Part Defense Report
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                </div>
              ) : currentQuestion ? (
                /* Active Question Prompt */
                <Card>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="primary">
                          Question {currentQuestion.questionNumber} of {activeSession.totalQuestions}
                        </Badge>
                        <Badge variant="neutral">{currentQuestion.areaLabel || currentQuestion.area}</Badge>
                        {currentQuestion.isFollowUp && (
                          <Badge variant="warning">
                            Viva Follow-up (re: Q{currentQuestion.parentQuestionNumber})
                          </Badge>
                        )}
                      </div>
                      <span className="text-xs text-[var(--text-muted)] font-mono capitalize">
                        {currentQuestion.difficulty}
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {currentQuestion.isFollowUp && currentQuestion.followUpReason && (
                      <div className="p-3 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-900 dark:text-amber-200">
                        <strong>Examiner Focus:</strong> {currentQuestion.followUpReason}
                      </div>
                    )}

                    <p className="text-lg font-semibold text-[var(--text-primary)] leading-relaxed">
                      {currentQuestion.questionText}
                    </p>

                    <div>
                      <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5">
                        Your Project Defense Explanation
                      </label>
                      <textarea
                        rows={6}
                        value={answerText}
                        onChange={(e) => setAnswerText(e.target.value)}
                        placeholder="Explain your exact architecture, design decision, alternatives considered, implementation flow, or trade-offs..."
                        className="input-field resize-y"
                      />
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[var(--text-muted)]">
                        {answerText.trim().split(/\s+/).filter(Boolean).length} words
                      </span>
                      <Button onClick={handleSubmitDefenseAnswer} loading={submitting} icon={CheckCircle2}>
                        Submit Defense Answer
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <Card>
                  <CardContent className="py-8 text-center space-y-3">
                    <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                    <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                      All Defense Questions Answered
                    </h4>
                    <Button onClick={() => handleCompleteSession(activeSession)} loading={submitting}>
                      Generate Project Defense Report
                    </Button>
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </TabContent>

        {/* ── TAB 3: REPORTS & SESSION HISTORY ── */}
        <TabContent value="reports">
          <div className="grid lg:grid-cols-3 gap-6">
            {/* Session History List */}
            <div className="lg:col-span-1 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">Defense History</h3>
                <Button size="sm" variant="ghost" onClick={loadWorkspaceData} icon={RefreshCw}>
                  Refresh
                </Button>
              </div>
              {sessions.length === 0 ? (
                <Card>
                  <CardContent className="py-6 text-center text-xs text-[var(--text-muted)]">
                    No project defense sessions recorded yet.
                  </CardContent>
                </Card>
              ) : (
                sessions.map((s) => (
                  <Card
                    key={s._id}
                    className={`cursor-pointer transition-colors ${
                      viewedReportSession?._id === s._id ? 'border-[var(--accent-primary)]' : ''
                    }`}
                  >
                    <CardContent className="p-3.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {s.projectTitle}
                          </h4>
                          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                            {new Date(s.createdAt).toLocaleDateString()} · {s.totalQuestions} questions
                          </p>
                        </div>
                        <Badge variant={s.status === 'COMPLETED' ? 'success' : 'warning'}>
                          {s.status === 'COMPLETED' && s.report?.overallScore !== undefined
                            ? `${s.report.overallScore}/10`
                            : 'In Progress'}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2 pt-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1"
                          onClick={() => handleOpenSession(s._id)}
                          icon={Eye}
                        >
                          {s.status === 'COMPLETED' ? 'View Report' : 'Resume Viva'}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDeleteSession(s._id)}
                          icon={Trash2}
                          aria-label="Delete session"
                        />
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>

            {/* 6-Part Project Defense Report Detail */}
            <div className="lg:col-span-2">
              {!viewedReportSession || !viewedReportSession.report ? (
                <Card>
                  <CardContent className="py-12 text-center space-y-2">
                    <BookOpen className="w-8 h-8 text-[var(--text-muted)] mx-auto" />
                    <p className="text-xs text-[var(--text-muted)]">
                      Select a completed defense session from the list to inspect its 6-dimension Project Defense Report.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-5">
                  <Card>
                    <CardHeader>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <CardTitle>{viewedReportSession.projectTitle} — Defense Report</CardTitle>
                          <CardDescription>
                            Technologies: {(viewedReportSession.technologies || []).join(', ') || 'Not listed'}
                          </CardDescription>
                        </div>
                        <div className="text-right">
                          <span className="text-[11px] uppercase font-semibold text-[var(--text-muted)] block">
                            Overall Defense Score
                          </span>
                          <span className={`text-2xl font-bold ${getScoreColor(viewedReportSession.report.overallScore)}`}>
                            {viewedReportSession.report.overallScore} / 10
                          </span>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-5">
                      {/* 5 Metric Bars + Areas Requiring Prep */}
                      <div className="grid sm:grid-cols-5 gap-3">
                        {[
                          { label: 'Technical Understanding', val: viewedReportSession.report.technicalUnderstanding },
                          { label: 'Architecture Understanding', val: viewedReportSession.report.architectureUnderstanding },
                          { label: 'Implementation Knowledge', val: viewedReportSession.report.implementationKnowledge },
                          { label: 'Problem Solving', val: viewedReportSession.report.problemSolving },
                          { label: 'Communication', val: viewedReportSession.report.communication },
                        ].map((m) => (
                          <div
                            key={m.label}
                            className="p-3 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] text-center"
                          >
                            <p className="text-[11px] font-medium text-[var(--text-muted)] leading-tight mb-1">
                              {m.label}
                            </p>
                            <p className={`text-lg font-bold ${getScoreColor(m.val)}`}>{m.val}/10</p>
                          </div>
                        ))}
                      </div>

                      <div className="p-4 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] text-xs space-y-1">
                        <span className="font-semibold uppercase text-[var(--text-muted)] block">
                          Executive Assessment Summary
                        </span>
                        <p className="text-sm text-[var(--text-primary)] leading-relaxed">
                          {viewedReportSession.report.overallFeedback}
                        </p>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-4 text-xs">
                        <div className="p-4 rounded-md bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/60 space-y-2">
                          <span className="font-semibold text-emerald-700 dark:text-emerald-400 uppercase block">
                            Verified Defense Strengths
                          </span>
                          <ul className="list-disc list-inside space-y-1 text-[var(--text-primary)]">
                            {(viewedReportSession.report.strengths || []).map((st, idx) => (
                              <li key={idx}>{st}</li>
                            ))}
                          </ul>
                        </div>
                        <div className="p-4 rounded-md bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 space-y-2">
                          <span className="font-semibold text-amber-700 dark:text-amber-400 uppercase block">
                            Areas Requiring Further Preparation
                          </span>
                          <ul className="list-disc list-inside space-y-1 text-[var(--text-primary)]">
                            {(viewedReportSession.report.areasRequiringPreparation || []).map((area, idx) => (
                              <li key={idx}>{area}</li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      {/* Honesty & Non-Ownership Notices */}
                      <div className="p-3 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] text-[11px] text-[var(--text-muted)] space-y-1">
                        <div className="flex items-center gap-1.5 font-semibold text-[var(--text-secondary)]">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                          <span>Repository &amp; Authorship Scope Notice</span>
                        </div>
                        {viewedReportSession.repoInspection?.limitationNotice && (
                          <p>{viewedReportSession.repoInspection.limitationNotice}</p>
                        )}
                        <p>{viewedReportSession.report.authorshipDisclaimer}</p>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Question-by-Question Audit */}
                  <div className="space-y-3">
                    <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                      Viva Question-by-Question Breakdown ({viewedReportSession.responses?.length || 0})
                    </h4>
                    {(viewedReportSession.responses || []).map((resp) => (
                      <Card key={resp.questionId || resp.questionNumber}>
                        <CardContent className="space-y-3 text-xs">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2">
                              <Badge variant="neutral">Q{resp.questionNumber}</Badge>
                              <Badge variant="primary">{resp.areaLabel || resp.area}</Badge>
                              {resp.isFollowUp && <Badge variant="warning">Viva Follow-up</Badge>}
                            </div>
                            <span className={`font-bold text-sm ${getScoreColor(resp.score)}`}>
                              {resp.score} / 10
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-[var(--text-primary)]">{resp.questionText}</p>
                          <p className="text-[var(--text-secondary)] bg-[var(--surface-subtle)] p-2.5 rounded border border-[var(--border-color)]">
                            <strong>Your Answer:</strong> {resp.answerText}
                          </p>
                          {resp.evaluation?.transparentAssessment && (
                            <TransparentAssessmentCard assessment={resp.evaluation.transparentAssessment} compact />
                          )}
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </TabContent>
      </Tabs>
    </div>
  );
}
