import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { applicationsAPI, settingsAPI } from '../api';
import PageHeader from '../components/layout/PageHeader';
import Card, { CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import { APPLICATION_STATUS_META, APPLICATION_STATUS_MAP } from '../utils/careerStatuses';
import { formatInUserTimezone } from '../utils/timezone';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Sparkles,
  Calendar,
  CheckCircle2,
  Plus,
  Trash2,
  FileText,
  ExternalLink,
  MessageSquare,
  BookOpen,
  Clock,
  Play,
} from 'lucide-react';

export default function ApplicationDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  const [detail, setDetail] = useState(null);
  const [timezone, setTimezone] = useState('UTC');

  // Status update note
  const [selectedStatus, setSelectedStatus] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Schedule form
  const [schTitle, setSchTitle] = useState('');
  const [schType, setSchType] = useState('interview');
  const [schAt, setSchAt] = useState('');
  const [addingSchedule, setAddingSchedule] = useState(false);

  // Checklist form
  const [checkLabel, setCheckLabel] = useState('');
  const [addingCheck, setAddingCheck] = useState(false);

  // Personal notes save
  const [notesDraft, setNotesDraft] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  // Prepare for This Opportunity Modal (JD confirmation -> Blueprint)
  const [prepOpen, setPrepOpen] = useState(false);
  const [prepJdText, setPrepJdText] = useState('');
  const [prepConfirmed, setPrepConfirmed] = useState(false);
  const [generatingBlueprint, setGeneratingBlueprint] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.allSettled([applicationsAPI.getById(id), settingsAPI.getSettings()])
      .then(([detRes, setRes]) => {
        if (!active) return;
        if (detRes.status === 'fulfilled' && detRes.value?.data?.data) {
          const d = detRes.value.data.data;
          setDetail(d);
          setSelectedStatus(d.application?.status || 'saved');
          setNotesDraft(d.application?.personalNotes || '');
          setPrepJdText(d.application?.jobDescription || '');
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
  }, [id, refreshTick]);

  const reloadDetail = () => setRefreshTick((t) => t + 1);

  const handleStatusUpdate = async (e) => {
    e.preventDefault();
    if (!selectedStatus) return;
    setUpdatingStatus(true);
    try {
      await applicationsAPI.updateStatus(id, { status: selectedStatus, note: statusNote.trim() });
      toast.success('Application status updated');
      setStatusNote('');
      reloadDetail();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update status');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleAddSchedule = async (e) => {
    e.preventDefault();
    if (!schTitle.trim() || !schAt) return;
    setAddingSchedule(true);
    try {
      await applicationsAPI.addSchedule(id, {
        title: schTitle.trim(),
        scheduleType: schType,
        scheduledAt: new Date(schAt).toISOString(),
        reminderEnabled: true,
      });
      toast.success('Schedule & reminder added');
      setSchTitle('');
      setSchAt('');
      reloadDetail();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add schedule');
    } finally {
      setAddingSchedule(false);
    }
  };

  const handleAddChecklist = async (e) => {
    e.preventDefault();
    if (checkLabel.trim().length < 2) return;
    setAddingCheck(true);
    try {
      await applicationsAPI.addChecklist(id, checkLabel.trim());
      setCheckLabel('');
      reloadDetail();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add checklist item');
    } finally {
      setAddingCheck(false);
    }
  };

  const handleSaveNotes = async () => {
    setSavingNotes(true);
    try {
      await applicationsAPI.update(id, { personalNotes: notesDraft });
      toast.success('Notes saved');
      reloadDetail();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save notes');
    } finally {
      setSavingNotes(false);
    }
  };

  const handlePrepareBlueprint = async (e) => {
    e.preventDefault();
    if (!prepConfirmed) {
      toast.error('Please review and confirm the job description before generating.');
      return;
    }
    if (prepJdText.trim().length < 30) {
      toast.error('Please provide at least 30 characters of job description context.');
      return;
    }
    setGeneratingBlueprint(true);
    try {
      await applicationsAPI.prepareBlueprint(id, {
        jobDescriptionText: prepJdText.trim(),
        targetRole: detail?.application?.jobTitle,
        companyName: detail?.application?.companyName,
        confirmDescription: true,
      });
      toast.success('Preparation blueprint generated and linked to this application!');
      setPrepOpen(false);
      setPrepConfirmed(false);
      reloadDetail();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Blueprint generation failed');
    } finally {
      setGeneratingBlueprint(false);
    }
  };

  if (loading) {
    return (
      <div className="page-container">
        <div className="max-w-6xl mx-auto p-10 text-center text-xs text-[var(--text-secondary)]">
          Loading application details...
        </div>
      </div>
    );
  }

  const app = detail?.application;
  if (!app) {
    return (
      <div className="page-container">
        <div className="max-w-3xl mx-auto p-8 text-center space-y-3">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">Application Not Found</h2>
          <Button variant="secondary" icon={ArrowLeft} onClick={() => navigate('/applications')}>
            Back to Applications
          </Button>
        </div>
      </div>
    );
  }

  const { linkedBlueprint, linkedInterviews = [], linkedDebriefs = [], linkedLearningPlans = [], timeline = [] } = detail;
  const statusMeta = APPLICATION_STATUS_MAP[app.status] || { label: app.status, variant: 'neutral' };

  return (
    <div className="page-container">
      <div className="max-w-7xl mx-auto space-y-6">
        <PageHeader
          title={`${app.companyName} — ${app.jobTitle}`}
          subtitle={`Location: ${app.jobLocation || 'Not specified'} · Resume: ${app.resumeLabel || 'Not linked'} · Display Timezone: ${timezone}`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" icon={ArrowLeft} onClick={() => navigate('/applications')}>
                All Applications
              </Button>
              <Button
                variant="primary"
                size="sm"
                icon={Sparkles}
                onClick={() => {
                  setPrepJdText(app.jobDescription || '');
                  setPrepConfirmed(false);
                  setPrepOpen(true);
                }}
              >
                Prepare for This Opportunity
              </Button>
            </div>
          }
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Core Info, JD, Linked Blueprint, Debriefs & Timeline */}
          <div className="lg:col-span-8 space-y-6">
            {/* Overview & Manual Status Update */}
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>Application Details &amp; Status</CardTitle>
                    <CardDescription>
                      Applied {app.applicationDate ? formatInUserTimezone(app.applicationDate, timezone) : 'Pending submission'} · Deadline:{' '}
                      {app.applicationDeadline ? formatInUserTimezone(app.applicationDeadline, timezone) : 'None set'}
                    </CardDescription>
                  </div>
                  <Badge variant={statusMeta.variant} size="md">
                    {statusMeta.label}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="p-2.5 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)]">
                    <span className="text-[11px] text-[var(--text-muted)] block">Expected Salary</span>
                    <span className="font-medium text-[var(--text-primary)]">{app.expectedSalary || '—'}</span>
                  </div>
                  <div className="p-2.5 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)]">
                    <span className="text-[11px] text-[var(--text-muted)] block">Recruiter Contact</span>
                    <span className="font-medium text-[var(--text-primary)]">
                      {app.recruiterContact?.name || app.recruiterContact?.email || '—'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)]">
                    <span className="text-[11px] text-[var(--text-muted)] block">Source Link</span>
                    {app.jobSourceUrl ? (
                      <a
                        href={app.jobSourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[var(--accent-primary)] hover:underline"
                      >
                        Open Posting <ExternalLink className="w-3 h-3" />
                      </a>
                    ) : (
                      <span className="text-[var(--text-primary)]">—</span>
                    )}
                  </div>
                </div>

                <form onSubmit={handleStatusUpdate} className="grid sm:grid-cols-12 gap-2.5 pt-2 border-t border-[var(--border-color)] items-end">
                  <div className="sm:col-span-4">
                    <label className="block font-semibold text-[var(--text-primary)] mb-1">Update Status</label>
                    <select
                      className="input-field"
                      value={selectedStatus}
                      onChange={(e) => setSelectedStatus(e.target.value)}
                    >
                      {APPLICATION_STATUS_META.map((st) => (
                        <option key={st.value} value={st.value}>
                          {st.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-5">
                    <label className="block font-semibold text-[var(--text-primary)] mb-1">Status Change Note</label>
                    <input
                      type="text"
                      className="input-field"
                      placeholder="Optional context note..."
                      value={statusNote}
                      onChange={(e) => setStatusNote(e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <Button type="submit" variant="secondary" className="w-full" loading={updatingStatus}>
                      Save Status
                    </Button>
                  </div>
                </form>

                {app.jobDescription && (
                  <div className="pt-3 border-t border-[var(--border-color)]">
                    <span className="font-semibold text-[var(--text-primary)] block mb-1.5">Saved Job Description</span>
                    <div className="p-3 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] text-[var(--text-secondary)] whitespace-pre-wrap max-h-48 overflow-y-auto leading-relaxed">
                      {app.jobDescription}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Linked Interview Blueprint & Assessment Sessions */}
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[var(--accent-primary)]" />
                      Preparation Blueprint &amp; Mock Assessments
                    </CardTitle>
                    <CardDescription>
                      Connects confirmed job requirements with personalized AI interview practice.
                    </CardDescription>
                  </div>
                  {linkedBlueprint && (
                    <Button
                      variant="primary"
                      size="sm"
                      icon={Play}
                      onClick={() => navigate(`/interview?blueprintId=${linkedBlueprint._id}`)}
                    >
                      Practice Interview with Blueprint
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                {!linkedBlueprint ? (
                  <div className="p-5 rounded-md border border-dashed border-[var(--border-color)] text-center space-y-2">
                    <p className="text-[var(--text-secondary)]">
                      No job-specific blueprint linked yet. Confirm the job description to extract skills and practice questions.
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      icon={Sparkles}
                      onClick={() => {
                        setPrepJdText(app.jobDescription || '');
                        setPrepOpen(true);
                      }}
                    >
                      Prepare for This Opportunity
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[var(--text-primary)]">{linkedBlueprint.title}</p>
                        {linkedBlueprint.resumeAlignmentSnapshot?.summary && (
                          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                            {linkedBlueprint.resumeAlignmentSnapshot.summary}
                          </p>
                        )}
                      </div>
                      <Link to="/blueprints" className="text-xs font-medium text-[var(--accent-primary)] hover:underline">
                        Open Blueprint Workspace →
                      </Link>
                    </div>
                    {linkedBlueprint.requiredTechnicalSkills?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {linkedBlueprint.requiredTechnicalSkills.slice(0, 12).map((sk) => (
                          <Badge key={sk} variant="primary">
                            {sk}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {linkedInterviews.length > 0 && (
                  <div className="pt-3 border-t border-[var(--border-color)] space-y-2">
                    <span className="font-semibold text-[var(--text-primary)] block">Linked MaVi Assessment Attempts</span>
                    {linkedInterviews.map((iv) => (
                      <div
                        key={iv._id}
                        className="flex items-center justify-between p-2.5 rounded-md border border-[var(--border-color)] bg-[var(--surface-subtle)]"
                      >
                        <div>
                          <span className="font-medium text-[var(--text-primary)]">{iv.role}</span>{' '}
                          <span className="text-[var(--text-muted)] capitalize">({iv.difficulty} · {iv.assessmentMode || 'practice'})</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {iv.overallScore !== null && iv.overallScore !== undefined && (
                            <Badge variant="info">{Number(iv.overallScore).toFixed(1)}/10</Badge>
                          )}
                          {iv.status === 'completed' && (
                            <Link to={`/reports?type=ai&id=${iv._id}`} className="text-[var(--accent-primary)] hover:underline">
                              View Report
                            </Link>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Real Interview Debrief Rounds for This Application */}
            <Card>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      <MessageSquare className="w-4 h-4 text-[var(--accent-primary)]" />
                      Real Interview Debriefs ({linkedDebriefs.length})
                    </CardTitle>
                    <CardDescription>
                      External interview rounds recorded against this company and role.
                    </CardDescription>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    icon={Plus}
                    onClick={() =>
                      navigate('/debriefs', {
                        state: {
                          prefillDebrief: {
                            applicationId: app._id,
                            companyName: app.companyName,
                            jobRole: app.jobTitle,
                            roundNumber: (linkedDebriefs.length || 0) + 1,
                          },
                        },
                      })
                    }
                  >
                    Record Debrief Round
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="text-xs space-y-2">
                {linkedDebriefs.length === 0 ? (
                  <p className="text-[var(--text-muted)]">
                    No external interview rounds recorded yet for this application.
                  </p>
                ) : (
                  linkedDebriefs.map((db) => (
                    <Link
                      key={db._id}
                      to={`/debriefs?id=${db._id}`}
                      className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-md border border-[var(--border-color)] hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      <div>
                        <span className="font-semibold text-[var(--text-primary)]">
                          Round {db.roundNumber}: {db.roundName.replace(/_/g, ' ')}
                        </span>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {db.interviewDate ? formatInUserTimezone(db.interviewDate, timezone) : 'Date unset'} · {db.interviewType} ({db.interviewMode})
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={db.status === 'analyzed' ? 'success' : 'neutral'}>{db.status}</Badge>
                        {db.outcome && <Badge variant="info">{db.outcome.replace(/_/g, ' ')}</Badge>}
                      </div>
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Application Journey Timeline */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[var(--accent-primary)]" />
                  Application Journey Timeline
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                {timeline.map((ev, idx) => (
                  <div key={`${ev.type}-${idx}`} className="flex items-start justify-between gap-3 pb-3 border-b last:border-b-0 border-[var(--border-color)]">
                    <div>
                      <p className="font-semibold text-[var(--text-primary)] capitalize">{ev.title}</p>
                      <p className="text-[11px] text-[var(--text-muted)] mt-0.5">{ev.detail}</p>
                    </div>
                    <span className="text-[11px] font-mono text-[var(--text-muted)] shrink-0">
                      {formatInUserTimezone(ev.timestamp, timezone, true)}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          {/* Right Column: Schedules & Reminders, Checklist, Learning Plans & Notes */}
          <div className="lg:col-span-4 space-y-6">
            {/* Schedules & Reminders */}
            <Card>
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[var(--accent-primary)]" />
                  Schedules &amp; Reminders
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <form onSubmit={handleAddSchedule} className="space-y-2">
                  <input
                    type="text"
                    required
                    className="input-field"
                    placeholder="e.g. Technical Round 1 / Recruiter Follow-up"
                    value={schTitle}
                    onChange={(e) => setSchTitle(e.target.value)}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select className="input-field" value={schType} onChange={(e) => setSchType(e.target.value)}>
                      <option value="interview">Interview</option>
                      <option value="assessment">Assessment</option>
                      <option value="deadline">Deadline</option>
                      <option value="followup">Follow-up</option>
                      <option value="prep_task">Prep Task</option>
                    </select>
                    <input
                      type="datetime-local"
                      required
                      className="input-field"
                      value={schAt}
                      onChange={(e) => setSchAt(e.target.value)}
                    />
                  </div>
                  <Button type="submit" variant="secondary" size="sm" className="w-full" loading={addingSchedule}>
                    Add Reminder Schedule
                  </Button>
                </form>

                <div className="space-y-2 pt-2 border-t border-[var(--border-color)]">
                  {(app.schedules || []).length === 0 ? (
                    <p className="text-[var(--text-muted)]">No scheduled events added yet.</p>
                  ) : (
                    app.schedules.map((sch) => (
                      <div key={sch._id} className="flex items-start justify-between gap-2 p-2.5 rounded-md border border-[var(--border-color)] bg-[var(--surface-subtle)]">
                        <label className="flex items-start gap-2 cursor-pointer min-w-0">
                          <input
                            type="checkbox"
                            checked={Boolean(sch.completed)}
                            onChange={() => applicationsAPI.toggleSchedule(id, sch._id).then(reloadDetail)}
                            className="mt-0.5"
                          />
                          <div className="min-w-0">
                            <p className={`font-medium ${sch.completed ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'}`}>
                              {sch.title}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              {formatInUserTimezone(sch.scheduledAt, timezone, true)}
                            </p>
                          </div>
                        </label>
                        <button
                          type="button"
                          onClick={() => applicationsAPI.deleteSchedule(id, sch._id).then(reloadDetail)}
                          className="text-[var(--text-muted)] hover:text-rose-500"
                          aria-label="Remove schedule"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Preparation Checklist */}
            <Card>
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[var(--accent-primary)]" />
                  Preparation Checklist
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <form onSubmit={handleAddChecklist} className="flex gap-2">
                  <input
                    type="text"
                    className="input-field"
                    placeholder="Add prep task..."
                    value={checkLabel}
                    onChange={(e) => setCheckLabel(e.target.value)}
                  />
                  <Button type="submit" variant="secondary" size="sm" loading={addingCheck}>
                    Add
                  </Button>
                </form>

                <div className="space-y-1.5">
                  {(app.checklist || []).map((item) => (
                    <div key={item._id} className="flex items-center justify-between gap-2 p-2 rounded-md border border-[var(--border-color)]">
                      <label className="flex items-center gap-2 cursor-pointer min-w-0">
                        <input
                          type="checkbox"
                          checked={Boolean(item.completed)}
                          onChange={() => applicationsAPI.toggleChecklist(id, item._id).then(reloadDetail)}
                        />
                        <span className={item.completed ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'}>
                          {item.label}
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => applicationsAPI.deleteChecklist(id, item._id).then(reloadDetail)}
                        className="text-[var(--text-muted)] hover:text-rose-500"
                        aria-label="Delete checklist item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Linked Learning Plans */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[var(--accent-primary)]" />
                    Linked Learning Plans ({linkedLearningPlans.length})
                  </CardTitle>
                  <Link to={`/learning?applicationId=${app._id}`} className="text-xs text-[var(--accent-primary)] hover:underline">
                    Open Planner
                  </Link>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {linkedLearningPlans.length === 0 ? (
                  <p className="text-[var(--text-muted)]">No microlearning plans linked yet.</p>
                ) : (
                  linkedLearningPlans.map((lp) => (
                    <Link
                      key={lp._id}
                      to={`/learning?planId=${lp._id}`}
                      className="flex items-center justify-between p-2.5 rounded-md border border-[var(--border-color)] hover:bg-[var(--surface-hover)]"
                    >
                      <span className="font-medium text-[var(--text-primary)]">{lp.skillName}</span>
                      <Badge variant={lp.status === 'completed' ? 'success' : 'info'}>{lp.status}</Badge>
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Personal Notes */}
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Personal Notes</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                <textarea
                  className="input-field min-h-[100px]"
                  placeholder="Private reflections, referral details, compensation notes..."
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                />
                <Button variant="secondary" size="sm" loading={savingNotes} onClick={handleSaveNotes}>
                  Save Notes
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Confirm Job Description -> Prepare Blueprint Modal */}
        <Modal
          isOpen={prepOpen}
          onClose={() => !generatingBlueprint && setPrepOpen(false)}
          title="Prepare for This Opportunity"
          description="Review and confirm the job description below before generating a tailored interview blueprint."
          size="2xl"
        >
          <form onSubmit={handlePrepareBlueprint} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-[var(--text-primary)] mb-1">
                Confirmed Job Description for {app.companyName} — {app.jobTitle}
              </label>
              <textarea
                required
                minLength={30}
                className="input-field min-h-[180px]"
                placeholder="Paste or review the job description (minimum 30 characters)..."
                value={prepJdText}
                onChange={(e) => setPrepJdText(e.target.value)}
              />
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-md border border-[var(--border-color)] bg-[var(--surface-subtle)] cursor-pointer">
              <input
                type="checkbox"
                checked={prepConfirmed}
                onChange={(e) => setPrepConfirmed(e.target.checked)}
                className="mt-0.5"
              />
              <span className="text-[var(--text-primary)]">
                I have reviewed and confirmed this job description and consent to extracting a preparation blueprint using my authorized resume and skill-gap snapshots.
              </span>
            </label>

            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setPrepOpen(false)} disabled={generatingBlueprint}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" icon={Sparkles} loading={generatingBlueprint}>
                Generate Linked Blueprint
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </div>
  );
}
