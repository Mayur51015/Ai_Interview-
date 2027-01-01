import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import PageHeader from '../components/layout/PageHeader';
import Card, { CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import { Tabs, TabList, TabTrigger, TabContent } from '../components/ui/Tabs';
import LoadingSpinner from '../components/common/LoadingSpinner';
import { blueprintAPI, skillAPI, taxonomyAPI } from '../api';
import RoleFrameworkSelect from '../components/common/RoleFrameworkSelect';
import toast from 'react-hot-toast';
import {
  Briefcase,
  Sparkles,
  Play,
  Edit3,
  Save,
  Trash2,
  CheckCircle2,
  AlertCircle,
  FileText,
  Layers,
  Plus,
  RefreshCw,
} from 'lucide-react';

const listToMultiline = (arr) => (Array.isArray(arr) ? arr.join('\n') : '');
const multilineToList = (str) =>
  String(str || '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

const normalizeRoleFramework = (r) => {
  if (!r || typeof r !== 'object') return null;
  const title = String(r.title || r.role || r.name || '').trim();
  const roleId = String(r.role_id || r.id || r.slug || title).trim();
  if (!title || !roleId) return null;
  return {
    roleId,
    title,
    category: String(r.jobFamilyName || r.category || r.seniority || '').trim(),
    track: String(r.track || '').trim(),
    description: String(r.description || '').trim(),
    skills: Array.isArray(r.skills)
      ? r.skills
      : Array.isArray(r.requiredSkills)
        ? r.requiredSkills
        : [],
  };
};

async function fetchCanonicalRoleFrameworks() {
  let rawRoles = [];
  let taxonomyFailed = false;

  try {
    const taxRes = await taxonomyAPI.getRoles();
    rawRoles = taxRes?.data?.data?.roles || taxRes?.data?.data || [];
  } catch {
    taxonomyFailed = true;
  }

  if (!Array.isArray(rawRoles) || rawRoles.length === 0) {
    try {
      const skillRes = await skillAPI.getRoles();
      const fallbackRaw = skillRes?.data?.data?.roles || skillRes?.data?.data || [];
      if (Array.isArray(fallbackRaw) && fallbackRaw.length > 0) {
        rawRoles = fallbackRaw;
        taxonomyFailed = false;
      }
    } catch {
      if (taxonomyFailed) {
        throw new Error('Unable to load role frameworks. Please try again.');
      }
    }
  }

  if (taxonomyFailed && (!Array.isArray(rawRoles) || rawRoles.length === 0)) {
    throw new Error('Unable to load role frameworks. Please try again.');
  }

  const deduped = new Map();
  (Array.isArray(rawRoles) ? rawRoles : []).forEach((item) => {
    const norm = normalizeRoleFramework(item);
    if (norm && !deduped.has(norm.roleId)) {
      deduped.set(norm.roleId, norm);
    }
  });
  return Array.from(deduped.values());
}

export default function JobBlueprintPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [activeTab, setActiveTab] = useState(
    location.state?.jobDescriptionText ? 'create' : 'workspace'
  );
  const [sourceMode, setSourceMode] = useState('pasted_jd');
  const [loading, setLoading] = useState(true);
  const [extracting, setExtracting] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const [roles, setRoles] = useState([]);
  const [rolesLoading, setRolesLoading] = useState(true);
  const [rolesError, setRolesError] = useState(null);
  const [recommendations, setRecommendations] = useState([]);
  const [blueprints, setBlueprints] = useState([]);
  const [selectedBlueprint, setSelectedBlueprint] = useState(null);

  const [jdForm, setJdForm] = useState({
    targetRole: location.state?.targetRole || '',
    companyName: '',
    jobDescriptionText: location.state?.jobDescriptionText || '',
    roleId: '',
  });

  const [isEditing, setIsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(null);

  const loadData = useCallback(async (selectId = null) => {
    try {
      const bpRes = await blueprintAPI.list({ limit: 30 });
      const list = bpRes?.data?.data?.blueprints || [];
      setBlueprints(list);
      const idToOpen = selectId || (list.length > 0 ? list[0]._id : null);
      if (idToOpen) {
        const detailRes = await blueprintAPI.getById(idToOpen);
        setSelectedBlueprint(detailRes.data?.data?.blueprint || null);
      } else {
        setSelectedBlueprint(null);
      }
    } catch {
      // Non-fatal refresh
    } finally {
      setLoading(false);
    }
  }, []);

  const handleRetryRoles = useCallback(async () => {
    setRolesLoading(true);
    setRolesError(null);
    try {
      const list = await fetchCanonicalRoleFrameworks();
      setRoles(list);
    } catch (err) {
      setRolesError(err.message || 'Unable to load role frameworks. Please try again.');
      setRoles([]);
    } finally {
      setRolesLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    blueprintAPI
      .list({ limit: 30 })
      .then(async (bpRes) => {
        if (!mounted) return;
        const list = bpRes?.data?.data?.blueprints || [];
        setBlueprints(list);
        if (list.length > 0) {
          try {
            const detailRes = await blueprintAPI.getById(list[0]._id);
            if (mounted) setSelectedBlueprint(detailRes.data?.data?.blueprint || null);
          } catch {
            // Non-fatal detail load
          }
        } else {
          setActiveTab('create');
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoading(false);
      });

    fetchCanonicalRoleFrameworks()
      .then((list) => {
        if (!mounted) return;
        setRoles(list);
        setRolesError(null);
      })
      .catch((err) => {
        if (!mounted) return;
        setRolesError(err.message || 'Unable to load role frameworks. Please try again.');
        setRoles([]);
      })
      .finally(() => {
        if (mounted) setRolesLoading(false);
      });

    taxonomyAPI
      .getRecommendations({})
      .then((recRes) => {
        if (!mounted) return;
        const recObj = recRes?.data?.data?.recommendations;
        if (recObj && Array.isArray(recObj.roles)) {
          setRecommendations(recObj.roles);
        } else if (recObj?.recommendedRoles && Array.isArray(recObj.recommendedRoles)) {
          setRecommendations(recObj.recommendedRoles);
        }
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, []);

  const handleOpenBlueprint = async (id) => {
    setIsEditing(false);
    try {
      const res = await blueprintAPI.getById(id);
      setSelectedBlueprint(res.data?.data?.blueprint || null);
      setActiveTab('workspace');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not load blueprint');
    }
  };

  const handleExtract = async (e) => {
    e.preventDefault();
    if (sourceMode === 'pasted_jd' && jdForm.jobDescriptionText.trim().length < 30) {
      toast.error('Please paste at least 30 characters of a job description.');
      return;
    }
    if (sourceMode === 'role_recommendation' && !jdForm.roleId && !jdForm.targetRole) {
      toast.error('Please select a target role recommendation.');
      return;
    }

    setExtracting(true);
    try {
      const payload = {
        sourceType: sourceMode,
        targetRole: jdForm.targetRole.trim(),
        companyName: jdForm.companyName.trim(),
        jobDescriptionText: jdForm.jobDescriptionText.trim(),
        roleId: jdForm.roleId,
      };
      const res = await blueprintAPI.extract(payload);
      const created = res.data?.data?.blueprint;
      setSelectedBlueprint(created);
      setIsEditing(false);
      setActiveTab('workspace');
      toast.success('Role preparation blueprint extracted and saved');
      loadData(created._id);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to extract preparation blueprint');
    } finally {
      setExtracting(false);
    }
  };

  const beginEdit = () => {
    if (!selectedBlueprint) return;
    setEditDraft({
      title: selectedBlueprint.title || '',
      targetRole: selectedBlueprint.targetRole || '',
      companyName: selectedBlueprint.companyName || '',
      responsibilitiesText: listToMultiline(selectedBlueprint.responsibilities),
      requiredSkillsText: listToMultiline(selectedBlueprint.requiredTechnicalSkills),
      preferredSkillsText: listToMultiline(selectedBlueprint.preferredSkills),
      toolsText: listToMultiline(selectedBlueprint.tools),
      techCompText: listToMultiline(selectedBlueprint.technicalCompetencies),
      behavCompText: listToMultiline(selectedBlueprint.behavioralCompetencies),
      commReqText: listToMultiline(selectedBlueprint.communicationRequirements),
      userNotes: selectedBlueprint.userNotes || '',
      recommendedQuestions: (selectedBlueprint.recommendedQuestions || []).map((q) => ({ ...q })),
    });
    setIsEditing(true);
  };

  const handleSaveEdit = async () => {
    if (!selectedBlueprint || !editDraft) return;
    setSavingEdit(true);
    try {
      const payload = {
        title: editDraft.title,
        targetRole: editDraft.targetRole,
        companyName: editDraft.companyName,
        responsibilities: multilineToList(editDraft.responsibilitiesText),
        requiredTechnicalSkills: multilineToList(editDraft.requiredSkillsText),
        preferredSkills: multilineToList(editDraft.preferredSkillsText),
        tools: multilineToList(editDraft.toolsText),
        technicalCompetencies: multilineToList(editDraft.techCompText),
        behavioralCompetencies: multilineToList(editDraft.behavCompText),
        communicationRequirements: multilineToList(editDraft.commReqText),
        userNotes: editDraft.userNotes,
        recommendedQuestions: editDraft.recommendedQuestions,
      };
      const res = await blueprintAPI.update(selectedBlueprint._id, payload);
      setSelectedBlueprint(res.data?.data?.blueprint || null);
      setIsEditing(false);
      toast.success('Preparation blueprint changes saved');
      loadData(selectedBlueprint._id);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update blueprint');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteBlueprint = async (id) => {
    try {
      await blueprintAPI.delete(id);
      toast.success('Blueprint deleted');
      loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete blueprint');
    }
  };

  const handleLaunchInterview = (bp) => {
    if (!bp) return;
    navigate(`/interview?blueprintId=${bp._id}`, {
      state: {
        blueprintId: bp._id,
        blueprintTitle: bp.title,
        role: bp.targetRole,
      },
    });
  };

  if (loading && blueprints.length === 0 && roles.length === 0) {
    return <LoadingSpinner size="lg" text="Loading Job Blueprint & Role Preparation..." />;
  }

  return (
    <div className="page-container space-y-6 pb-12">
      <PageHeader
        title="Job Description to Interview Blueprint"
        subtitle="Extract structured technical, behavioral, and communication competencies from real job descriptions or role frameworks, edit your plan, and launch targeted practice."
        breadcrumbs={[{ label: 'Career Intelligence' }, { label: 'Job Blueprints' }]}
        actions={
          <Button
            size="sm"
            variant="primary"
            icon={Plus}
            onClick={() => setActiveTab('create')}
          >
            New Blueprint
          </Button>
        }
      />

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabList>
          <TabTrigger value="create">
            <Sparkles className="w-4 h-4" />
            <span>Extract from JD / Role Framework</span>
          </TabTrigger>
          <TabTrigger value="workspace">
            <Layers className="w-4 h-4" />
            <span>Saved Blueprints &amp; History ({blueprints.length})</span>
          </TabTrigger>
        </TabList>

        {/* ── TAB 1: EXTRACT FROM JD OR ROLE RECOMMENDATION ── */}
        <TabContent value="create">
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <Card>
                <CardHeader>
                  <CardTitle>Generate Role Preparation Blueprint</CardTitle>
                  <CardDescription>
                    Requirements are strictly extracted from your supplied Job Description or canonical Role Framework without inventing unverified claims.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex gap-2 mb-5">
                    <Button
                      type="button"
                      size="sm"
                      variant={sourceMode === 'pasted_jd' ? 'primary' : 'outline'}
                      onClick={() => setSourceMode('pasted_jd')}
                    >
                      Paste Job Description
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={sourceMode === 'role_recommendation' ? 'primary' : 'outline'}
                      onClick={() => setSourceMode('role_recommendation')}
                    >
                      Select Role Framework
                    </Button>
                  </div>

                  <form onSubmit={handleExtract} className="space-y-4">
                    {sourceMode === 'pasted_jd' ? (
                      <>
                        <div className="grid sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">
                              Target Role Title (Optional)
                            </label>
                            <input
                              type="text"
                              value={jdForm.targetRole}
                              onChange={(e) => setJdForm((p) => ({ ...p, targetRole: e.target.value }))}
                              placeholder="e.g., Full Stack Developer"
                              className="input-field"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">
                              Company / Team (Optional)
                            </label>
                            <input
                              type="text"
                              value={jdForm.companyName}
                              onChange={(e) => setJdForm((p) => ({ ...p, companyName: e.target.value }))}
                              placeholder="e.g., Acme FinTech"
                              className="input-field"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">
                            Paste Job Description Text <span className="text-red-500">*</span>
                          </label>
                          <textarea
                            rows={9}
                            value={jdForm.jobDescriptionText}
                            onChange={(e) => setJdForm((p) => ({ ...p, jobDescriptionText: e.target.value }))}
                            placeholder="Paste complete job responsibilities, required technical skills, preferred qualifications, tools, and collaboration expectations..."
                            className="input-field resize-y"
                            required
                          />
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <label
                            htmlFor="canonical-role-framework-trigger"
                            className="block text-xs font-semibold text-[var(--text-primary)] mb-1.5"
                          >
                            Select Canonical Role Framework <span className="text-red-500">*</span>
                          </label>
                          <RoleFrameworkSelect
                            roles={roles}
                            value={jdForm.roleId || jdForm.targetRole}
                            loading={rolesLoading}
                            error={rolesError}
                            disabled={extracting}
                            onRetry={handleRetryRoles}
                            onChange={(selected) =>
                              setJdForm((p) => ({
                                ...p,
                                roleId: selected?.roleId || '',
                                targetRole: selected?.title || '',
                              }))
                            }
                          />

                          {(() => {
                            const selectedFramework = roles.find(
                              (r) =>
                                r.roleId === jdForm.roleId ||
                                (jdForm.targetRole && r.title === jdForm.targetRole)
                            );
                            if (!selectedFramework) return null;
                            return (
                              <div className="mt-2.5 p-3 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-color)] text-xs space-y-1.5">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <span className="font-semibold text-[var(--text-primary)]">
                                    {selectedFramework.title}
                                  </span>
                                  {selectedFramework.track && (
                                    <Badge variant="primary">
                                      {selectedFramework.track === 'NON_TECHNICAL' ? 'Non-Technical Track' : 'Technical Track'}
                                    </Badge>
                                  )}
                                </div>
                                {selectedFramework.description && (
                                  <p className="text-[var(--text-secondary)] leading-relaxed">
                                    {selectedFramework.description}
                                  </p>
                                )}
                                {selectedFramework.skills?.length > 0 && (
                                  <div className="flex flex-wrap gap-1 pt-0.5">
                                    {selectedFramework.skills.slice(0, 8).map((s) => (
                                      <Badge key={s} variant="neutral">{s}</Badge>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">
                            Additional Notes / Emphasis (Optional)
                          </label>
                          <textarea
                            rows={4}
                            value={jdForm.jobDescriptionText}
                            onChange={(e) => setJdForm((p) => ({ ...p, jobDescriptionText: e.target.value }))}
                            placeholder="Optionally add team-specific focus areas or interview constraints..."
                            className="input-field resize-y"
                          />
                        </div>
                      </>
                    )}

                    <div className="flex justify-end pt-2">
                      <Button
                        type="submit"
                        loading={extracting}
                        disabled={
                          extracting ||
                          (sourceMode === 'role_recommendation' &&
                            (rolesLoading || Boolean(rolesError) || (!jdForm.roleId && !jdForm.targetRole)))
                        }
                        icon={Sparkles}
                      >
                        Extract &amp; Save Interview Blueprint
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            </div>

            {/* Canonical Quick-Select Frameworks Sidebar */}
            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle>Canonical Role Frameworks</CardTitle>
                  <CardDescription>
                    Quickly load an established technical or non-technical role framework into your blueprint generator.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5 text-xs">
                  {rolesLoading ? (
                    <p className="text-[var(--text-muted)]">Loading available role frameworks...</p>
                  ) : rolesError ? (
                    <div className="space-y-2 text-red-600 dark:text-red-400">
                      <p>Unable to load role frameworks. Please try again.</p>
                      <Button size="sm" variant="outline" onClick={handleRetryRoles} icon={RefreshCw}>
                        Retry
                      </Button>
                    </div>
                  ) : recommendations.length === 0 && roles.length === 0 ? (
                    <p className="text-[var(--text-muted)]">
                      No role frameworks are currently available.
                    </p>
                  ) : (
                    (recommendations.length > 0
                      ? recommendations.map((r) => normalizeRoleFramework(r)).filter(Boolean)
                      : roles
                    )
                      .slice(0, 5)
                      .map((framework) => (
                        <div
                          key={framework.roleId}
                          className="p-3 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[var(--text-primary)]">{framework.title}</span>
                            {framework.category && (
                              <Badge variant="neutral">{framework.category}</Badge>
                            )}
                          </div>
                          {framework.skills?.length > 0 && (
                            <p className="text-[11px] text-[var(--text-muted)] truncate">
                              {framework.skills.slice(0, 4).join(', ')}
                            </p>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            className="w-full"
                            onClick={() => {
                              setSourceMode('role_recommendation');
                              setJdForm((p) => ({
                                ...p,
                                roleId: framework.roleId,
                                targetRole: framework.title,
                              }));
                            }}
                          >
                            Select Framework
                          </Button>
                        </div>
                      ))
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </TabContent>

        {/* ── TAB 2: SAVED BLUEPRINTS, EDITABLE COMPETENCY MATRIX & QUESTIONS ── */}
        <TabContent value="workspace">
          <div className="grid lg:grid-cols-4 gap-6">
            {/* JD & Blueprint History List */}
            <div className="lg:col-span-1 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">Saved JD History</h3>
                <Button size="sm" variant="ghost" onClick={() => loadData(selectedBlueprint?._id)} icon={RefreshCw}>
                  Sync
                </Button>
              </div>
              {blueprints.length === 0 ? (
                <Card>
                  <CardContent className="py-6 text-center text-xs text-[var(--text-muted)] space-y-2">
                    <Briefcase className="w-7 h-7 mx-auto text-[var(--text-muted)]" />
                    <p>No blueprints saved yet.</p>
                    <Button size="sm" variant="outline" onClick={() => setActiveTab('create')}>
                      Extract First Blueprint
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                blueprints.map((bp) => (
                  <Card
                    key={bp._id}
                    className={`cursor-pointer transition-colors ${
                      selectedBlueprint?._id === bp._id ? 'border-[var(--accent-primary)]' : ''
                    }`}
                    onClick={() => handleOpenBlueprint(bp._id)}
                  >
                    <CardContent className="p-3.5 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--text-primary)] line-clamp-2">
                          {bp.title}
                        </span>
                        <Badge variant={bp.sourceType === 'role_recommendation' ? 'info' : 'neutral'}>
                          {bp.sourceType === 'role_recommendation' ? 'Role' : 'JD'}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {bp.targetRole} · {bp.recommendedQuestions?.length || 0} Qs
                      </p>
                      {bp.applicationId && (
                        <Link
                          to={`/applications/${bp.applicationId}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-block text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
                        >
                          View Linked Application →
                        </Link>
                      )}
                      <div className="flex items-center justify-between pt-1">
                        {bp.resumeAlignmentSnapshot?.matchPercentage !== null &&
                        bp.resumeAlignmentSnapshot?.matchPercentage !== undefined ? (
                          <span className="text-[11px] font-medium text-[var(--accent-primary)]">
                            Resume Match: {bp.resumeAlignmentSnapshot.matchPercentage}%
                          </span>
                        ) : (
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {new Date(bp.createdAt).toLocaleDateString()}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteBlueprint(bp._id);
                          }}
                          className="text-[var(--text-muted)] hover:text-red-500 p-1"
                          aria-label="Delete blueprint"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </div>

            {/* Selected Blueprint Inspector / Editor */}
            <div className="lg:col-span-3">
              {!selectedBlueprint ? (
                <Card>
                  <CardContent className="py-12 text-center space-y-3">
                    <FileText className="w-9 h-9 text-[var(--text-muted)] mx-auto" />
                    <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                      Select or Extract a Role Preparation Blueprint
                    </h4>
                    <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
                      View extracted competencies, compare against your Resume &amp; Skill Gaps, customize focus areas, and launch a targeted Adaptive AI Interview.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-5">
                  <Card>
                    <CardHeader>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <CardTitle>{selectedBlueprint.title}</CardTitle>
                            <Badge variant="primary">{selectedBlueprint.targetRole}</Badge>
                            {selectedBlueprint.companyName && (
                              <Badge variant="neutral">{selectedBlueprint.companyName}</Badge>
                            )}
                          </div>
                          <CardDescription>{selectedBlueprint.sourceBasis}</CardDescription>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {isEditing ? (
                            <>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setIsEditing(false)}
                              >
                                Cancel
                              </Button>
                              <Button
                                size="sm"
                                variant="primary"
                                loading={savingEdit}
                                onClick={handleSaveEdit}
                                icon={Save}
                              >
                                Save Changes
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={beginEdit}
                                icon={Edit3}
                              >
                                Edit Blueprint
                              </Button>
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() => handleLaunchInterview(selectedBlueprint)}
                                icon={Play}
                              >
                                Start Adaptive Interview
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-5 text-xs">
                      {/* Connected Resume & Skill Gap Snapshot */}
                      <div className="grid sm:grid-cols-2 gap-4">
                        <div className="p-3.5 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold uppercase text-[var(--text-muted)]">
                              Resume Alignment Snapshot
                            </span>
                            {selectedBlueprint.resumeAlignmentSnapshot?.matchPercentage !== null &&
                              selectedBlueprint.resumeAlignmentSnapshot?.matchPercentage !== undefined && (
                                <Badge variant="primary">
                                  {selectedBlueprint.resumeAlignmentSnapshot.matchPercentage}% Matched
                                </Badge>
                              )}
                          </div>
                          <p className="text-[var(--text-secondary)]">
                            {selectedBlueprint.resumeAlignmentSnapshot?.summary}
                          </p>
                          {selectedBlueprint.resumeAlignmentSnapshot?.missingSkills?.length > 0 && (
                            <p className="text-[11px] text-amber-700 dark:text-amber-300">
                              Gaps to practice: {selectedBlueprint.resumeAlignmentSnapshot.missingSkills.slice(0, 6).join(', ')}
                            </p>
                          )}
                          <Link to="/resume" className="text-[11px] font-semibold text-[var(--accent-primary)] hover:underline inline-block pt-0.5">
                            Open Resume AI Analyzer →
                          </Link>
                        </div>

                        <div className="p-3.5 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold uppercase text-[var(--text-muted)]">
                              Linked Practice History
                            </span>
                            <Badge variant="neutral">
                              {selectedBlueprint.linkedInterviewIds?.length || 0} Sessions Run
                            </Badge>
                          </div>
                          <p className="text-[var(--text-secondary)]">
                            Launch mocks directly from this blueprint so Gemini prioritizes every extracted competency and tool.
                          </p>
                          <Link to="/reports" className="text-[11px] font-semibold text-[var(--accent-primary)] hover:underline inline-block pt-0.5">
                            Review Performance Reports →
                          </Link>
                        </div>
                      </div>

                      {isEditing && editDraft ? (
                        /* Editable Blueprint Mode */
                        <div className="space-y-4 border-t border-[var(--border-color)] pt-4">
                          <div className="grid sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block font-semibold mb-1">Blueprint Title</label>
                              <input
                                type="text"
                                value={editDraft.title}
                                onChange={(e) => setEditDraft((d) => ({ ...d, title: e.target.value }))}
                                className="input-field"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold mb-1">Target Role</label>
                              <input
                                type="text"
                                value={editDraft.targetRole}
                                onChange={(e) => setEditDraft((d) => ({ ...d, targetRole: e.target.value }))}
                                className="input-field"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold mb-1">Company</label>
                              <input
                                type="text"
                                value={editDraft.companyName}
                                onChange={(e) => setEditDraft((d) => ({ ...d, companyName: e.target.value }))}
                                className="input-field"
                              />
                            </div>
                          </div>

                          <div className="grid sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block font-semibold mb-1">Required Technical Skills (1 per line)</label>
                              <textarea
                                rows={4}
                                value={editDraft.requiredSkillsText}
                                onChange={(e) => setEditDraft((d) => ({ ...d, requiredSkillsText: e.target.value }))}
                                className="input-field"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold mb-1">Preferred Skills &amp; Tools (1 per line)</label>
                              <textarea
                                rows={4}
                                value={editDraft.toolsText}
                                onChange={(e) => setEditDraft((d) => ({ ...d, toolsText: e.target.value }))}
                                className="input-field"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold mb-1">Technical Competencies (1 per line)</label>
                              <textarea
                                rows={4}
                                value={editDraft.techCompText}
                                onChange={(e) => setEditDraft((d) => ({ ...d, techCompText: e.target.value }))}
                                className="input-field"
                              />
                            </div>
                            <div>
                              <label className="block font-semibold mb-1">Behavioral &amp; Communication Competencies</label>
                              <textarea
                                rows={4}
                                value={editDraft.behavCompText}
                                onChange={(e) => setEditDraft((d) => ({ ...d, behavCompText: e.target.value }))}
                                className="input-field"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block font-semibold mb-1">Personal Study Notes</label>
                            <textarea
                              rows={3}
                              value={editDraft.userNotes}
                              onChange={(e) => setEditDraft((d) => ({ ...d, userNotes: e.target.value }))}
                              placeholder="Add your personal revision reminders..."
                              className="input-field"
                            />
                          </div>
                        </div>
                      ) : (
                        /* Structured Read View */
                        <>
                          <div className="grid sm:grid-cols-2 gap-4">
                            <div className="space-y-2">
                              <h4 className="font-semibold text-[var(--text-primary)] uppercase text-[11px]">
                                Required Technical Skills ({selectedBlueprint.requiredTechnicalSkills?.length || 0})
                              </h4>
                              <div className="flex flex-wrap gap-1.5">
                                {(selectedBlueprint.requiredTechnicalSkills || []).map((s, idx) => (
                                  <Badge key={idx} variant="primary">{s}</Badge>
                                ))}
                                {(selectedBlueprint.requiredTechnicalSkills || []).length === 0 && (
                                  <span className="text-[var(--text-muted)]">None explicitly specified in source.</span>
                                )}
                              </div>
                            </div>

                            <div className="space-y-2">
                              <h4 className="font-semibold text-[var(--text-primary)] uppercase text-[11px]">
                                Tools &amp; Preferred Stack
                              </h4>
                              <div className="flex flex-wrap gap-1.5">
                                {[...(selectedBlueprint.tools || []), ...(selectedBlueprint.preferredSkills || [])].map(
                                  (t, idx) => (
                                    <Badge key={idx} variant="neutral">{t}</Badge>
                                  )
                                )}
                                {(selectedBlueprint.tools || []).length === 0 &&
                                  (selectedBlueprint.preferredSkills || []).length === 0 && (
                                    <span className="text-[var(--text-muted)]">None explicitly listed in source.</span>
                                  )}
                              </div>
                            </div>
                          </div>

                          <div className="grid sm:grid-cols-3 gap-4 border-t border-[var(--border-color)] pt-4">
                            <div>
                              <h4 className="font-semibold text-[var(--text-primary)] uppercase text-[11px] mb-2">
                                Technical Competencies
                              </h4>
                              <ul className="space-y-1 text-[var(--text-secondary)]">
                                {(selectedBlueprint.technicalCompetencies || []).map((c, idx) => (
                                  <li key={idx} className="flex items-start gap-1.5">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
                                    <span>{c}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                            <div>
                              <h4 className="font-semibold text-[var(--text-primary)] uppercase text-[11px] mb-2">
                                Behavioral Competencies
                              </h4>
                              <ul className="space-y-1 text-[var(--text-secondary)]">
                                {(selectedBlueprint.behavioralCompetencies || []).map((c, idx) => (
                                  <li key={idx} className="flex items-start gap-1.5">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-sky-500 mt-0.5 shrink-0" />
                                    <span>{c}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                            <div>
                              <h4 className="font-semibold text-[var(--text-primary)] uppercase text-[11px] mb-2">
                                Communication Requirements
                              </h4>
                              <ul className="space-y-1 text-[var(--text-secondary)]">
                                {(selectedBlueprint.communicationRequirements || []).map((c, idx) => (
                                  <li key={idx} className="flex items-start gap-1.5">
                                    <AlertCircle className="w-3.5 h-3.5 text-[var(--accent-primary)] mt-0.5 shrink-0" />
                                    <span>{c}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>

                          {(selectedBlueprint.responsibilities || []).length > 0 && (
                            <div className="border-t border-[var(--border-color)] pt-4">
                              <h4 className="font-semibold text-[var(--text-primary)] uppercase text-[11px] mb-2">
                                Role Responsibilities Extracted
                              </h4>
                              <ul className="list-disc list-inside space-y-1 text-[var(--text-secondary)]">
                                {selectedBlueprint.responsibilities.map((r, idx) => (
                                  <li key={idx}>{r}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {/* Competency-Mapped Recommended Questions */}
                          <div className="border-t border-[var(--border-color)] pt-4 space-y-3">
                            <h4 className="font-semibold text-[var(--text-primary)] uppercase text-[11px]">
                              Competency-Mapped Practice Questions ({selectedBlueprint.recommendedQuestions?.length || 0})
                            </h4>
                            <div className="space-y-2.5">
                              {(selectedBlueprint.recommendedQuestions || []).map((rq, idx) => (
                                <div
                                  key={rq.questionId || idx}
                                  className="p-3.5 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] space-y-1.5"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <Badge variant="primary">Competency: {rq.competency}</Badge>
                                      <Badge variant="neutral">{rq.category}</Badge>
                                      <Badge variant="warning">{rq.difficulty}</Badge>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        navigate(`/interview?blueprintId=${selectedBlueprint._id}`, {
                                          state: {
                                            blueprintId: selectedBlueprint._id,
                                            blueprintTitle: selectedBlueprint.title,
                                            role: selectedBlueprint.targetRole,
                                            customQuestion: rq.questionText,
                                          },
                                        })
                                      }
                                      className="text-[11px] font-semibold text-[var(--accent-primary)] hover:underline"
                                    >
                                      Practice This Question →
                                    </button>
                                  </div>
                                  <p className="text-sm font-medium text-[var(--text-primary)]">
                                    {rq.questionText}
                                  </p>
                                  {rq.rationale && (
                                    <p className="text-[11px] text-[var(--text-muted)]">
                                      Measures: {rq.rationale}
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        </>
                      )}
                    </CardContent>
                  </Card>
                </div>
              )}
            </div>
          </div>
        </TabContent>
      </Tabs>
    </div>
  );
}
