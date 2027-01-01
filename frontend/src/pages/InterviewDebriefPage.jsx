import { useState, useEffect } from 'react';
import { useLocation, useNavigate, useSearchParams, Link } from 'react-router-dom';
import { debriefAPI, applicationsAPI, settingsAPI } from '../api';
import PageHeader from '../components/layout/PageHeader';
import Card, { CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import {
  DEBRIEF_ROUND_TYPES,
  DEBRIEF_INTERVIEW_TYPES,
  DEBRIEF_MODES,
  DEBRIEF_OUTCOMES,
} from '../utils/careerStatuses';
import { formatInUserTimezone, toDateInputValue } from '../utils/timezone';
import toast from 'react-hot-toast';
import {
  MessageSquare,
  Plus,
  Sparkles,
  Edit3,
  Trash2,
  Save,
  RefreshCw,
  BookOpen,
  AlertTriangle,
  CheckCircle2,
  History,
  Info,
  Search,
} from 'lucide-react';

const listToComma = (arr) => (Array.isArray(arr) ? arr.join(', ') : '');
const commaToList = (str) =>
  String(str || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

const EMPTY_DEBRIEF_FORM = {
  applicationId: '',
  companyName: '',
  jobRole: '',
  interviewDate: new Date().toISOString().slice(0, 10),
  roundNumber: 1,
  roundName: 'technical',
  interviewType: 'video',
  interviewMode: 'online',
  outcome: 'pending',
  difficultTopicsText: '',
  confidentAreasText: '',
  interviewerFeedbackReceived: '',
  personalReflections: '',
  questionsAsked: [
    { questionText: '', topicTag: '', confidenceLevel: 'medium', studentResponseSummary: '' },
  ],
};

export default function InterviewDebriefPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryId = searchParams.get('id');
  const prefill = location.state?.prefillDebrief || null;

  const [loading, setLoading] = useState(true);
  const [refreshTick, setRefreshTick] = useState(0);
  const [search, setSearch] = useState('');
  const [filterAppId, setFilterAppId] = useState('ALL');
  const [timezone, setTimezone] = useState('UTC');

  const [debriefs, setDebriefs] = useState([]);
  const [applications, setApplications] = useState([]);
  const [selectedId, setSelectedId] = useState(queryId || null);
  const [activeRecord, setActiveRecord] = useState(null);
  const [roundProgression, setRoundProgression] = useState([]);
  const [viewTab, setViewTab] = useState(prefill ? 'editor' : 'report'); // 'editor' | 'report'
  const [selectedVersionIdx, setSelectedVersionIdx] = useState('current');

  const [form, setForm] = useState(() =>
    prefill
      ? {
          ...EMPTY_DEBRIEF_FORM,
          applicationId: prefill.applicationId || '',
          companyName: prefill.companyName || '',
          jobRole: prefill.jobRole || '',
          roundNumber: prefill.roundNumber || 1,
        }
      : EMPTY_DEBRIEF_FORM
  );
  const [editingDebriefId, setEditingDebriefId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      debriefAPI.list({
        search,
        ...(filterAppId !== 'ALL' ? { applicationId: filterAppId } : {}),
        limit: 50,
      }),
      applicationsAPI.list({ limit: 100 }),
      settingsAPI.getSettings(),
    ])
      .then(([debRes, appRes, setRes]) => {
        if (!active) return;
        if (debRes.status === 'fulfilled' && debRes.value?.data?.data) {
          const list = debRes.value.data.data.debriefs || [];
          setDebriefs(list);
          if (!selectedId && !prefill && list.length > 0) {
            setSelectedId(list[0]._id);
          }
        }
        if (appRes.status === 'fulfilled' && appRes.value?.data?.data) {
          setApplications(appRes.value.data.data.applications || []);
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
  }, [search, filterAppId, refreshTick, selectedId, prefill]);

  useEffect(() => {
    if (!selectedId) return undefined;
    let active = true;
    debriefAPI
      .getById(selectedId)
      .then((res) => {
        if (!active || !res.data?.data?.debrief) return;
        const deb = res.data.data.debrief;
        setActiveRecord(deb);
        setRoundProgression(res.data.data.roundProgression || []);
        setSelectedVersionIdx('current');
        if (deb.currentAnalysis && !prefill) {
          setViewTab('report');
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [selectedId, refreshTick, prefill]);

  const reloadAll = () => setRefreshTick((t) => t + 1);

  const loadDebriefIntoEditor = (deb) => {
    setEditingDebriefId(deb._id);
    setForm({
      applicationId: deb.applicationId?._id || deb.applicationId || '',
      companyName: deb.companyName || '',
      jobRole: deb.jobRole || '',
      interviewDate: toDateInputValue(deb.interviewDate),
      roundNumber: deb.roundNumber || 1,
      roundName: deb.roundName || 'technical',
      interviewType: deb.interviewType || 'video',
      interviewMode: deb.interviewMode || 'online',
      outcome: deb.outcome || 'pending',
      difficultTopicsText: listToComma(deb.difficultTopics),
      confidentAreasText: listToComma(deb.confidentAreas),
      interviewerFeedbackReceived: deb.interviewerFeedbackReceived || '',
      personalReflections: deb.personalReflections || '',
      questionsAsked:
        deb.questionsAsked?.length > 0
          ? deb.questionsAsked.map((q) => ({
              questionText: q.questionText || '',
              topicTag: q.topicTag || '',
              confidenceLevel: q.confidenceLevel || 'medium',
              studentResponseSummary: q.studentResponseSummary || '',
            }))
          : [{ questionText: '', topicTag: '', confidenceLevel: 'medium', studentResponseSummary: '' }],
    });
    setViewTab('editor');
  };

  const startNewDebrief = () => {
    setEditingDebriefId(null);
    setSelectedId(null);
    setActiveRecord(null);
    setForm(EMPTY_DEBRIEF_FORM);
    setViewTab('editor');
  };

  const buildPayloadFromForm = () => ({
    applicationId: form.applicationId || null,
    companyName: form.companyName.trim(),
    jobRole: form.jobRole.trim(),
    interviewDate: form.interviewDate || null,
    roundNumber: Number(form.roundNumber || 1),
    roundName: form.roundName,
    interviewType: form.interviewType,
    interviewMode: form.interviewMode,
    outcome: form.outcome,
    difficultTopics: commaToList(form.difficultTopicsText),
    confidentAreas: commaToList(form.confidentAreasText),
    interviewerFeedbackReceived: form.interviewerFeedbackReceived,
    personalReflections: form.personalReflections,
    questionsAsked: (form.questionsAsked || []).filter((q) => q.questionText.trim()),
  });

  const handleSaveDraft = async (andAnalyze = false) => {
    if (!form.companyName.trim() || form.jobRole.trim().length < 2) {
      toast.error('Company name and job role (minimum 2 characters) are required.');
      return;
    }

    setSaving(true);
    try {
      const payload = buildPayloadFromForm();
      let savedDebrief = null;
      if (editingDebriefId) {
        const res = await debriefAPI.update(editingDebriefId, payload);
        savedDebrief = res.data?.data?.debrief;
        toast.success('Debrief draft updated');
      } else {
        const res = await debriefAPI.create(payload);
        savedDebrief = res.data?.data?.debrief;
        toast.success('Debrief saved cleanly');
      }

      if (savedDebrief?._id) {
        setEditingDebriefId(savedDebrief._id);
        setSelectedId(savedDebrief._id);
        setActiveRecord(savedDebrief);

        if (andAnalyze) {
          setAnalyzing(true);
          try {
            const anRes = await debriefAPI.analyze(savedDebrief._id);
            const analyzed = anRes.data?.data?.debrief;
            setActiveRecord(analyzed);
            setSelectedVersionIdx('current');
            setViewTab('report');
            toast.success('AI debrief analysis generated');
          } catch (anErr) {
            toast.error(anErr.response?.data?.message || 'Draft saved, but AI analysis failed');
          } finally {
            setAnalyzing(false);
          }
        }
      }
      reloadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save debrief');
    } finally {
      setSaving(false);
    }
  };

  const handleAnalyzeActive = async () => {
    if (!activeRecord?._id) return;
    setAnalyzing(true);
    try {
      const res = await debriefAPI.analyze(activeRecord._id);
      setActiveRecord(res.data?.data?.debrief);
      setSelectedVersionIdx('current');
      setViewTab('report');
      toast.success('Debrief analysis regenerated cleanly');
      reloadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Analysis failed');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleDeleteDebrief = async () => {
    if (!activeRecord?._id) return;
    setDeleting(true);
    try {
      await debriefAPI.delete(activeRecord._id);
      toast.success('Interview debrief deleted');
      setDeleteConfirmOpen(false);
      setSelectedId(null);
      setActiveRecord(null);
      setEditingDebriefId(null);
      setViewTab('editor');
      reloadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete debrief');
    } finally {
      setDeleting(false);
    }
  };

  const displayedAnalysis =
    selectedVersionIdx === 'current'
      ? activeRecord?.currentAnalysis
      : (activeRecord?.reportVersions || [])[Number(selectedVersionIdx)] || activeRecord?.currentAnalysis;

  return (
    <div className="page-container">
      <div className="max-w-7xl mx-auto space-y-6">
        <PageHeader
          title="Real Interview Debrief Assistant"
          subtitle="Record real external interviews, preserve round history per application, separate student-reported notes from AI observations, and convert gaps into targeted skill recovery plans."
          actions={
            <Button variant="primary" size="sm" icon={Plus} onClick={startNewDebrief}>
              New Interview Debrief
            </Button>
          }
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Panel: Debrief List & Filters */}
          <div className="lg:col-span-4 space-y-4">
            <Card>
              <CardContent className="p-3.5 space-y-2.5 text-xs">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    className="input-field pl-8"
                    placeholder="Search company or role..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <select
                  className="input-field"
                  aria-label="Filter by linked application"
                  value={filterAppId}
                  onChange={(e) => setFilterAppId(e.target.value)}
                >
                  <option value="ALL">All Applications &amp; Standalone</option>
                  {applications.map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.companyName} — {a.jobTitle}
                    </option>
                  ))}
                </select>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Recorded Debriefs ({debriefs.length})</CardTitle>
              </CardHeader>
              <CardContent className="p-2 space-y-1.5 max-h-[600px] overflow-y-auto text-xs">
                {loading ? (
                  <p className="p-4 text-center text-[var(--text-muted)]">Loading debriefs...</p>
                ) : debriefs.length === 0 ? (
                  <div className="p-5 text-center space-y-2">
                    <MessageSquare className="w-7 h-7 text-[var(--text-muted)] mx-auto" />
                    <p className="text-[var(--text-secondary)]">No external interview debriefs saved yet.</p>
                  </div>
                ) : (
                  debriefs.map((d) => {
                    const isActive = selectedId === d._id;
                    return (
                      <button
                        key={d._id}
                        type="button"
                        onClick={() => {
                          setSelectedId(d._id);
                          setEditingDebriefId(d._id);
                          setViewTab(d.currentAnalysis ? 'report' : 'editor');
                          if (!d.currentAnalysis) loadDebriefIntoEditor(d);
                        }}
                        className={`w-full text-left p-3 rounded-md border transition-colors ${
                          isActive
                            ? 'bg-[var(--accent-subtle)] border-[var(--accent-border)]'
                            : 'border-[var(--border-color)] hover:bg-[var(--surface-hover)]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-[var(--text-primary)]">{d.companyName}</span>
                          <Badge variant={d.status === 'analyzed' ? 'success' : 'neutral'}>{d.status}</Badge>
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                          {d.jobRole} · Round {d.roundNumber} ({d.roundName.replace(/_/g, ' ')})
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                          {formatInUserTimezone(d.interviewDate || d.updatedAt, timezone)}
                        </p>
                      </button>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right Panel: Debrief Editor OR Structured Report */}
          <div className="lg:col-span-8 space-y-5">
            {activeRecord && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-lg border border-[var(--border-color)] bg-[var(--surface-subtle)] p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewTab('report')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                      viewTab === 'report'
                        ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Debrief Report
                  </button>
                  <button
                    type="button"
                    onClick={() => loadDebriefIntoEditor(activeRecord)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                      viewTab === 'editor'
                        ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    Edit Notes
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={RefreshCw}
                    loading={analyzing}
                    onClick={handleAnalyzeActive}
                  >
                    {activeRecord.currentAnalysis ? 'Regenerate AI Analysis' : 'Generate AI Analysis'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={Trash2}
                    onClick={() => setDeleteConfirmOpen(true)}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            )}

            {/* Round Progression Strip for Linked Application */}
            {roundProgression.length > 1 && (
              <Card>
                <CardContent className="p-3.5 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--text-primary)]">
                      Interview Round Progression ({activeRecord?.companyName})
                    </span>
                    {activeRecord?.applicationId?._id && (
                      <Link
                        to={`/applications/${activeRecord.applicationId._id}`}
                        className="text-[var(--accent-primary)] hover:underline"
                      >
                        Open Application →
                      </Link>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {roundProgression.map((r) => (
                      <button
                        key={r._id}
                        type="button"
                        onClick={() => setSelectedId(r._id)}
                        className={`px-2.5 py-1.5 rounded-md border text-left ${
                          r._id === activeRecord?._id
                            ? 'bg-[var(--accent-subtle)] border-[var(--accent-border)] font-semibold text-[var(--accent-primary)]'
                            : 'border-[var(--border-color)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                        }`}
                      >
                        Round {r.roundNumber}: {r.roundName.replace(/_/g, ' ')} ({r.outcome || 'pending'})
                      </button>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {viewTab === 'editor' || !activeRecord ? (
              <Card>
                <CardHeader>
                  <CardTitle>{editingDebriefId ? 'Edit Interview Debrief Draft' : 'Record New Real Interview Debrief'}</CardTitle>
                  <CardDescription>
                    Enter whatever you remember cleanly; optional fields stay blank without blocking your draft.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 text-xs">
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-[var(--text-primary)] mb-1">
                        Company Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        className="input-field"
                        placeholder="e.g. ABC Technologies"
                        value={form.companyName}
                        onChange={(e) => setForm((p) => ({ ...p, companyName: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[var(--text-primary)] mb-1">
                        Job Role <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        className="input-field"
                        placeholder="e.g. Backend Engineer"
                        value={form.jobRole}
                        onChange={(e) => setForm((p) => ({ ...p, jobRole: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-semibold text-[var(--text-primary)] mb-1">Link to Application (Optional)</label>
                      <select
                        className="input-field"
                        value={form.applicationId}
                        onChange={(e) => {
                          const appId = e.target.value;
                          const matched = applications.find((a) => a._id === appId);
                          setForm((p) => ({
                            ...p,
                            applicationId: appId,
                            companyName: p.companyName || matched?.companyName || '',
                            jobRole: p.jobRole || matched?.jobTitle || '',
                          }));
                        }}
                      >
                        <option value="">-- Standalone Debrief --</option>
                        {applications.map((a) => (
                          <option key={a._id} value={a._id}>
                            {a.companyName} — {a.jobTitle}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-[var(--text-primary)] mb-1">Interview Date</label>
                      <input
                        type="date"
                        className="input-field"
                        value={form.interviewDate}
                        onChange={(e) => setForm((p) => ({ ...p, interviewDate: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[var(--text-primary)] mb-1">Round Number</label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        className="input-field"
                        value={form.roundNumber}
                        onChange={(e) => setForm((p) => ({ ...p, roundNumber: Number(e.target.value || 1) }))}
                      />
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block font-semibold text-[var(--text-primary)] mb-1">Interview Round</label>
                      <select
                        className="input-field"
                        value={form.roundName}
                        onChange={(e) => setForm((p) => ({ ...p, roundName: e.target.value }))}
                      >
                        {DEBRIEF_ROUND_TYPES.map((r) => (
                          <option key={r.value} value={r.value}>{r.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-[var(--text-primary)] mb-1">Format / Type</label>
                      <select
                        className="input-field"
                        value={form.interviewType}
                        onChange={(e) => setForm((p) => ({ ...p, interviewType: e.target.value }))}
                      >
                        {DEBRIEF_INTERVIEW_TYPES.map((t) => (
                          <option key={t.value} value={t.value}>{t.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-[var(--text-primary)] mb-1">Mode</label>
                      <select
                        className="input-field"
                        value={form.interviewMode}
                        onChange={(e) => setForm((p) => ({ ...p, interviewMode: e.target.value }))}
                      >
                        {DEBRIEF_MODES.map((m) => (
                          <option key={m.value} value={m.value}>{m.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-[var(--text-primary)] mb-1">Outcome (Optional)</label>
                      <select
                        className="input-field"
                        value={form.outcome}
                        onChange={(e) => setForm((p) => ({ ...p, outcome: e.target.value }))}
                      >
                        {DEBRIEF_OUTCOMES.map((o) => (
                          <option key={o.value} value={o.value}>{o.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Questions Asked List */}
                  <div className="space-y-2.5 pt-2 border-t border-[var(--border-color)]">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[var(--text-primary)]">Questions Asked &amp; Your Response Notes (Optional)</span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        icon={Plus}
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            questionsAsked: [
                              ...p.questionsAsked,
                              { questionText: '', topicTag: '', confidenceLevel: 'medium', studentResponseSummary: '' },
                            ],
                          }))
                        }
                      >
                        Add Question
                      </Button>
                    </div>
                    {form.questionsAsked.map((q, idx) => (
                      <div key={idx} className="p-3 rounded-md border border-[var(--border-color)] bg-[var(--surface-subtle)] space-y-2">
                        <div className="grid sm:grid-cols-12 gap-2">
                          <input
                            type="text"
                            className="input-field sm:col-span-6"
                            placeholder={`Question #${idx + 1} asked in the interview...`}
                            value={q.questionText}
                            onChange={(e) => {
                              const next = [...form.questionsAsked];
                              next[idx] = { ...next[idx], questionText: e.target.value };
                              setForm((p) => ({ ...p, questionsAsked: next }));
                            }}
                          />
                          <input
                            type="text"
                            className="input-field sm:col-span-3"
                            placeholder="Topic (e.g. SQL Joins)"
                            value={q.topicTag}
                            onChange={(e) => {
                              const next = [...form.questionsAsked];
                              next[idx] = { ...next[idx], topicTag: e.target.value };
                              setForm((p) => ({ ...p, questionsAsked: next }));
                            }}
                          />
                          <select
                            className="input-field sm:col-span-3"
                            value={q.confidenceLevel}
                            onChange={(e) => {
                              const next = [...form.questionsAsked];
                              next[idx] = { ...next[idx], confidenceLevel: e.target.value };
                              setForm((p) => ({ ...p, questionsAsked: next }));
                            }}
                          >
                            <option value="low">Struggled / Low Confidence</option>
                            <option value="medium">Moderate Confidence</option>
                            <option value="high">Answered Confidently</option>
                          </select>
                        </div>
                        <textarea
                          className="input-field min-h-[54px]"
                          placeholder="Optional: How did you answer, or what felt missing?"
                          value={q.studentResponseSummary}
                          onChange={(e) => {
                            const next = [...form.questionsAsked];
                            next[idx] = { ...next[idx], studentResponseSummary: e.target.value };
                            setForm((p) => ({ ...p, questionsAsked: next }));
                          }}
                        />
                      </div>
                    ))}
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-[var(--text-primary)] mb-1">
                        Topics You Found Difficult (Comma-separated)
                      </label>
                      <input
                        type="text"
                        className="input-field"
                        placeholder="e.g. SQL JOIN operations, Redis eviction policies"
                        value={form.difficultTopicsText}
                        onChange={(e) => setForm((p) => ({ ...p, difficultTopicsText: e.target.value }))}
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-[var(--text-primary)] mb-1">
                        Questions / Areas Answered Confidently (Comma-separated)
                      </label>
                      <input
                        type="text"
                        className="input-field"
                        placeholder="e.g. REST API design, Project architecture"
                        value={form.confidentAreasText}
                        onChange={(e) => setForm((p) => ({ ...p, confidentAreasText: e.target.value }))}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-[var(--text-primary)] mb-1">
                      Feedback Received from Interviewer (Optional — Student-Reported)
                    </label>
                    <textarea
                      className="input-field min-h-[65px]"
                      placeholder="Only enter feedback actually communicated by the interviewer or recruiter..."
                      value={form.interviewerFeedbackReceived}
                      onChange={(e) => setForm((p) => ({ ...p, interviewerFeedbackReceived: e.target.value }))}
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-[var(--text-primary)] mb-1">Personal Reflections</label>
                    <textarea
                      className="input-field min-h-[75px]"
                      placeholder="What went well, where pacing slipped, and what to refine before next round..."
                      value={form.personalReflections}
                      onChange={(e) => setForm((p) => ({ ...p, personalReflections: e.target.value }))}
                    />
                  </div>

                  <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[var(--border-color)]">
                    <Button variant="secondary" icon={Save} loading={saving && !analyzing} onClick={() => handleSaveDraft(false)}>
                      Save Draft
                    </Button>
                    <Button variant="primary" icon={Sparkles} loading={saving || analyzing} onClick={() => handleSaveDraft(true)}>
                      Save &amp; Generate AI Debrief Report
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ) : (
              /* Structured Debrief Report View */
              <div className="space-y-5">
                <Card>
                  <CardHeader>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <CardTitle>
                          {activeRecord.companyName} — {activeRecord.jobRole} (Round {activeRecord.roundNumber}:{' '}
                          {activeRecord.roundName.replace(/_/g, ' ')})
                        </CardTitle>
                        <CardDescription>
                          {formatInUserTimezone(activeRecord.interviewDate, timezone)} · {activeRecord.interviewType} · Outcome:{' '}
                          {activeRecord.outcome?.replace(/_/g, ' ')}
                        </CardDescription>
                      </div>
                      <div className="flex items-center gap-2">
                        {activeRecord.reportVersions?.length > 0 && (
                          <select
                            className="input-field py-1 px-2 text-xs w-auto"
                            aria-label="Select debrief report version"
                            value={selectedVersionIdx}
                            onChange={(e) => setSelectedVersionIdx(e.target.value)}
                          >
                            <option value="current">
                              Current Report (v{activeRecord.currentAnalysis?.versionNumber || 1})
                            </option>
                            {activeRecord.reportVersions.map((rv, idx) => (
                              <option key={rv.versionNumber} value={idx}>
                                Archived v{rv.versionNumber}
                              </option>
                            ))}
                          </select>
                        )}
                        <Button variant="outline" size="sm" icon={Edit3} onClick={() => loadDebriefIntoEditor(activeRecord)}>
                          Edit Record
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4 text-xs">
                    {/* Provenance Separation Banner */}
                    <div className="p-3 rounded-md border border-sky-200 dark:border-sky-800/60 bg-sky-50/70 dark:bg-sky-950/25 flex items-start gap-2.5">
                      <Info className="w-4 h-4 text-sky-600 dark:text-sky-400 mt-0.5 shrink-0" />
                      <div>
                        <p className="font-semibold text-[var(--text-primary)]">Source Provenance Notice</p>
                        <p className="text-[var(--text-secondary)]">
                          {displayedAnalysis?.aiObservationDisclaimer ||
                            'Information reported by you (questions, reflections, external feedback) is strictly separated from AI coaching observations and suggested activities.'}
                        </p>
                      </div>
                    </div>

                    {/* Student-Reported Summary & Reflections */}
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div className="p-3 rounded-md border border-[var(--border-color)] bg-[var(--surface-subtle)] space-y-1">
                        <span className="font-semibold text-[var(--text-primary)] block">Reported Strengths &amp; Confident Areas</span>
                        <p className="text-[var(--text-secondary)]">
                          {activeRecord.confidentAreas?.length > 0 ? activeRecord.confidentAreas.join(', ') : 'None listed'}
                        </p>
                      </div>
                      <div className="p-3 rounded-md border border-[var(--border-color)] bg-[var(--surface-subtle)] space-y-1">
                        <span className="font-semibold text-[var(--text-primary)] block">Student-Reported Interviewer Feedback</span>
                        <p className="text-[var(--text-secondary)]">
                          {activeRecord.interviewerFeedbackReceived || 'No external interviewer feedback reported'}
                        </p>
                      </div>
                    </div>

                    {activeRecord.personalReflections && (
                      <div className="p-3 rounded-md border border-[var(--border-color)]">
                        <span className="font-semibold text-[var(--text-primary)] block mb-1">Personal Reflections (Reported by You)</span>
                        <p className="text-[var(--text-secondary)]">{activeRecord.personalReflections}</p>
                      </div>
                    )}

                    {activeRecord.questionsAsked?.length > 0 && (
                      <div className="space-y-2">
                        <span className="font-semibold text-[var(--text-primary)] block">Questions Logged ({activeRecord.questionsAsked.length})</span>
                        {activeRecord.questionsAsked.map((q, i) => (
                          <div key={q._id || i} className="p-2.5 rounded-md border border-[var(--border-color)] flex items-start justify-between gap-2">
                            <div>
                              <p className="font-medium text-[var(--text-primary)]">Q{i + 1}: {q.questionText}</p>
                              {q.studentResponseSummary && (
                                <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">{q.studentResponseSummary}</p>
                              )}
                            </div>
                            <Badge variant={q.confidenceLevel === 'low' ? 'warning' : q.confidenceLevel === 'high' ? 'success' : 'neutral'}>
                              {q.confidenceLevel}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* AI-Assisted Analysis Results */}
                {!displayedAnalysis ? (
                  <Card>
                    <CardContent className="p-6 text-center space-y-3 text-xs">
                      <Sparkles className="w-7 h-7 text-[var(--accent-primary)] mx-auto" />
                      <p className="text-[var(--text-secondary)]">
                        Draft saved. Generate structured AI debrief insights backed by your submitted notes.
                      </p>
                      <Button variant="primary" size="sm" icon={Sparkles} loading={analyzing} onClick={handleAnalyzeActive}>
                        Generate AI Debrief Analysis
                      </Button>
                    </CardContent>
                  </Card>
                ) : (
                  <Card>
                    <CardHeader>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <CardTitle className="flex items-center gap-2">
                            <History className="w-4 h-4 text-[var(--accent-primary)]" />
                            AI Coaching Analysis (v{displayedAnalysis.versionNumber})
                          </CardTitle>
                          <CardDescription>
                            Generated {formatInUserTimezone(displayedAnalysis.generatedAt, timezone, true)}
                          </CardDescription>
                        </div>
                        <Button
                          variant="primary"
                          size="sm"
                          icon={BookOpen}
                          onClick={() => {
                            const firstGap =
                              displayedAnalysis.technicalKnowledgeGaps?.[0]?.concept ||
                              activeRecord.difficultTopics?.[0] ||
                              displayedAnalysis.suggestedRevisionTopics?.[0] ||
                              activeRecord.jobRole;
                            navigate('/learning', {
                              state: {
                                prefillPlan: {
                                  skillName: firstGap,
                                  targetRole: activeRecord.jobRole,
                                  sourceType: 'interview_debrief',
                                  sourceId: activeRecord._id,
                                  sourceLabel: `${activeRecord.companyName} Round ${activeRecord.roundNumber}`,
                                  identifiedGaps: [
                                    ...(displayedAnalysis.technicalKnowledgeGaps || []).map((g) => g.gapSummary),
                                    ...(activeRecord.difficultTopics || []),
                                  ].slice(0, 6),
                                  applicationId: activeRecord.applicationId?._id || activeRecord.applicationId || null,
                                  debriefId: activeRecord._id,
                                },
                              },
                            });
                          }}
                        >
                          Convert Gaps into Microlearning Plan
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-5 text-xs">
                      {/* Technical Knowledge Gaps with Evidence */}
                      {displayedAnalysis.technicalKnowledgeGaps?.length > 0 && (
                        <div className="space-y-2.5">
                          <h4 className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                            <AlertTriangle className="w-4 h-4 text-amber-500" />
                            Identified Knowledge Gaps (Evidence-Backed)
                          </h4>
                          {displayedAnalysis.technicalKnowledgeGaps.map((gap, idx) => (
                            <div key={idx} className="p-3 rounded-md border border-[var(--border-color)] bg-[var(--surface-subtle)] space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold text-[var(--text-primary)]">{gap.concept}</span>
                                <div className="flex items-center gap-2">
                                  <Badge variant={gap.severity === 'high' ? 'error' : gap.severity === 'medium' ? 'warning' : 'info'}>
                                    {gap.severity} priority
                                  </Badge>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                      navigate('/learning', {
                                        state: {
                                          prefillPlan: {
                                            skillName: gap.concept,
                                            targetRole: activeRecord.jobRole,
                                            sourceType: 'interview_debrief',
                                            sourceId: activeRecord._id,
                                            sourceLabel: `${activeRecord.companyName} Round ${activeRecord.roundNumber}`,
                                            identifiedGaps: [gap.gapSummary],
                                            applicationId: activeRecord.applicationId?._id || activeRecord.applicationId || null,
                                            debriefId: activeRecord._id,
                                          },
                                        },
                                      })
                                    }
                                  >
                                    Build Recovery Plan
                                  </Button>
                                </div>
                              </div>
                              <p className="text-[var(--text-secondary)]">{gap.gapSummary}</p>
                              <p className="text-[11px] font-mono text-[var(--text-muted)]">
                                Evidence from your notes: &ldquo;{gap.studentEvidenceQuote}&rdquo;
                              </p>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Structure & Clarity + Missing Examples */}
                      <div className="grid sm:grid-cols-2 gap-3">
                        {displayedAnalysis.structureAndClarityFeedback && (
                          <div className="p-3 rounded-md border border-[var(--border-color)] space-y-1">
                            <span className="font-semibold text-[var(--text-primary)] block">Answer Structure &amp; Clarity Observations</span>
                            <p className="text-[var(--text-secondary)]">{displayedAnalysis.structureAndClarityFeedback}</p>
                          </div>
                        )}
                        {displayedAnalysis.missingSupportingExamples?.length > 0 && (
                          <div className="p-3 rounded-md border border-[var(--border-color)] space-y-1">
                            <span className="font-semibold text-[var(--text-primary)] block">Missing Supporting Examples</span>
                            <ul className="list-disc pl-4 space-y-1 text-[var(--text-secondary)]">
                              {displayedAnalysis.missingSupportingExamples.map((ex, i) => (
                                <li key={i}>{ex}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      {/* Struggled Questions & Follow-ups */}
                      {displayedAnalysis.struggledQuestions?.length > 0 && (
                        <div className="space-y-2">
                          <span className="font-semibold text-[var(--text-primary)] block">Questions Needing Deeper Practice</span>
                          {displayedAnalysis.struggledQuestions.map((sq, i) => (
                            <div key={i} className="p-3 rounded-md border border-[var(--border-color)] space-y-1">
                              <p className="font-medium text-[var(--text-primary)]">{sq.questionText}</p>
                              <p className="text-[var(--text-secondary)]">{sq.issue}</p>
                              {sq.suggestedFollowUps?.length > 0 && (
                                <p className="text-[11px] text-[var(--text-muted)]">
                                  Potential follow-ups: {sq.suggestedFollowUps.join(' · ')}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Revision Topics & Next Interview Plan */}
                      <div className="grid sm:grid-cols-2 gap-3">
                        {displayedAnalysis.suggestedRevisionTopics?.length > 0 && (
                          <div className="p-3 rounded-md border border-[var(--border-color)] space-y-1.5">
                            <span className="font-semibold text-[var(--text-primary)] block">Suggested Topics for Revision</span>
                            <div className="flex flex-wrap gap-1.5">
                              {displayedAnalysis.suggestedRevisionTopics.map((t) => (
                                <Badge key={t} variant="info">{t}</Badge>
                              ))}
                            </div>
                          </div>
                        )}
                        {displayedAnalysis.nextInterviewPreparationPlan?.length > 0 && (
                          <div className="p-3 rounded-md border border-[var(--border-color)] space-y-1">
                            <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                              Next Interview Preparation Plan
                            </span>
                            <ol className="list-decimal pl-4 space-y-1 text-[var(--text-secondary)]">
                              {displayedAnalysis.nextInterviewPreparationPlan.map((step, i) => (
                                <li key={i}>{step}</li>
                              ))}
                            </ol>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Delete Debrief Confirmation Modal */}
        <Modal
          isOpen={deleteConfirmOpen}
          onClose={() => !deleting && setDeleteConfirmOpen(false)}
          title="Delete Interview Debrief"
          description={`Are you sure you want to delete your ${activeRecord?.companyName} Round ${activeRecord?.roundNumber} debrief record?`}
        >
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setDeleteConfirmOpen(false)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" loading={deleting} onClick={handleDeleteDebrief}>
              Delete Debrief
            </Button>
          </div>
        </Modal>
      </div>
    </div>
  );
}
