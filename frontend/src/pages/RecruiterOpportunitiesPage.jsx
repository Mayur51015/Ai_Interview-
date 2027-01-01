import { useState, useEffect, useCallback } from 'react';
import { opportunitiesAPI } from '../api';
import PageHeader from '../components/layout/PageHeader';
import Card, { CardContent } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import toast from 'react-hot-toast';
import { Plus, Users, Edit3, Archive, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';

const EMPTY_FORM = {
  title: '',
  companyName: '',
  opportunityType: 'job',
  location: '',
  workMode: 'remote',
  experienceLevel: 'fresher',
  minExperienceYears: '',
  maxExperienceYears: '',
  requiredSkillsText: '',
  preferredSkillsText: '',
  eligibleDegreesText: '',
  eligibleGraduationYearsText: '',
  compensationRawText: '',
  applicationDeadline: '',
  description: '',
  status: 'active',
};

export default function RecruiterOpportunitiesPage() {
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  const [applicantsModal, setApplicantsModal] = useState({ open: false, loading: false, title: '', list: [] });

  const loadListings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await opportunitiesAPI.listRecruiterListings();
      setListings(res.data?.data?.listings || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load recruiter opportunity postings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadListings();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadListings]);

  const openCreateModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEditModal = (item) => {
    setEditingId(item._id);
    setForm({
      title: item.title || '',
      companyName: item.companyName || '',
      opportunityType: item.opportunityType || 'job',
      location: item.location || '',
      workMode: item.workMode || 'remote',
      experienceLevel: item.experienceLevel || 'fresher',
      minExperienceYears: item.minExperienceYears ?? '',
      maxExperienceYears: item.maxExperienceYears ?? '',
      requiredSkillsText: (item.requiredSkills || []).join(', '),
      preferredSkillsText: (item.preferredSkills || []).join(', '),
      eligibleDegreesText: (item.eligibleDegrees || []).join(', '),
      eligibleGraduationYearsText: (item.eligibleGraduationYears || []).join(', '),
      compensationRawText: item.compensation?.rawText || '',
      applicationDeadline: item.applicationDeadline ? String(item.applicationDeadline).slice(0, 10) : '',
      description: item.description || '',
      status: item.status === 'draft' ? 'draft' : 'active',
    });
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    const splitCsv = (s) =>
      String(s || '')
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
    try {
      const payload = {
        title: form.title,
        companyName: form.companyName || undefined,
        opportunityType: form.opportunityType,
        location: form.location || 'Unspecified',
        workMode: form.workMode,
        experienceLevel: form.experienceLevel,
        minExperienceYears: form.minExperienceYears !== '' ? Number(form.minExperienceYears) : null,
        maxExperienceYears: form.maxExperienceYears !== '' ? Number(form.maxExperienceYears) : null,
        requiredSkills: splitCsv(form.requiredSkillsText),
        preferredSkills: splitCsv(form.preferredSkillsText),
        eligibleDegrees: splitCsv(form.eligibleDegreesText),
        eligibleGraduationYears: splitCsv(form.eligibleGraduationYearsText)
          .map(Number)
          .filter(Number.isInteger),
        compensation: form.compensationRawText ? { rawText: form.compensationRawText } : undefined,
        applicationDeadline: form.applicationDeadline || null,
        description: form.description,
        status: form.status,
      };
      if (editingId) {
        await opportunitiesAPI.updateRecruiterListing(editingId, payload);
        toast.success('Internal opportunity updated.');
      } else {
        await opportunitiesAPI.createRecruiterListing(payload);
        toast.success('Internal opportunity published to MaVi Opportunity Hub!');
      }
      setFormOpen(false);
      await loadListings();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save listing.');
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (item) => {
    const nextStatus = item.status === 'active' ? 'closed' : 'active';
    try {
      await opportunitiesAPI.updateRecruiterListingStatus(item._id, nextStatus);
      toast.success(`Opportunity marked ${nextStatus}.`);
      await loadListings();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Status update failed.');
    }
  };

  const viewApplicants = async (item) => {
    setApplicantsModal({ open: true, loading: true, title: item.title, list: [] });
    try {
      const res = await opportunitiesAPI.getRecruiterListingApplicants(item._id);
      setApplicantsModal({
        open: true,
        loading: false,
        title: item.title,
        list: res.data?.data?.applicants || [],
      });
    } catch (err) {
      setApplicantsModal({ open: false, loading: false, title: '', list: [] });
      toast.error(err.response?.data?.message || 'Unable to retrieve applicants.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Recruiter Opportunity Postings"
        subtitle="Publish verified internal jobs and internships for MaVi candidates and track applicant interest."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" icon={RefreshCw} onClick={loadListings} loading={loading}>
              Refresh
            </Button>
            <Button variant="primary" size="sm" icon={Plus} onClick={openCreateModal}>
              Publish Opportunity
            </Button>
          </div>
        }
      />

      {error ? (
        <Card>
          <CardContent className="p-6 text-center space-y-2">
            <AlertCircle className="w-7 h-7 text-amber-500 mx-auto" />
            <p className="text-xs font-medium text-[var(--text-primary)]">{error}</p>
          </CardContent>
        </Card>
      ) : listings.length === 0 && !loading ? (
        <Card>
          <CardContent className="p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-[var(--text-primary)]">No internal opportunities posted yet</p>
            <p className="text-xs text-[var(--text-secondary)]">
              Create an internal job or internship posting so matched candidates can apply directly through MaVi.
            </p>
            <Button variant="primary" size="sm" icon={Plus} onClick={openCreateModal}>
              Create First Posting
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {listings.map((item) => (
            <Card key={item._id}>
              <CardContent className="p-5 space-y-3 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <Badge variant={item.status === 'active' ? 'success' : 'neutral'} size="sm">
                        {item.status.toUpperCase()}
                      </Badge>
                      <Badge variant="primary" size="sm">
                        {item.opportunityType}
                      </Badge>
                    </div>
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">{item.title}</h3>
                    <p className="text-[var(--text-secondary)]">
                      {item.companyName} · {item.location} ({item.workMode})
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-base font-bold text-[var(--accent-primary)]">{item.applicantCount || 0}</span>
                    <p className="text-[11px] text-[var(--text-muted)]">Applicants</p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(item.requiredSkills || []).slice(0, 5).map((s) => (
                    <Badge key={s} variant="neutral" size="sm">
                      {s}
                    </Badge>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[var(--border-color)] gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5">
                    <Button variant="outline" size="sm" icon={Users} onClick={() => viewApplicants(item)}>
                      Applicants ({item.applicantCount || 0})
                    </Button>
                    <Button variant="ghost" size="sm" icon={Edit3} onClick={() => openEditModal(item)}>
                      Edit
                    </Button>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={item.status === 'active' ? Archive : CheckCircle2}
                    onClick={() => toggleStatus(item)}
                  >
                    {item.status === 'active' ? 'Close Listing' : 'Reopen'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? 'Edit Internal Opportunity' : 'Publish Internal Opportunity'}
        size="2xl"
      >
        <form onSubmit={handleSave} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Role Title *</label>
              <input
                required
                minLength={2}
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g., Full Stack Engineer Intern"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Company Name</label>
              <input
                value={form.companyName}
                onChange={(e) => setForm((p) => ({ ...p, companyName: e.target.value }))}
                placeholder="Defaults to your verified company"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Opportunity Type</label>
              <select
                value={form.opportunityType}
                onChange={(e) => setForm((p) => ({ ...p, opportunityType: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              >
                <option value="job">Job</option>
                <option value="internship">Internship</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Work Mode</label>
              <select
                value={form.workMode}
                onChange={(e) => setForm((p) => ({ ...p, workMode: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              >
                <option value="remote">Remote</option>
                <option value="hybrid">Hybrid</option>
                <option value="onsite">On-Site</option>
                <option value="flexible">Flexible</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Location</label>
              <input
                value={form.location}
                onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                placeholder="e.g., Bengaluru / Remote"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Experience Level</label>
              <select
                value={form.experienceLevel}
                onChange={(e) => setForm((p) => ({ ...p, experienceLevel: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              >
                <option value="fresher">Fresher / Student</option>
                <option value="entry">Entry-Level</option>
                <option value="junior">Junior</option>
                <option value="mid">Mid-Level</option>
                <option value="senior">Senior</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Required Skills (comma-separated)</label>
              <input
                value={form.requiredSkillsText}
                onChange={(e) => setForm((p) => ({ ...p, requiredSkillsText: e.target.value }))}
                placeholder="React, Node.js, MongoDB"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Eligible Degrees (comma-separated)</label>
              <input
                value={form.eligibleDegreesText}
                onChange={(e) => setForm((p) => ({ ...p, eligibleDegreesText: e.target.value }))}
                placeholder="B.Tech, MCA, Computer Science"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Compensation / Stipend (optional, leave empty if undisclosed)</label>
              <input
                value={form.compensationRawText}
                onChange={(e) => setForm((p) => ({ ...p, compensationRawText: e.target.value }))}
                placeholder="e.g., INR 25,000 / month"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Application Deadline (optional)</label>
              <input
                type="date"
                value={form.applicationDeadline}
                onChange={(e) => setForm((p) => ({ ...p, applicationDeadline: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium mb-1">Role Description & Responsibilities * (min 20 chars)</label>
            <textarea
              required
              minLength={20}
              rows={4}
              value={form.description}
              onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit" loading={saving}>
              {editingId ? 'Save Changes' : 'Publish Posting'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Applicants Modal */}
      <Modal
        isOpen={applicantsModal.open}
        onClose={() => setApplicantsModal((p) => ({ ...p, open: false }))}
        title={`Applicants — ${applicantsModal.title}`}
        size="lg"
      >
        {applicantsModal.loading ? (
          <p className="py-6 text-center text-xs text-[var(--text-secondary)]">Loading applicants...</p>
        ) : applicantsModal.list.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--text-secondary)]">No candidate applications yet.</p>
        ) : (
          <div className="space-y-2 text-xs">
            {applicantsModal.list.map((app) => (
              <div
                key={app._id}
                className="p-3 rounded-lg border border-[var(--border-color)] flex items-center justify-between gap-3"
              >
                <div>
                  <p className="font-semibold text-[var(--text-primary)]">{app.candidateName}</p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Applied {new Date(app.applicationDate).toLocaleDateString()}
                    {app.resumeVersionLabel ? ` · Resume: ${app.resumeVersionLabel}` : ''}
                  </p>
                </div>
                <Badge variant="primary" size="sm">
                  {app.status}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
