import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { applicationsAPI, resumeAPI, taxonomyAPI, settingsAPI } from '../api';
import PageHeader from '../components/layout/PageHeader';
import Card, { CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import { APPLICATION_STATUS_META, APPLICATION_STATUS_MAP, EMPLOYMENT_TYPE_OPTIONS } from '../utils/careerStatuses';
import { formatInUserTimezone, toDateInputValue } from '../utils/timezone';
import toast from 'react-hot-toast';
import {
  Briefcase,
  Plus,
  Search,
  RefreshCw,
  List,
  Kanban,
  Calendar,
  Clock,
  Trash2,
  Edit3,
  ExternalLink,
  Sliders,
  Sparkles,
  ArrowRight,
  Bell,
} from 'lucide-react';

const DEFAULT_KANBAN_COLUMNS = [
  'saved',
  'preparing',
  'applied',
  'assessment_scheduled',
  'interview_scheduled',
  'offer_received',
];

const EMPTY_FORM = {
  companyName: '',
  jobTitle: '',
  jobDescription: '',
  jobLocation: '',
  employmentType: 'full_time',
  jobSourceUrl: '',
  applicationDate: '',
  applicationDeadline: '',
  status: 'saved',
  resumeVersionId: '',
  expectedSalary: '',
  nextActionText: '',
  personalNotes: '',
  recruiterName: '',
  recruiterEmail: '',
  recruiterPhone: '',
};

export default function ApplicationsPage() {
  const location = useLocation();
  const navigate = useNavigate();

  const prefill = location.state?.prefillApplication || null;

  const [viewMode, setViewMode] = useState('list');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);
  const [loading, setLoading] = useState(true);

  const [applications, setApplications] = useState([]);
  const [summary, setSummary] = useState(null);
  const [timezone, setTimezone] = useState('UTC');
  const [resumeVersions, setResumeVersions] = useState([]);
  const [recommendedRoles, setRecommendedRoles] = useState([]);

  // Customizable Kanban columns persisted cleanly in localStorage
  const [kanbanColumns, setKanbanColumns] = useState(() => {
    try {
      const saved = localStorage.getItem('mavi_kanban_cols');
      const parsed = saved ? JSON.parse(saved) : null;
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_KANBAN_COLUMNS;
    } catch {
      return DEFAULT_KANBAN_COLUMNS;
    }
  });
  const [columnsModalOpen, setColumnsModalOpen] = useState(false);

  // Create / Edit Modal
  const [formOpen, setFormOpen] = useState(Boolean(prefill));
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(() =>
    prefill
      ? {
          ...EMPTY_FORM,
          companyName: prefill.companyName || '',
          jobTitle: prefill.jobTitle || '',
          jobDescription: prefill.jobDescription || '',
          jobLocation: prefill.jobLocation || '',
          status: prefill.status || 'saved',
        }
      : EMPTY_FORM
  );
  const [saving, setSaving] = useState(false);

  // Import Recommendation Modal
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importCompany, setImportCompany] = useState('');
  const [importRoleKey, setImportRoleKey] = useState('');
  const [importLocation, setImportLocation] = useState('');
  const [importDeadline, setImportDeadline] = useState('');
  const [importing, setImporting] = useState(false);

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      applicationsAPI.getSummary(),
      applicationsAPI.list({ status: statusFilter, search, limit: 100 }),
    ])
      .then(([sumRes, listRes]) => {
        if (!active) return;
        if (sumRes.status === 'fulfilled' && sumRes.value?.data?.data) {
          setSummary(sumRes.value.data.data);
          if (sumRes.value.data.data.timezone) {
            setTimezone(sumRes.value.data.data.timezone);
          }
        }
        if (listRes.status === 'fulfilled' && listRes.value?.data?.data) {
          setApplications(listRes.value.data.data.applications || []);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [statusFilter, search, refreshTick]);

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      resumeAPI.getVersions(),
      taxonomyAPI.getRecommendations({}),
      taxonomyAPI.getRoles({}),
      settingsAPI.getSettings(),
    ]).then(([resV, taxRec, taxRoles, setRes]) => {
      if (!active) return;
      if (resV.status === 'fulfilled') {
        const versions = resV.value?.data?.data?.versions || resV.value?.data?.data || [];
        setResumeVersions(Array.isArray(versions) ? versions : []);
      }
      const recs = taxRec.status === 'fulfilled' ? taxRec.value?.data?.data?.recommendations : null;
      const rolesList =
        recs?.roles ||
        recs?.recommendedRoles ||
        (taxRoles.status === 'fulfilled' ? taxRoles.value?.data?.data?.roles : []) ||
        [];
      setRecommendedRoles(Array.isArray(rolesList) ? rolesList : []);
      if (setRes.status === 'fulfilled' && setRes.value?.data?.data?.settings?.preferences?.timezone) {
        setTimezone(setRes.value.data.data.settings.preferences.timezone);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const triggerReload = () => {
    setLoading(true);
    setRefreshTick((t) => t + 1);
  };

  const openCreateModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEditModal = (app) => {
    setEditingId(app._id);
    setForm({
      companyName: app.companyName || '',
      jobTitle: app.jobTitle || '',
      jobDescription: app.jobDescription || '',
      jobLocation: app.jobLocation || '',
      employmentType: app.employmentType || 'full_time',
      jobSourceUrl: app.jobSourceUrl || '',
      applicationDate: toDateInputValue(app.applicationDate),
      applicationDeadline: toDateInputValue(app.applicationDeadline),
      status: app.status || 'saved',
      resumeVersionId: app.resumeVersionId || '',
      expectedSalary: app.expectedSalary || '',
      nextActionText: app.nextActionText || '',
      personalNotes: app.personalNotes || '',
      recruiterName: app.recruiterContact?.name || '',
      recruiterEmail: app.recruiterContact?.email || '',
      recruiterPhone: app.recruiterContact?.phone || '',
    });
    setFormOpen(true);
  };

  const handleSaveApplication = async (e) => {
    e.preventDefault();
    if (!form.companyName.trim() || form.jobTitle.trim().length < 2) {
      toast.error('Company name and job title (minimum 2 characters) are required.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        companyName: form.companyName.trim(),
        jobTitle: form.jobTitle.trim(),
        jobDescription: form.jobDescription,
        jobLocation: form.jobLocation.trim(),
        employmentType: form.employmentType,
        jobSourceUrl: form.jobSourceUrl.trim(),
        applicationDate: form.applicationDate || null,
        applicationDeadline: form.applicationDeadline || null,
        status: form.status,
        resumeVersionId: form.resumeVersionId || null,
        expectedSalary: form.expectedSalary.trim(),
        nextActionText: form.nextActionText.trim(),
        personalNotes: form.personalNotes,
        recruiterContact: {
          name: form.recruiterName.trim(),
          email: form.recruiterEmail.trim(),
          phone: form.recruiterPhone.trim(),
        },
      };

      if (editingId) {
        await applicationsAPI.update(editingId, payload);
        toast.success('Application updated');
      } else {
        await applicationsAPI.create(payload);
        toast.success('Application created');
      }
      setFormOpen(false);
      triggerReload();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save application');
    } finally {
      setSaving(false);
    }
  };

  const handleImportRecommendation = async (e) => {
    e.preventDefault();
    if (!importCompany.trim() || !importRoleKey) {
      toast.error('Select a recommended role and enter target company name.');
      return;
    }
    setImporting(true);
    try {
      const matched = recommendedRoles.find(
        (r) => String(r.role_id || r.id || r.title) === importRoleKey
      );
      await applicationsAPI.importRecommendation({
        roleId: matched?.role_id || matched?.id || importRoleKey,
        jobTitle: matched?.title || matched?.role || importRoleKey,
        companyName: importCompany.trim(),
        jobLocation: importLocation.trim(),
        applicationDeadline: importDeadline || null,
      });
      toast.success('Recommended opportunity saved to your applications');
      setImportModalOpen(false);
      setImportCompany('');
      setImportLocation('');
      setImportDeadline('');
      triggerReload();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not import recommendation');
    } finally {
      setImporting(false);
    }
  };

  const handleStatusChange = async (applicationId, newStatus) => {
    try {
      await applicationsAPI.updateStatus(applicationId, { status: newStatus });
      toast.success(`Updated status to ${APPLICATION_STATUS_MAP[newStatus]?.label || newStatus}`);
      triggerReload();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update status');
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await applicationsAPI.delete(deleteTarget._id);
      toast.success('Application deleted');
      setDeleteTarget(null);
      triggerReload();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete application');
    } finally {
      setDeleting(false);
    }
  };

  const toggleKanbanColumn = (colValue) => {
    setKanbanColumns((prev) => {
      const exists = prev.includes(colValue);
      if (exists && prev.length <= 2) {
        toast.error('Keep at least 2 Kanban columns visible.');
        return prev;
      }
      const next = exists
        ? prev.filter((c) => c !== colValue)
        : APPLICATION_STATUS_META.map((m) => m.value).filter((v) => prev.includes(v) || v === colValue);
      try {
        localStorage.setItem('mavi_kanban_cols', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const stats = summary?.stats || {
    totalApplications: 0,
    savedOpportunities: 0,
    applicationsSubmitted: 0,
    assessmentsScheduled: 0,
    interviewsScheduled: 0,
    offersReceived: 0,
  };

  return (
    <div className="page-container">
      <div className="max-w-7xl mx-auto space-y-6">
        <PageHeader
          title="Career Application Control Center"
          subtitle={`Organize opportunities, track application statuses cleanly, link resume versions, and launch JD-aligned interview prep (Timezone: ${timezone}).`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" icon={Sparkles} onClick={() => setImportModalOpen(true)}>
                Import Recommended Role
              </Button>
              <Button variant="primary" size="sm" icon={Plus} onClick={openCreateModal}>
                New Application
              </Button>
            </div>
          }
        />

        {/* Real Dashboard Metrics */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {[
            ['Total Applications', stats.totalApplications],
            ['Saved / Preparing', stats.savedOpportunities],
            ['Submitted', stats.applicationsSubmitted],
            ['Assessments', stats.assessmentsScheduled],
            ['Interviews', stats.interviewsScheduled],
            ['Offers Received', stats.offersReceived],
          ].map(([label, val]) => (
            <Card key={label}>
              <CardContent className="p-4">
                <span className="text-[11px] font-medium text-[var(--text-muted)] block">{label}</span>
                <span className="text-2xl font-semibold text-[var(--text-primary)] mt-1 block tabular-nums">
                  {val ?? 0}
                </span>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Deadlines & Recent Activity Strip */}
        {((summary?.upcomingDeadlines?.length || 0) > 0 ||
          (summary?.upcomingSchedules?.length || 0) > 0 ||
          (summary?.recentActivity?.length || 0) > 0) && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Bell className="w-4 h-4 text-[var(--accent-primary)]" />
                    Upcoming Deadlines &amp; Scheduled Events
                  </CardTitle>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      applicationsAPI
                        .checkReminders()
                        .then((r) => toast.success(`Checked reminders (${r.data?.data?.sent || 0} dispatched)`))
                        .catch(() => {})
                    }
                  >
                    Sync Reminders
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {[...(summary?.upcomingDeadlines || []).map((d) => ({
                  id: `dl-${d.applicationId}`,
                  appId: d.applicationId,
                  label: `Deadline · ${d.companyName} (${d.jobTitle})`,
                  when: d.dueAt,
                })), ...(summary?.upcomingSchedules || []).map((s) => ({
                  id: `sc-${s.scheduleId}`,
                  appId: s.applicationId,
                  label: `${s.title} · ${s.companyName}`,
                  when: s.scheduledAt,
                }))]
                  .slice(0, 5)
                  .map((item) => (
                    <Link
                      key={item.id}
                      to={`/applications/${item.appId}`}
                      className="flex items-center justify-between p-2 rounded-md border border-[var(--border-color)] hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      <span className="font-medium text-[var(--text-primary)] truncate pr-2">{item.label}</span>
                      <span className="text-[11px] font-mono text-[var(--text-muted)] shrink-0">
                        {formatInUserTimezone(item.when, timezone, true)}
                      </span>
                    </Link>
                  ))}
                {(summary?.upcomingDeadlines?.length || 0) === 0 &&
                  (summary?.upcomingSchedules?.length || 0) === 0 && (
                    <p className="text-[var(--text-muted)] py-2">No upcoming deadlines or interviews in the next 14 days.</p>
                  )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[var(--accent-primary)]" />
                  Recent Application Activity
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {(summary?.recentActivity || []).slice(0, 5).map((act) => (
                  <Link
                    key={`${act.applicationId}-${act.updatedAt}`}
                    to={`/applications/${act.applicationId}`}
                    className="flex items-center justify-between p-2 rounded-md border border-[var(--border-color)] hover:bg-[var(--surface-hover)] transition-colors"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="font-medium text-[var(--text-primary)] truncate">
                        {act.companyName} — {act.jobTitle}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)] truncate">{act.note}</p>
                    </div>
                    <Badge variant={APPLICATION_STATUS_MAP[act.status]?.variant || 'neutral'}>
                      {APPLICATION_STATUS_MAP[act.status]?.label || act.status}
                    </Badge>
                  </Link>
                ))}
              </CardContent>
            </Card>
          </div>
        )}

        {/* Toolbar: Search, Filter & View Toggle */}
        <Card>
          <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  className="input-field pl-9"
                  placeholder="Search company, role, location..."
                  value={search}
                  onChange={(e) => {
                    setLoading(true);
                    setSearch(e.target.value);
                  }}
                />
              </div>

              <select
                className="input-field w-auto min-w-[180px]"
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => {
                  setLoading(true);
                  setStatusFilter(e.target.value);
                }}
              >
                <option value="ALL">All Statuses</option>
                {APPLICATION_STATUS_META.map((st) => (
                  <option key={st.value} value={st.value}>
                    {st.label}
                  </option>
                ))}
              </select>

              <Button variant="outline" size="sm" icon={RefreshCw} onClick={triggerReload}>
                Refresh
              </Button>
            </div>

            <div className="flex items-center gap-2">
              {viewMode === 'kanban' && (
                <Button variant="ghost" size="sm" icon={Sliders} onClick={() => setColumnsModalOpen(true)}>
                  Columns ({kanbanColumns.length})
                </Button>
              )}
              <div className="inline-flex rounded-lg border border-[var(--border-color)] bg-[var(--surface-subtle)] p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    viewMode === 'list'
                      ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  List View
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('kanban')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    viewMode === 'kanban'
                      ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <Kanban className="w-3.5 h-3.5" />
                  Kanban View
                </button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Main Applications View */}
        {loading ? (
          <Card>
            <CardContent className="p-8 text-center text-xs text-[var(--text-secondary)]">
              Loading your career applications...
            </CardContent>
          </Card>
        ) : applications.length === 0 ? (
          <Card>
            <CardContent className="p-10 text-center space-y-3">
              <Briefcase className="w-10 h-10 text-[var(--text-muted)] mx-auto" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">No job applications tracked yet</h3>
                <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
                  Start tracking roles you are preparing for or have applied to, link your resume versions, and generate job-specific interview blueprints.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <Button variant="primary" size="sm" icon={Plus} onClick={openCreateModal}>
                  Create First Application
                </Button>
                <Button variant="outline" size="sm" icon={Sparkles} onClick={() => setImportModalOpen(true)}>
                  Import Recommended Role
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : viewMode === 'list' ? (
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border-color)] bg-[var(--surface-subtle)] text-[11px] uppercase text-[var(--text-muted)]">
                    <th className="p-3.5 font-semibold">Company</th>
                    <th className="p-3.5 font-semibold">Position</th>
                    <th className="p-3.5 font-semibold">Application Date</th>
                    <th className="p-3.5 font-semibold">Status</th>
                    <th className="p-3.5 font-semibold">Next Action</th>
                    <th className="p-3.5 font-semibold">Deadline</th>
                    <th className="p-3.5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {applications.map((app) => {
                    return (
                      <tr key={app._id} className="hover:bg-[var(--surface-hover)] transition-colors">
                        <td className="p-3.5">
                          <Link
                            to={`/applications/${app._id}`}
                            className="font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] hover:underline"
                          >
                            {app.companyName}
                          </Link>
                          {app.jobLocation && (
                            <p className="text-[11px] text-[var(--text-muted)]">{app.jobLocation}</p>
                          )}
                        </td>
                        <td className="p-3.5">
                          <Link to={`/applications/${app._id}`} className="font-medium text-[var(--text-primary)]">
                            {app.jobTitle}
                          </Link>
                          {app.resumeLabel && (
                            <p className="text-[11px] text-[var(--text-muted)]">Resume: {app.resumeLabel}</p>
                          )}
                        </td>
                        <td className="p-3.5 text-[var(--text-secondary)]">
                          {app.applicationDate ? formatInUserTimezone(app.applicationDate, timezone) : '—'}
                        </td>
                        <td className="p-3.5">
                          <select
                            aria-label={`Change status for ${app.companyName} ${app.jobTitle}`}
                            className="input-field py-1 px-2 text-xs w-auto min-w-[165px]"
                            value={app.status}
                            onChange={(e) => handleStatusChange(app._id, e.target.value)}
                          >
                            {APPLICATION_STATUS_META.map((st) => (
                              <option key={st.value} value={st.value}>
                                {st.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-3.5 max-w-[200px]">
                          <span className="text-[var(--text-secondary)] line-clamp-2">
                            {app.nextActionText || (app.linkedBlueprintId ? 'Blueprint ready' : 'Add prep steps')}
                          </span>
                        </td>
                        <td className="p-3.5 text-[var(--text-secondary)]">
                          {app.applicationDeadline ? (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {formatInUserTimezone(app.applicationDeadline, timezone)}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="p-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => navigate(`/applications/${app._id}`)}
                              iconRight={ArrowRight}
                            >
                              Open
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`Edit ${app.companyName}`}
                              icon={Edit3}
                              onClick={() => openEditModal(app)}
                            />
                            <Button
                              variant="ghost"
                              size="sm"
                              aria-label={`Delete ${app.companyName}`}
                              icon={Trash2}
                              onClick={() => setDeleteTarget(app)}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>
        ) : (
          /* Kanban View with Drag-and-Drop + Accessible Move Selector */
          <div className="overflow-x-auto pb-3">
            <div className="flex gap-4 min-w-max">
              {kanbanColumns.map((colKey) => {
                const meta = APPLICATION_STATUS_MAP[colKey] || { label: colKey, variant: 'neutral' };
                const colItems = applications.filter((a) => a.status === colKey);
                return (
                  <div
                    key={colKey}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const appId = e.dataTransfer.getData('text/plain');
                      if (appId) handleStatusChange(appId, colKey);
                    }}
                    className="w-72 shrink-0 rounded-lg border border-[var(--border-color)] bg-[var(--surface-subtle)] p-3 flex flex-col gap-3"
                  >
                    <div className="flex items-center justify-between pb-2 border-b border-[var(--border-color)]">
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                      <span className="text-xs font-mono text-[var(--text-muted)]">{colItems.length}</span>
                    </div>

                    <div className="space-y-2.5 min-h-[160px]">
                      {colItems.length === 0 ? (
                        <div className="p-4 text-center text-[11px] text-[var(--text-muted)] border border-dashed border-[var(--border-color)] rounded-md">
                          Drag an application here
                        </div>
                      ) : (
                        colItems.map((app) => (
                          <div
                            key={app._id}
                            draggable
                            onDragStart={(e) => e.dataTransfer.setData('text/plain', app._id)}
                            className="erp-card p-3 space-y-2 cursor-grab active:cursor-grabbing"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <Link
                                to={`/applications/${app._id}`}
                                className="text-xs font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] hover:underline"
                              >
                                {app.jobTitle}
                              </Link>
                              <button
                                type="button"
                                onClick={() => navigate(`/applications/${app._id}`)}
                                className="text-[var(--text-muted)] hover:text-[var(--accent-primary)]"
                                title="Open Application Detail"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                              {app.companyName}
                            </p>
                            {app.applicationDeadline && (
                              <p className="text-[11px] text-[var(--text-muted)] flex items-center gap-1">
                                <Calendar className="w-3 h-3" />
                                Due {formatInUserTimezone(app.applicationDeadline, timezone)}
                              </p>
                            )}
                            <select
                              aria-label={`Move ${app.companyName} column`}
                              className="input-field py-1 px-2 text-[11px]"
                              value={app.status}
                              onChange={(e) => handleStatusChange(app._id, e.target.value)}
                            >
                              {APPLICATION_STATUS_META.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  Move to: {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Create / Edit Application Modal */}
        <Modal
          isOpen={formOpen}
          onClose={() => !saving && setFormOpen(false)}
          title={editingId ? 'Edit Job Application' : 'Add Job Application'}
          description="Track target companies, deadlines, selected resume versions, recruiter contacts, and job descriptions."
          size="3xl"
        >
          <form onSubmit={handleSaveApplication} className="space-y-4 text-xs">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[var(--text-primary)] mb-1">
                  Company Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  className="input-field"
                  placeholder="e.g. Razorpay, Atlassian"
                  value={form.companyName}
                  onChange={(e) => setForm((p) => ({ ...p, companyName: e.target.value }))}
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-primary)] mb-1">
                  Job Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  className="input-field"
                  placeholder="e.g. Software Engineer I"
                  value={form.jobTitle}
                  onChange={(e) => setForm((p) => ({ ...p, jobTitle: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-[var(--text-primary)] mb-1">Location</label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="e.g. Bengaluru / Remote"
                  value={form.jobLocation}
                  onChange={(e) => setForm((p) => ({ ...p, jobLocation: e.target.value }))}
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-primary)] mb-1">Employment Type</label>
                <select
                  className="input-field"
                  value={form.employmentType}
                  onChange={(e) => setForm((p) => ({ ...p, employmentType: e.target.value }))}
                >
                  {EMPLOYMENT_TYPE_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-primary)] mb-1">Application Status</label>
                <select
                  className="input-field"
                  value={form.status}
                  onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                >
                  {APPLICATION_STATUS_META.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-[var(--text-primary)] mb-1">Application Date</label>
                <input
                  type="date"
                  className="input-field"
                  value={form.applicationDate}
                  onChange={(e) => setForm((p) => ({ ...p, applicationDate: e.target.value }))}
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-primary)] mb-1">Application Deadline</label>
                <input
                  type="date"
                  className="input-field"
                  value={form.applicationDeadline}
                  onChange={(e) => setForm((p) => ({ ...p, applicationDeadline: e.target.value }))}
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-primary)] mb-1">Expected Salary (Optional)</label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="e.g. 12 LPA / $95k"
                  value={form.expectedSalary}
                  onChange={(e) => setForm((p) => ({ ...p, expectedSalary: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[var(--text-primary)] mb-1">Job Source URL</label>
                <input
                  type="url"
                  className="input-field"
                  placeholder="https://..."
                  value={form.jobSourceUrl}
                  onChange={(e) => setForm((p) => ({ ...p, jobSourceUrl: e.target.value }))}
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-primary)] mb-1">Resume Version Used</label>
                <select
                  className="input-field"
                  value={form.resumeVersionId}
                  onChange={(e) => setForm((p) => ({ ...p, resumeVersionId: e.target.value }))}
                >
                  <option value="">-- Select uploaded resume version --</option>
                  {resumeVersions.map((rv) => (
                    <option key={rv.versionId || rv._id} value={rv.versionId || rv._id}>
                      v{rv.versionNumber || 1} · {rv.fileName || 'Analyzed Resume'}
                      {rv.atsScore ? ` (${rv.atsScore}% ATS)` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[var(--text-primary)] mb-1">
                Job Description (Used for Interview Blueprint Preparation)
              </label>
              <textarea
                className="input-field min-h-[110px]"
                placeholder="Paste the job requirements, responsibilities, and preferred skills..."
                value={form.jobDescription}
                onChange={(e) => setForm((p) => ({ ...p, jobDescription: e.target.value }))}
              />
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-[var(--text-primary)] mb-1">Recruiter Name (Optional)</label>
                <input
                  type="text"
                  className="input-field"
                  value={form.recruiterName}
                  onChange={(e) => setForm((p) => ({ ...p, recruiterName: e.target.value }))}
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-primary)] mb-1">Recruiter Email (Optional)</label>
                <input
                  type="email"
                  className="input-field"
                  value={form.recruiterEmail}
                  onChange={(e) => setForm((p) => ({ ...p, recruiterEmail: e.target.value }))}
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-primary)] mb-1">Next Action Note</label>
                <input
                  type="text"
                  className="input-field"
                  placeholder="e.g. Review SQL joins & follow up Friday"
                  value={form.nextActionText}
                  onChange={(e) => setForm((p) => ({ ...p, nextActionText: e.target.value }))}
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[var(--text-primary)] mb-1">Personal Notes</label>
              <textarea
                className="input-field min-h-[70px]"
                placeholder="Private notes about this opportunity, team, or referral context..."
                value={form.personalNotes}
                onChange={(e) => setForm((p) => ({ ...p, personalNotes: e.target.value }))}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => setFormOpen(false)} disabled={saving}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={saving}>
                {editingId ? 'Save Changes' : 'Create Application'}
              </Button>
            </div>
          </form>
        </Modal>

        {/* Import from Recommended Opportunity Modal */}
        <Modal
          isOpen={importModalOpen}
          onClose={() => !importing && setImportModalOpen(false)}
          title="Import from Job Recommendations"
          description="Select a recommended MaVi career role and specify the target organization to start tracking an application."
        >
          <form onSubmit={handleImportRecommendation} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-[var(--text-primary)] mb-1">
                Recommended Role Opportunity <span className="text-rose-500">*</span>
              </label>
              <select
                required
                className="input-field"
                value={importRoleKey}
                onChange={(e) => setImportRoleKey(e.target.value)}
              >
                <option value="">-- Choose a recommended role --</option>
                {recommendedRoles.map((r) => {
                  const key = String(r.role_id || r.id || r.title);
                  return (
                    <option key={key} value={key}>
                      {r.title || r.role} {r.track ? `(${r.track})` : ''}
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-[var(--text-primary)] mb-1">
                Target Company Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                className="input-field"
                placeholder="e.g. Acme Systems"
                value={importCompany}
                onChange={(e) => setImportCompany(e.target.value)}
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[var(--text-primary)] mb-1">Location (Optional)</label>
                <input
                  type="text"
                  className="input-field"
                  value={importLocation}
                  onChange={(e) => setImportLocation(e.target.value)}
                />
              </div>
              <div>
                <label className="block font-semibold text-[var(--text-primary)] mb-1">Deadline (Optional)</label>
                <input
                  type="date"
                  className="input-field"
                  value={importDeadline}
                  onChange={(e) => setImportDeadline(e.target.value)}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setImportModalOpen(false)} disabled={importing}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={importing}>
                Save to Applications
              </Button>
            </div>
          </form>
        </Modal>

        {/* Customize Kanban Columns Modal */}
        <Modal
          isOpen={columnsModalOpen}
          onClose={() => setColumnsModalOpen(false)}
          title="Customize Kanban Columns"
          description="Select which application workflow stages appear on your Kanban board."
        >
          <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
            {APPLICATION_STATUS_META.map((st) => (
              <label
                key={st.value}
                className="flex items-center gap-2.5 p-2.5 rounded-md border border-[var(--border-color)] bg-[var(--surface-subtle)] cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={kanbanColumns.includes(st.value)}
                  onChange={() => toggleKanbanColumn(st.value)}
                />
                <span className="font-medium text-[var(--text-primary)]">{st.label}</span>
              </label>
            ))}
          </div>
          <div className="flex justify-end pt-4">
            <Button variant="primary" size="sm" onClick={() => setColumnsModalOpen(false)}>
              Done
            </Button>
          </div>
        </Modal>

        {/* Delete Confirmation Modal */}
        <Modal
          isOpen={Boolean(deleteTarget)}
          onClose={() => !deleting && setDeleteTarget(null)}
          title="Delete Job Application"
          description={`Are you sure you want to delete ${deleteTarget?.companyName} — ${deleteTarget?.jobTitle}? This removes application tracking metadata while keeping separate interview debriefs and blueprints intact.`}
        >
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" loading={deleting} onClick={handleDeleteConfirmed}>
              Confirm Delete
            </Button>
          </div>
        </Modal>
      </div>
    </div>
  );
}
