import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
  Briefcase,
  Monitor,
  Calendar,
  UserCheck,
  Search,
  Filter,
  ChevronLeft,
  ChevronRight,
  X,
  MapPin,
  Sparkles,
  Send,
  Download,
  Star,
  LayoutDashboard
} from 'lucide-react';
import { recruiterAPI } from '../api';
import PageHeader from '../components/layout/PageHeader';
import CandidateSkillDossier from '../components/recruiter/CandidateSkillDossier';

/**
 * RecruiterCandidatePage
 * Dedicated Candidate Discovery & Pipeline workspace.
 * Allows recruiters and technical interviewers to search candidate rosters,
 * filter by hiring stages, inspect AI competency dossiers, and dispatch interview invitations.
 */
export default function RecruiterCandidatePage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [stageFilter, setStageFilter] = useState('ALL');
  const [selectedCandidates, setSelectedCandidates] = useState([]);
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [rowsPerPage, setRowsPerPage] = useState(20);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCandidates, setTotalCandidates] = useState(0);

  // Modals & Drawers
  const [inspectCandidate, setInspectCandidate] = useState(null);
  const [scheduleModal, setScheduleModal] = useState(null);
  const [scheduleForm, setScheduleForm] = useState(() => ({
    date: new Date(Date.now() + 86400000).toISOString().split('T')[0],
    time: '14:00',
    type: '1-on-1 Technical Mock',
  }));

  // Load real-time candidate pipeline from backend
  useEffect(() => {
    let isMounted = true;
    const loadPipeline = async () => {
      await Promise.resolve();
      if (!isMounted) return;
      setLoading(true);
      try {
        const res = await recruiterAPI.getPipeline({
          search: searchTerm,
          stage: stageFilter,
          page: currentPage,
          limit: rowsPerPage,
        });
        if (isMounted && res.data?.success) {
          setCandidates(res.data.data.candidates || []);
          setTotalCandidates(res.data.data.total || 0);
        }
      } catch (err) {
        console.error('Failed to load candidate pipeline:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    loadPipeline();

    return () => {
      isMounted = false;
    };
  }, [searchTerm, stageFilter, currentPage, rowsPerPage]);

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedCandidates(candidates.map((c) => c.id));
    } else {
      setSelectedCandidates([]);
    }
  };

  const handleSelectOne = (id) => {
    setSelectedCandidates((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const updateCandidateStage = async (id, newStage) => {
    try {
      await recruiterAPI.updateCandidateStage(id, newStage);
      setCandidates((prev) =>
        prev.map((c) => (c.id === id ? { ...c, stage: newStage } : c))
      );
      if (inspectCandidate && inspectCandidate.id === id) {
        setInspectCandidate((prev) => ({ ...prev, stage: newStage }));
      }
      toast.success(`Candidate stage updated to ${newStage}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update candidate stage');
    }
  };

  const handleScheduleSubmit = async (e) => {
    e.preventDefault();
    if (!scheduleModal) return;
    try {
      await recruiterAPI.scheduleInterview(scheduleModal.id, scheduleForm);
      updateCandidateStage(scheduleModal.id, 'Interview');
      toast.success(`Interview invitation dispatched to ${scheduleModal.name} for ${scheduleForm.date} at ${scheduleForm.time}`);
      setScheduleModal(null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to schedule interview');
    }
  };

  const getStageBadge = (stage) => {
    switch (stage?.toLowerCase()) {
      case 'offer':
        return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/50';
      case 'interview':
        return 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200/50';
      case 'screening':
        return 'bg-[var(--glass-surface-strong)] text-[var(--text-primary)] border border-[var(--glass-border-strong)]';
      case 'on hold':
        return 'bg-[var(--glass-surface)] text-[var(--text-muted)] border border-[var(--glass-border)]';
      case 'hired':
        return 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border border-[var(--glass-border-strong)]';
      default:
        return 'bg-[var(--glass-surface)] text-[var(--text-muted)] border border-[var(--glass-border)]';
    }
  };

  const counts = {
    all: totalCandidates || candidates.length,
    offer: candidates.filter((c) => c.stage === 'Offer').length,
    interview: candidates.filter((c) => c.stage === 'Interview').length,
    screening: candidates.filter((c) => c.stage === 'Screening').length,
    onHold: candidates.filter((c) => c.stage === 'On Hold').length,
    hired: candidates.filter((c) => c.stage === 'Hired').length,
  };

  const headerActions = (
    <div className="flex items-center gap-2">
      <Link
        to="/recruiter/dashboard"
        className="btn-secondary px-3.5 py-2 text-xs font-semibold rounded-md inline-flex items-center gap-1.5"
      >
        <LayoutDashboard className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
        <span>Recruiter Dashboard</span>
      </Link>
    </div>
  );

  return (
    <div className="space-y-6 pb-12 font-sans">
      <PageHeader
        title="Candidate Discovery & Pipeline"
        subtitle="Search candidates by skills, filter by hiring stage, evaluate AI competencies, and schedule interviews."
        actions={headerActions}
      />

      {/* 4 Pipeline Stage Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="erp-card p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-[var(--text-muted)] font-medium">Registered Candidates</p>
            <p className="text-2xl font-bold text-[var(--text-primary)] mt-1">{totalCandidates || 0}</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-[var(--accent-subtle)] text-[var(--accent-primary)] flex items-center justify-center">
            <Briefcase className="w-5 h-5" />
          </div>
        </div>

        <div className="erp-card p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-[var(--text-muted)] font-medium">Screened Round</p>
            <p className="text-2xl font-bold text-[var(--text-primary)] mt-1">{counts.screening + counts.interview}</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-[var(--bg-subtle)] text-[var(--text-primary)] border border-[var(--border-color)] flex items-center justify-center">
            <Monitor className="w-5 h-5" />
          </div>
        </div>

        <div className="erp-card p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-[var(--text-muted)] font-medium">Interview Scheduled</p>
            <p className="text-2xl font-bold text-[var(--text-primary)] mt-1">{counts.interview}</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <Calendar className="w-5 h-5" />
          </div>
        </div>

        <div className="erp-card p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-[var(--text-muted)] font-medium">Offers & Hired</p>
            <p className="text-2xl font-bold text-[var(--text-primary)] mt-1">{counts.offer + counts.hired}</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Main Candidate Table & Pipeline View */}
      <div className="erp-card p-5 sm:p-6 space-y-4">
        {/* Table Header Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">Active Candidate Pipeline</h2>
            <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 mt-0.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block animate-pulse" />
              Verified candidates currently practicing ({totalCandidates || candidates.length} candidates)
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search candidate, role..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="input-field !pl-8 !pr-3 !py-1.5 !text-xs !w-48 sm:!w-60"
              />
            </div>

            <button
              type="button"
              onClick={() => setStageFilter(stageFilter === 'ALL' ? 'Offer' : 'ALL')}
              className={`p-1.5 rounded-lg border transition-colors ${
                stageFilter !== 'ALL'
                  ? 'border-[var(--glass-border-strong)] glass-surface-strong text-[var(--text-primary)]'
                  : 'border-[var(--glass-border)] text-[var(--text-muted)] hover:bg-[var(--glass-hover)]'
              }`}
              title="Toggle filter"
            >
              <Filter className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Quick Stage Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
          {['ALL', 'Offer', 'Interview', 'Screening', 'On Hold'].map((st) => (
            <button
              key={st}
              onClick={() => setStageFilter(st)}
              className={`px-3 py-1.5 rounded-lg font-semibold transition-colors shrink-0 ${
                stageFilter === st
                  ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] shadow-2xs'
                  : 'glass-surface text-[var(--text-secondary)] hover:bg-[var(--glass-hover)]'
              }`}
            >
              {st === 'ALL' ? `All (${counts.all})` : `${st} (${counts[st.toLowerCase().replace(' ', '')] || 0})`}
            </button>
          ))}
        </div>

        {/* Table */}
        <div className="overflow-x-auto border border-[var(--border-color)] rounded-lg">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[var(--bg-subtle)] border-b border-[var(--border-color)] text-xs font-semibold text-[var(--text-secondary)]">
                <th className="py-2.5 px-3 w-8">
                  <input
                    type="checkbox"
                    checked={selectedCandidates.length === candidates.length && candidates.length > 0}
                    onChange={handleSelectAll}
                    className="rounded border-[var(--glass-border-strong)] accent-[var(--btn-primary-bg)] focus:ring-0 cursor-pointer"
                  />
                </th>
                <th className="py-2.5 px-3">Candidate Profile</th>
                <th className="py-2.5 px-3">Role</th>
                <th className="py-2.5 px-3">Stage</th>
                <th className="py-2.5 px-3">AI Score</th>
                <th className="py-2.5 px-3">Rating</th>
                <th className="py-2.5 px-3">Applied On</th>
                <th className="py-2.5 px-3">Location</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-200 dark:divide-surface-800 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    Loading candidates...
                  </td>
                </tr>
              ) : candidates.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    No candidates match your criteria.
                  </td>
                </tr>
              ) : (
                candidates.map((cand) => {
                  const isChecked = selectedCandidates.includes(cand.id);
                  return (
                    <tr
                      key={cand.id}
                      onClick={() => setInspectCandidate(cand)}
                      className={`hover:bg-[var(--glass-hover)] transition-colors cursor-pointer ${
                        isChecked ? 'bg-[var(--glass-surface-strong)]' : ''
                      }`}
                    >
                      <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleSelectOne(cand.id)}
                          className="rounded border-[var(--glass-border-strong)] accent-[var(--btn-primary-bg)] focus:ring-0 cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={cand.avatar}
                            alt={cand.name}
                            className="w-7 h-7 rounded-full object-cover shrink-0 border border-surface-200 dark:border-surface-700 shadow-2xs"
                          />
                          <div>
                            <span className="font-semibold text-[var(--text-primary)] hover:underline block">
                              {cand.name}
                            </span>
                            <span className="text-[10px] text-slate-400 block">{cand.email}</span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-[var(--text-muted)]">{cand.role}</td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wide ${getStageBadge(
                            cand.stage
                          )}`}
                        >
                          {cand.stage}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-bold text-emerald-600 dark:text-emerald-400">
                        {cand.score !== null && cand.score !== undefined ? `${cand.score}%` : (
                          <span className="text-[11px] font-normal text-slate-400">Pending</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center text-amber-400">
                          {[...Array(5)].map((_, i) => (
                            <Star
                              key={i}
                              className={`w-3 h-3 ${i < cand.rating ? 'fill-amber-400' : 'text-slate-200 dark:text-surface-700'}`}
                            />
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-[var(--text-muted)] whitespace-nowrap">{cand.applied}</td>
                      <td className="py-3 px-3 text-[var(--text-muted)] whitespace-nowrap">{cand.location}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Table Pagination Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 text-xs text-[var(--text-muted)]">
          <div className="flex items-center gap-2">
            <span>Showing</span>
            <select
              value={rowsPerPage}
              onChange={(e) => setRowsPerPage(Number(e.target.value))}
              className="border border-[var(--glass-border)] rounded px-1.5 py-0.5 text-xs bg-[var(--glass-surface)] text-[var(--text-primary)]"
            >
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
            </select>
            <span>Rows | 1-{candidates.length} of {totalCandidates || candidates.length} Entries</span>
          </div>

          <div className="flex items-center gap-1.5 self-end sm:self-auto">
            <span>Page</span>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="w-6 h-6 rounded border border-[var(--glass-border)] flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--glass-hover)]"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="w-6 h-6 rounded bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] flex items-center justify-center font-semibold text-xs">
              {currentPage}
            </span>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => p + 1)}
              className="w-6 h-6 rounded border border-[var(--glass-border)] flex items-center justify-center text-[var(--text-muted)] hover:bg-[var(--glass-hover)]"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Candidate Profile Inspector Drawer */}
      {inspectCandidate && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-end p-0">
          <div className="w-full max-w-lg h-full bg-[var(--surface-card)] shadow-erp-elevated p-6 flex flex-col justify-between overflow-y-auto border-l border-[var(--border-color)] space-y-5">
            <div>
              <div className="flex items-start justify-between pb-4 border-b border-surface-200 dark:border-surface-800">
                <div className="flex items-center gap-3">
                  <img
                    src={inspectCandidate.avatar}
                    alt={inspectCandidate.name}
                    className="w-14 h-14 rounded-2xl object-cover border-2 border-[var(--glass-border-strong)] shadow-xs"
                  />
                  <div>
                    <h2 className="text-lg font-bold text-[var(--text-primary)]">{inspectCandidate.name}</h2>
                    <p className="text-xs text-[var(--text-muted)]">{inspectCandidate.role}</p>
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 mt-0.5">
                      <MapPin className="w-3 h-3 text-slate-400" />
                      {inspectCandidate.location}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => setInspectCandidate(null)}
                  className="p-1.5 rounded-lg hover:bg-[var(--glass-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="my-4 p-3.5 glass-surface-subtle rounded-xl flex items-center justify-between">
                <div>
                  <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-500">Pipeline Stage</p>
                  <span className={`inline-block mt-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${getStageBadge(inspectCandidate.stage)}`}>
                    {inspectCandidate.stage}
                  </span>
                </div>
                <select
                  value={inspectCandidate.stage}
                  onChange={(e) => updateCandidateStage(inspectCandidate.id, e.target.value)}
                  className="text-xs font-semibold px-3 py-1.5 rounded-lg glass-surface border border-[var(--glass-border)] text-[var(--text-primary)]"
                >
                  <option value="Screening">Move to Screening</option>
                  <option value="Interview">Move to Interview</option>
                  <option value="Offer">Move to Offer</option>
                  <option value="Hired">Mark as Hired</option>
                  <option value="On Hold">Place On Hold</option>
                </select>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-surface-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--text-primary)]" />
                  Candidate AI Skill Competencies
                </h3>
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="p-3 rounded-xl glass-surface-subtle border border-[var(--glass-border)] text-center shadow-2xs">
                    <p className="text-[11px] text-slate-500">Technical</p>
                    <p className="text-base font-bold text-[var(--text-primary)] mt-0.5">
                      {inspectCandidate.breakdown?.tech !== null && inspectCandidate.breakdown?.tech !== undefined ? `${inspectCandidate.breakdown.tech}%` : 'Pending'}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl glass-surface-subtle border border-[var(--glass-border)] text-center shadow-2xs">
                    <p className="text-[11px] text-slate-500">Communication</p>
                    <p className="text-base font-bold text-[var(--text-primary)] mt-0.5">
                      {inspectCandidate.breakdown?.comm !== null && inspectCandidate.breakdown?.comm !== undefined ? `${inspectCandidate.breakdown.comm}%` : 'Pending'}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl glass-surface-subtle border border-[var(--glass-border)] text-center shadow-2xs">
                    <p className="text-[11px] text-slate-500">Problem Solving</p>
                    <p className="text-base font-bold text-[var(--text-primary)] mt-0.5">
                      {inspectCandidate.breakdown?.problem !== null && inspectCandidate.breakdown?.problem !== undefined ? `${inspectCandidate.breakdown.problem}%` : 'Pending'}
                    </p>
                  </div>
                </div>

                {/* Evidence-Based ML Competency Dossier */}
                <div className="mt-3">
                  <CandidateSkillDossier
                    candidateId={inspectCandidate.id}
                    initialRole={inspectCandidate.role || 'Full Stack Developer'}
                  />
                </div>
              </div>

              <div className="mt-4 p-3.5 glass-surface-strong border border-[var(--glass-border)] rounded-xl space-y-1">
                <p className="text-xs font-semibold text-[var(--text-primary)]">Evaluator Observation:</p>
                <p className="text-xs text-slate-600 dark:text-surface-400 leading-relaxed">
                  {inspectCandidate.notes || 'Active candidate with verified problem-solving and coding benchmark score.'}
                </p>
              </div>
            </div>

            <div className="pt-4 border-t border-surface-200 dark:border-surface-800 flex items-center gap-2">
              <button
                onClick={() => {
                  setScheduleModal(inspectCandidate);
                  setInspectCandidate(null);
                }}
                className="btn-primary flex-1 py-2.5 text-xs"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Schedule Interview</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const payload = {
                    name: inspectCandidate.name,
                    email: inspectCandidate.email,
                    role: inspectCandidate.role,
                    stage: inspectCandidate.stage,
                    score: inspectCandidate.score,
                    location: inspectCandidate.location,
                    applied: inspectCandidate.applied,
                    breakdown: inspectCandidate.breakdown,
                    notes: inspectCandidate.notes,
                    exportedAt: new Date().toISOString(),
                  };
                  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement('a');
                  link.href = url;
                  link.download = `${(inspectCandidate.name || 'candidate').toLowerCase().replace(/[^a-z0-9]+/g, '_')}_dossier.json`;
                  link.click();
                  URL.revokeObjectURL(url);
                  toast.success(`Downloaded dossier for ${inspectCandidate.name}`);
                }}
                className="btn-secondary p-2.5 rounded-md"
                title="Download Dossier JSON"
              >
                <Download className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Schedule Interview Modal */}
      {scheduleModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-[var(--surface-card)] rounded-lg p-6 w-full max-w-md shadow-erp-elevated border border-[var(--border-color)] space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-[var(--text-primary)]">Schedule Live Interview</h3>
                <p className="text-xs text-[var(--text-muted)]">For {scheduleModal.name} ({scheduleModal.role})</p>
              </div>
              <button
                onClick={() => setScheduleModal(null)}
                className="p-1 rounded-lg hover:bg-[var(--glass-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleScheduleSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">Interview Format</label>
                <select
                  value={scheduleForm.type}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, type: e.target.value })}
                  className="input-field !px-3 !py-2 !text-xs"
                >
                  <option>1-on-1 Technical Mock</option>
                  <option>Live Coding & Architecture</option>
                  <option>HR & Cultural Evaluation</option>
                  <option>Executive Final Round</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={scheduleForm.date}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, date: e.target.value })}
                    className="input-field !px-3 !py-2 !text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">Time</label>
                  <input
                    type="time"
                    required
                    value={scheduleForm.time}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, time: e.target.value })}
                    className="input-field !px-3 !py-2 !text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-surface-200 dark:border-surface-800">
                <button
                  type="button"
                  onClick={() => setScheduleModal(null)}
                  className="btn-ghost px-4 py-2 text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold btn-primary"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send Calendar Invitation</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

