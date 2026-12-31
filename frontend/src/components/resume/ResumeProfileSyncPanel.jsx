import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  Shield,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Edit3,
  Plus,
  Briefcase,
  GraduationCap,
  FolderGit2,
  Award,
  Globe,
  Compass,
  Link2,
  ArrowRight,
  RefreshCw,
  FileCheck2,
  Ban,
} from 'lucide-react';
import { resumeAPI } from '../../api';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../ui/Card';
import Button from '../ui/Button';
import Badge from '../ui/Badge';
import LoadingSpinner from '../common/LoadingSpinner';

const STATUS_BADGE = {
  NEW: { variant: 'success', label: 'New' },
  CONFLICT: { variant: 'warning', label: 'Conflict' },
  EXISTING_MANUAL: { variant: 'primary', label: 'Manual Preserved' },
  UNCERTAIN: { variant: 'warning', label: 'Needs Review' },
  DUPLICATE: { variant: 'neutral', label: 'Already on Profile' },
};

const SKILL_CATEGORY_LABELS = {
  technical: 'Technical Skills',
  programmingLanguages: 'Programming Languages',
  frameworks: 'Frameworks & Libraries',
  tools: 'Tools, Databases & Cloud',
  soft: 'Soft Skills',
};

function initializeDecisionsFromPreview(previewData) {
  const diff = previewData?.diff || {};

  const workExp = {};
  (diff.workExperience || []).forEach((item) => {
    workExp[item.tempId] = {
      decision: item.defaultDecision || 'approve',
      isEditing: false,
      hasEdited: false,
      edited: {
        title: item.extracted?.title || '',
        company: item.extracted?.company || '',
        startDate: item.extracted?.startDate || '',
        endDate: item.extracted?.endDate || '',
        duration: item.extracted?.duration || '',
        responsibilitiesText: (item.extracted?.responsibilities || []).join('\n'),
      },
    };
  });

  const projects = {};
  (diff.projects || []).forEach((item) => {
    projects[item.tempId] = {
      decision: item.defaultDecision || 'approve',
      isEditing: false,
      hasEdited: false,
      edited: {
        title: item.extracted?.title || '',
        description: item.extracted?.description || '',
        technologiesText: (item.extracted?.technologies || []).join(', '),
        link: item.extracted?.link || '',
      },
    };
  });

  const education = {};
  (diff.education || []).forEach((item) => {
    education[item.tempId] = {
      decision: item.defaultDecision || 'approve',
      isEditing: false,
      hasEdited: false,
      edited: {
        degree: item.extracted?.degree || '',
        institution: item.extracted?.institution || '',
        graduationYear: item.extracted?.graduationYear ? String(item.extracted.graduationYear) : (item.extracted?.year || ''),
        gpaOrScore: item.extracted?.gpaOrScore || '',
      },
    };
  });

  const certifications = {};
  (diff.certifications || []).forEach((item) => {
    certifications[item.tempId] = {
      decision: item.defaultDecision || 'approve',
      isEditing: false,
      hasEdited: false,
      edited: {
        name: item.extracted?.name || '',
        issuer: item.extracted?.issuer || '',
        year: item.extracted?.year ? String(item.extracted.year) : '',
        credentialUrl: item.extracted?.credentialUrl || '',
      },
    };
  });

  const socialLinks = {};
  Object.entries(diff.socialLinks || {}).forEach(([key, val]) => {
    socialLinks[key] = {
      decision: val.defaultDecision || 'keep_existing',
      url: val.extracted || '',
    };
  });

  return {
    summaryDecision: diff.summary?.defaultDecision || 'keep_existing',
    customSummaryText: diff.summary?.extracted || diff.summary?.existing || '',
    approvedSkills: (diff.skills?.newSkills || []).map((s) => s.name),
    customSkillInput: '',
    workExperience: workExp,
    projects,
    education,
    certifications,
    approvedAchievements: diff.achievements?.newItems || [],
    approvedLanguages: diff.spokenLanguages?.newItems || [],
    approvedDomains: diff.relevantDomains?.newItems || [],
    socialLinks,
  };
}

export default function ResumeProfileSyncPanel({ versionId = 'latest', onSynced }) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(null);
  const [formState, setFormState] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [syncResult, setSyncResult] = useState(null);
  const syncNonceRef = useRef(0);

  const loadPreview = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSyncResult(null);
    try {
      const res = await resumeAPI.previewProfileSync(versionId || 'latest');
      const data = res.data?.data;
      setPreview(data);
      setFormState(initializeDecisionsFromPreview(data));
      syncNonceRef.current += 1;
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to generate resume-to-profile synchronization preview.');
    } finally {
      setLoading(false);
    }
  }, [versionId]);

  useEffect(() => {
    let cancelled = false;
    resumeAPI
      .previewProfileSync(versionId || 'latest')
      .then((res) => {
        if (cancelled) return;
        const data = res.data?.data;
        setPreview(data);
        setFormState(initializeDecisionsFromPreview(data));
        setError(null);
        setSyncResult(null);
        syncNonceRef.current += 1;
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err.response?.data?.message || 'Unable to generate resume-to-profile synchronization preview.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [versionId]);

  const toggleStringSelection = (fieldKey, value) => {
    setFormState((prev) => {
      const current = prev[fieldKey] || [];
      const exists = current.some((item) => item.toLowerCase() === value.toLowerCase());
      return {
        ...prev,
        [fieldKey]: exists
          ? current.filter((item) => item.toLowerCase() !== value.toLowerCase())
          : [...current, value],
      };
    });
  };

  const handleAddCustomSkill = () => {
    const raw = (formState?.customSkillInput || '').trim();
    if (!raw) return;
    setFormState((prev) => {
      const exists = prev.approvedSkills.some((s) => s.toLowerCase() === raw.toLowerCase());
      return {
        ...prev,
        approvedSkills: exists ? prev.approvedSkills : [...prev.approvedSkills, raw],
        customSkillInput: '',
      };
    });
  };

  const updateSectionDecision = (sectionKey, tempId, decision) => {
    setFormState((prev) => ({
      ...prev,
      [sectionKey]: {
        ...prev[sectionKey],
        [tempId]: {
          ...prev[sectionKey][tempId],
          decision,
        },
      },
    }));
  };

  const toggleSectionEdit = (sectionKey, tempId) => {
    setFormState((prev) => ({
      ...prev,
      [sectionKey]: {
        ...prev[sectionKey],
        [tempId]: {
          ...prev[sectionKey][tempId],
          isEditing: !prev[sectionKey][tempId].isEditing,
        },
      },
    }));
  };

  const updateSectionEditedField = (sectionKey, tempId, field, value) => {
    setFormState((prev) => ({
      ...prev,
      [sectionKey]: {
        ...prev[sectionKey],
        [tempId]: {
          ...prev[sectionKey][tempId],
          hasEdited: true,
          decision:
            prev[sectionKey][tempId].decision === 'reject' ||
            prev[sectionKey][tempId].decision === 'keep_existing'
              ? 'apply_extracted'
              : prev[sectionKey][tempId].decision,
          edited: {
            ...prev[sectionKey][tempId].edited,
            [field]: value,
          },
        },
      },
    }));
  };

  const handleConfirmSync = async () => {
    if (!preview || !formState) return;
    setSubmitting(true);
    try {
      const diff = preview.diff;
      const allNewSkillNames = (diff.skills?.newSkills || []).map((s) => s.name);
      const approvedSkillLower = new Set((formState.approvedSkills || []).map((s) => s.toLowerCase()));
      const rejectedSkills = allNewSkillNames.filter((name) => !approvedSkillLower.has(name.toLowerCase()));

      const buildItemSelection = (items, mapFn) =>
        (items || []).map((item) => {
          const entry = formState[mapFn.sectionKey]?.[item.tempId];
          const base = {
            tempId: item.tempId,
            decision: entry?.decision || item.defaultDecision,
          };
          if (entry?.hasEdited) {
            base.edited = mapFn.transform(entry.edited);
          }
          return base;
        });

      const payload = {
        idempotencyKey: `ui_${preview.versionId}_${syncNonceRef.current}`,
        summary: {
          decision: formState.summaryDecision,
          ...(formState.summaryDecision === 'custom' ? { text: formState.customSummaryText } : {}),
        },
        skills: {
          approved: formState.approvedSkills,
          rejected: rejectedSkills,
        },
        workExperience: buildItemSelection(diff.workExperience, {
          sectionKey: 'workExperience',
          transform: (ed) => ({
            title: ed.title,
            company: ed.company,
            startDate: ed.startDate,
            endDate: ed.endDate,
            duration: ed.duration || [ed.startDate, ed.endDate].filter(Boolean).join(' - '),
            responsibilities: ed.responsibilitiesText
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean),
          }),
        }),
        projects: buildItemSelection(diff.projects, {
          sectionKey: 'projects',
          transform: (ed) => ({
            title: ed.title,
            description: ed.description,
            technologies: ed.technologiesText
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            link: ed.link,
          }),
        }),
        education: buildItemSelection(diff.education, {
          sectionKey: 'education',
          transform: (ed) => ({
            degree: ed.degree,
            institution: ed.institution,
            year: ed.graduationYear,
            graduationYear: /^\d{4}$/.test(ed.graduationYear.trim())
              ? Number(ed.graduationYear.trim())
              : undefined,
            gpaOrScore: ed.gpaOrScore,
          }),
        }),
        certifications: buildItemSelection(diff.certifications, {
          sectionKey: 'certifications',
          transform: (ed) => ({
            name: ed.name,
            issuer: ed.issuer,
            year: ed.year,
            credentialUrl: ed.credentialUrl,
          }),
        }),
        achievements: { approved: formState.approvedAchievements },
        spokenLanguages: { approved: formState.approvedLanguages },
        relevantDomains: { approved: formState.approvedDomains },
        socialLinks: formState.socialLinks,
      };

      const res = await resumeAPI.confirmProfileSync(preview.versionId, payload);
      const data = res.data?.data;
      setSyncResult(data);
      if (data?.syncStatus?.mysqlSynced === false) {
        toast.success('Saved to Profile (MongoDB); relational sync queued for retry.');
      } else {
        toast.success('Profile updated from resume successfully!');
      }
      if (typeof onSynced === 'function') {
        onSynced(data);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save resume synchronization.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="py-12">
          <LoadingSpinner size="lg" text="Comparing extracted resume sections with your current profile..." />
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="border-red-200 dark:border-red-800">
        <CardContent className="p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-surface-900 dark:text-white">
                Sync Preview Unavailable
              </h3>
              <p className="text-xs text-surface-600 dark:text-surface-400 mt-1">{error}</p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={loadPreview} className="gap-1.5">
            <RefreshCw className="w-4 h-4" /> Retry Preview
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (syncResult) {
    const s = syncResult.appliedSummary || {};
    return (
      <Card className="border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20">
        <CardContent className="p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center flex-shrink-0">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-bold text-surface-900 dark:text-white">
                  Profile Synchronized with Resume v{syncResult.versionNumber}
                </h3>
                {syncResult.isDuplicate && (
                  <Badge variant="neutral" size="sm">Idempotent Replay</Badge>
                )}
              </div>
              <p className="text-xs text-surface-600 dark:text-surface-400 mt-1">
                Confirmed changes have been merged with provenance tracking. Manually entered records and protected identity fields remain intact.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl glass-surface-strong">
              <p className="text-[11px] uppercase tracking-wider text-surface-500 font-semibold">Skills Added</p>
              <p className="text-xl font-bold text-surface-900 dark:text-white mt-0.5">{s.skillsAdded || 0}</p>
            </div>
            <div className="p-3 rounded-xl glass-surface-strong">
              <p className="text-[11px] uppercase tracking-wider text-surface-500 font-semibold">Experience / Proj</p>
              <p className="text-xl font-bold text-surface-900 dark:text-white mt-0.5">
                {(s.workExperienceAdded || 0) + (s.workExperienceUpdated || 0) + (s.projectsAdded || 0) + (s.projectsUpdated || 0)}
              </p>
            </div>
            <div className="p-3 rounded-xl glass-surface-strong">
              <p className="text-[11px] uppercase tracking-wider text-surface-500 font-semibold">Edu / Certs / More</p>
              <p className="text-xl font-bold text-surface-900 dark:text-white mt-0.5">
                {(s.educationAdded || 0) + (s.educationUpdated || 0) + (s.certificationsAdded || 0) + (s.achievementsAdded || 0) + (s.languagesAdded || 0) + (s.domainsAdded || 0)}
              </p>
            </div>
            <div className="p-3 rounded-xl glass-surface-strong">
              <p className="text-[11px] uppercase tracking-wider text-surface-500 font-semibold">Duplicates Skipped</p>
              <p className="text-xl font-bold text-surface-900 dark:text-white mt-0.5">{s.skippedDuplicates || 0}</p>
            </div>
          </div>

          {syncResult.syncStatus?.mysqlSynced === false && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>
                Your MongoDB profile was updated cleanly, and the secondary MySQL summary sync flagged an automatic retry due to transient connectivity.
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button onClick={() => navigate('/profile')} className="gap-1.5">
              View Updated Profile <ArrowRight className="w-4 h-4" />
            </Button>
            <Button variant="secondary" onClick={loadPreview} className="gap-1.5">
              <RefreshCw className="w-4 h-4" /> Review Diff Again
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!preview || !formState) return null;

  const { diff, counts, protectedFields, uncertainFields = [] } = preview;

  return (
    <div className="space-y-6">
      {/* Protection & Summary Banner */}
      <Card className="erp-card">
        <CardContent className="p-5 sm:p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--accent-primary)]" />
                <h2 className="erp-section-title">
                  Review Resume v{preview.versionNumber} Before Syncing to Profile
                </h2>
                <Badge variant={preview.syncStatus === 'SYNCED' ? 'success' : 'primary'} size="sm">
                  {preview.syncStatus}
                </Badge>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Approve, edit, or skip detected items. Existing manually maintained fields stay preserved unless you choose to replace them.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              <span className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 font-medium">
                {counts.newItems} New
              </span>
              <span className="px-2.5 py-1 rounded bg-[var(--bg-subtle)] text-[var(--text-secondary)] border border-[var(--border-color)] font-medium">
                {counts.duplicatesDetected} Duplicates
              </span>
              {counts.conflictsDetected > 0 && (
                <span className="px-2.5 py-1 rounded bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800 font-medium">
                  {counts.conflictsDetected} Conflicts
                </span>
              )}
              {counts.uncertainItems > 0 && (
                <span className="px-2.5 py-1 rounded bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800 font-medium">
                  {counts.uncertainItems} Uncertain
                </span>
              )}
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-color)] flex items-start gap-2.5">
            <Shield className="w-4 h-4 text-[var(--accent-primary)] flex-shrink-0 mt-0.5" />
            <div className="text-xs text-[var(--text-secondary)] space-y-1">
              <p className="font-semibold text-[var(--text-primary)]">
                Strictly Protected Profile Fields (Never Modified from Resume)
              </p>
              <p>
                <strong>Full Name, Email, Phone Number, Location</strong> are excluded from extraction and synchronization.{' '}
                Your Career Track (<strong>{protectedFields?.preservedTaxonomyFields?.careerTrack || 'UNSPECIFIED'}</strong>),{' '}
                Experience Level (<strong>{protectedFields?.preservedTaxonomyFields?.experienceLevel || 'UNSPECIFIED'}</strong>), and Target Role also remain preserved.
              </p>
            </div>
          </div>

          {(preview.isPartial || uncertainFields.length > 0) && (
            <div className="p-3.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 dark:text-amber-200 space-y-1">
                <p className="font-semibold">
                  {preview.isPartial
                    ? 'Partial extraction completed — review flagged items carefully before applying.'
                    : 'Some extracted fields are marked uncertain — please verify details below.'}
                </p>
                {uncertainFields.length > 0 && (
                  <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                    {uncertainFields.slice(0, 6).map((u, idx) => (
                      <li key={idx}>
                        {u.reason
                          ? `${u.field}${u.value ? ` (${u.value})` : ''}: ${u.reason}`
                          : (u.message || `${u.field}: needs manual verification`)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 1. Professional Summary */}
      {(diff.summary?.extracted || diff.summary?.existing) && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileCheck2 className="w-4 h-4 text-primary-600" />
                  Professional Summary
                </CardTitle>
                <CardDescription>
                  Compare extracted summary against your existing profile bio.
                </CardDescription>
              </div>
              <Badge
                variant={
                  diff.summary.hasConflict
                    ? 'warning'
                    : diff.summary.action === 'ADD'
                      ? 'success'
                      : 'neutral'
                }
                size="sm"
              >
                {diff.summary.action === 'CONFLICT'
                  ? 'Differs from Manual Bio'
                  : diff.summary.action}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-xl glass-surface-subtle">
                <p className="text-[11px] font-bold uppercase tracking-wider text-surface-500 mb-1">
                  Current Profile ({diff.summary.existingSource || 'none'})
                </p>
                <p className="text-xs text-surface-700 dark:text-surface-300 leading-relaxed">
                  {diff.summary.existing || 'No summary currently set.'}
                </p>
              </div>
              <div className="p-3.5 rounded-xl glass-surface-subtle border-[var(--glass-border-strong)]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-primary)] mb-1">
                  Extracted from Resume
                </p>
                <p className="text-xs text-surface-700 dark:text-surface-300 leading-relaxed">
                  {diff.summary.extracted || 'No summary extracted from resume.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {diff.summary.existing && (
                <button
                  type="button"
                  onClick={() => setFormState((p) => ({ ...p, summaryDecision: 'keep_existing' }))}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                    formState.summaryDecision === 'keep_existing'
                      ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-transparent'
                      : 'glass-surface-subtle text-[var(--text-secondary)]'
                  }`}
                >
                  Keep Existing
                </button>
              )}
              {diff.summary.extracted && (
                <button
                  type="button"
                  onClick={() => setFormState((p) => ({ ...p, summaryDecision: 'apply_extracted' }))}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition ${
                    formState.summaryDecision === 'apply_extracted'
                      ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-transparent'
                      : 'glass-surface-subtle text-[var(--text-secondary)]'
                  }`}
                >
                  Use Extracted Summary
                </button>
              )}
              <button
                type="button"
                onClick={() => setFormState((p) => ({ ...p, summaryDecision: 'custom' }))}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition inline-flex items-center gap-1 ${
                  formState.summaryDecision === 'custom'
                    ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-transparent'
                    : 'glass-surface-subtle text-[var(--text-secondary)]'
                }`}
              >
                <Edit3 className="w-3 h-3" /> Edit Custom
              </button>
            </div>

            {formState.summaryDecision === 'custom' && (
              <textarea
                rows={3}
                value={formState.customSummaryText}
                onChange={(e) => setFormState((p) => ({ ...p, customSummaryText: e.target.value }))}
                className="input-field !py-2 !text-xs"
                placeholder="Write a tailored professional summary..."
              />
            )}
          </CardContent>
        </Card>
      )}

      {/* 2. Categorized Skills & Deduplication */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Skills, Languages, Frameworks & Tools</CardTitle>
          <CardDescription>
            Normalized and deduplicated against your existing skills. Click any detected skill to include or exclude it.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {Object.entries(diff.skills?.byCategory || {}).map(([catKey, bucket]) => {
            if (!bucket.newItems?.length && !bucket.duplicateItems?.length) return null;
            return (
              <div key={catKey} className="space-y-1.5">
                <p className="text-xs font-semibold text-surface-700 dark:text-surface-300">
                  {SKILL_CATEGORY_LABELS[catKey] || catKey}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {bucket.newItems.map((sk) => {
                    const selected = formState.approvedSkills.some(
                      (s) => s.toLowerCase() === sk.name.toLowerCase()
                    );
                    return (
                      <button
                        key={`new_${catKey}_${sk.name}`}
                        type="button"
                        onClick={() => toggleStringSelection('approvedSkills', sk.name)}
                        className={`px-2.5 py-1 rounded-full text-xs font-medium border transition inline-flex items-center gap-1 ${
                          selected
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-700'
                            : 'bg-[var(--glass-surface)] text-[var(--text-muted)] border-[var(--glass-border)] line-through'
                        }`}
                      >
                        {selected ? <Plus className="w-3 h-3" /> : <Ban className="w-3 h-3" />}
                        {sk.name}
                      </button>
                    );
                  })}
                  {bucket.duplicateItems.map((dup) => (
                    <span
                      key={`dup_${catKey}_${dup.name}`}
                      title={`Already on profile as ${dup.existingName}`}
                      className="px-2.5 py-1 rounded-full text-xs bg-[var(--glass-surface)] text-[var(--text-muted)] border border-[var(--glass-border)] inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3 h-3 text-surface-400" />
                      {dup.name} (existing)
                    </span>
                  ))}
                </div>
              </div>
            );
          })}

          <div className="flex items-center gap-2 pt-2">
            <input
              type="text"
              value={formState.customSkillInput}
              onChange={(e) => setFormState((p) => ({ ...p, customSkillInput: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustomSkill();
                }
              }}
              placeholder="Add another verified skill (e.g. GraphQL, Leadership)..."
              className="flex-1 max-w-xs input-field !py-1.5 !text-xs"
            />
            <Button variant="secondary" size="sm" onClick={handleAddCustomSkill} className="gap-1">
              <Plus className="w-3.5 h-3.5" /> Add
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* 3. Work Experience Review */}
      {diff.workExperience?.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Briefcase className="w-4 h-4 text-primary-600" />
              Work Experience ({diff.workExperience.length})
            </CardTitle>
            <CardDescription>
              Verify job titles, companies, dates, and responsibilities. Conflicts with manually saved entries default to Keep Existing.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {diff.workExperience.map((item) => {
              const sel = formState.workExperience[item.tempId] || {};
              const badge = STATUS_BADGE[item.status] || STATUS_BADGE.NEW;
              return (
                <div
                  key={item.tempId}
                  className="p-4 rounded-xl glass-surface-strong space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-surface-900 dark:text-white">
                          {sel.edited?.title || item.extracted.title}
                        </span>
                        <span className="text-xs font-medium text-primary-600">
                          @ {sel.edited?.company || item.extracted.company}
                        </span>
                        <Badge variant={badge.variant} size="sm">{badge.label}</Badge>
                      </div>
                      <p className="text-xs text-surface-500 mt-0.5">
                        {sel.edited?.duration || item.extracted.duration || [item.extracted.startDate, item.extracted.endDate].filter(Boolean).join(' - ') || 'Dates unspecified'}
                      </p>
                      {item.existing && (
                        <div className="mt-2 p-2.5 rounded-lg glass-surface-subtle text-[11px] text-[var(--text-secondary)]">
                          <span className="font-semibold text-surface-800 dark:text-surface-100">Existing on profile ({item.existingSource || 'manual'}):</span>{' '}
                          {item.existing.title} @ {item.existing.company} ({item.existing.duration || 'dates unspecified'})
                        </div>
                      )}
                      {Array.isArray(item.extracted?.responsibilities) && item.extracted.responsibilities.length > 0 && (
                        <ul className="mt-1.5 list-disc list-inside text-[11px] text-surface-600 dark:text-surface-400 space-y-0.5">
                          {item.extracted.responsibilities.slice(0, 3).map((r, rIdx) => (
                            <li key={rIdx}>{r}</li>
                          ))}
                        </ul>
                      )}
                      {item.uncertainReason && (
                        <p className="text-xs text-amber-700 dark:text-amber-300 mt-1 flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                          {item.uncertainReason}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {item.existing && (
                        <Button
                          size="sm"
                          variant={sel.decision === 'keep_existing' ? 'primary' : 'outline'}
                          onClick={() => updateSectionDecision('workExperience', item.tempId, 'keep_existing')}
                        >
                          Keep Existing
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant={sel.decision === 'approve' || sel.decision === 'apply_extracted' ? 'primary' : 'outline'}
                        onClick={() =>
                          updateSectionDecision(
                            'workExperience',
                            item.tempId,
                            item.existing ? 'apply_extracted' : 'approve'
                          )
                        }
                      >
                        {item.existing ? 'Use Resume Version' : 'Include'}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => toggleSectionEdit('workExperience', item.tempId)}
                        className="gap-1"
                      >
                        <Edit3 className="w-3 h-3" /> {sel.isEditing ? 'Done' : 'Edit'}
                      </Button>
                      <Button
                        size="sm"
                        variant={sel.decision === 'reject' ? 'danger' : 'ghost'}
                        onClick={() => updateSectionDecision('workExperience', item.tempId, 'reject')}
                      >
                        Skip
                      </Button>
                    </div>
                  </div>

                  {sel.isEditing && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--glass-border)]">
                      <input
                        type="text"
                        value={sel.edited?.title || ''}
                        onChange={(e) => updateSectionEditedField('workExperience', item.tempId, 'title', e.target.value)}
                        placeholder="Job Title"
                        className="input-field !w-auto !px-2.5 !py-1.5 !text-xs"
                      />
                      <input
                        type="text"
                        value={sel.edited?.company || ''}
                        onChange={(e) => updateSectionEditedField('workExperience', item.tempId, 'company', e.target.value)}
                        placeholder="Company Name"
                        className="input-field !w-auto !px-2.5 !py-1.5 !text-xs"
                      />
                      <input
                        type="text"
                        value={sel.edited?.startDate || ''}
                        onChange={(e) => updateSectionEditedField('workExperience', item.tempId, 'startDate', e.target.value)}
                        placeholder="Start Date (e.g. Jan 2022)"
                        className="input-field !w-auto !px-2.5 !py-1.5 !text-xs"
                      />
                      <input
                        type="text"
                        value={sel.edited?.endDate || ''}
                        onChange={(e) => updateSectionEditedField('workExperience', item.tempId, 'endDate', e.target.value)}
                        placeholder="End Date (e.g. Present)"
                        className="input-field !w-auto !px-2.5 !py-1.5 !text-xs"
                      />
                      <textarea
                        rows={2}
                        value={sel.edited?.responsibilitiesText || ''}
                        onChange={(e) => updateSectionEditedField('workExperience', item.tempId, 'responsibilitiesText', e.target.value)}
                        placeholder="Key responsibilities (one per line)"
                        className="sm:col-span-2 input-field !px-2.5 !py-1.5 !text-xs"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* 4. Projects Review */}
      {diff.projects?.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FolderGit2 className="w-4 h-4 text-primary-600" />
              Projects ({diff.projects.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {diff.projects.map((item) => {
              const sel = formState.projects[item.tempId] || {};
              const badge = STATUS_BADGE[item.status] || STATUS_BADGE.NEW;
              return (
                <div
                  key={item.tempId}
                  className="p-4 rounded-xl glass-surface-subtle space-y-2.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-surface-900 dark:text-white">
                          {sel.edited?.title || item.extracted.title}
                        </span>
                        <Badge variant={badge.variant} size="sm">{badge.label}</Badge>
                      </div>
                      <p className="text-xs text-surface-600 dark:text-surface-400">
                        {sel.edited?.description || item.extracted.description || 'No description extracted.'}
                      </p>
                      {item.existing && (
                        <div className="p-2 rounded-lg glass-surface-subtle text-[11px] text-[var(--text-secondary)]">
                          <span className="font-semibold text-surface-800 dark:text-surface-100">Existing description ({item.existingSource || 'manual'}):</span>{' '}
                          {item.existing.description || 'None'}
                        </div>
                      )}
                      {item.uncertainReason && (
                        <p className="text-xs text-amber-700 dark:text-amber-300 flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5" /> {item.uncertainReason}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 flex-shrink-0">
                      {item.existing && (
                        <Button
                          size="sm"
                          variant={sel.decision === 'keep_existing' ? 'primary' : 'outline'}
                          onClick={() => updateSectionDecision('projects', item.tempId, 'keep_existing')}
                        >
                          Keep Existing
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant={sel.decision === 'approve' || sel.decision === 'apply_extracted' ? 'primary' : 'outline'}
                        onClick={() =>
                          updateSectionDecision('projects', item.tempId, item.existing ? 'apply_extracted' : 'approve')
                        }
                      >
                        {item.existing ? 'Replace' : 'Include'}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => toggleSectionEdit('projects', item.tempId)}
                      >
                        {sel.isEditing ? 'Done' : 'Edit'}
                      </Button>
                      <Button
                        size="sm"
                        variant={sel.decision === 'reject' ? 'danger' : 'ghost'}
                        onClick={() => updateSectionDecision('projects', item.tempId, 'reject')}
                      >
                        Skip
                      </Button>
                    </div>
                  </div>
                  {sel.isEditing && (
                    <div className="grid grid-cols-1 gap-2.5 pt-2 border-t border-[var(--glass-border)]">
                      <input
                        type="text"
                        value={sel.edited?.title || ''}
                        onChange={(e) => updateSectionEditedField('projects', item.tempId, 'title', e.target.value)}
                        placeholder="Project Title"
                        className="input-field !w-auto !px-2.5 !py-1.5 !text-xs"
                      />
                      <textarea
                        rows={2}
                        value={sel.edited?.description || ''}
                        onChange={(e) => updateSectionEditedField('projects', item.tempId, 'description', e.target.value)}
                        placeholder="Project Description"
                        className="input-field !w-auto !px-2.5 !py-1.5 !text-xs"
                      />
                      <input
                        type="text"
                        value={sel.edited?.technologiesText || ''}
                        onChange={(e) => updateSectionEditedField('projects', item.tempId, 'technologiesText', e.target.value)}
                        placeholder="Technologies (comma-separated)"
                        className="input-field !w-auto !px-2.5 !py-1.5 !text-xs"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* 5. Education & Certifications */}
      {(diff.education?.length > 0 || diff.certifications?.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {diff.education?.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <GraduationCap className="w-4 h-4 text-primary-600" />
                  Education ({diff.education.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {diff.education.map((item) => {
                  const sel = formState.education[item.tempId] || {};
                  const badge = STATUS_BADGE[item.status] || STATUS_BADGE.NEW;
                  return (
                    <div key={item.tempId} className="p-3.5 rounded-xl glass-surface-subtle space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-surface-900 dark:text-white">
                              {sel.edited?.degree || item.extracted.degree}
                            </span>
                            <Badge variant={badge.variant} size="sm">{badge.label}</Badge>
                          </div>
                          <p className="text-xs text-surface-600 dark:text-surface-400">
                            {sel.edited?.institution || item.extracted.institution} ·{' '}
                            {sel.edited?.graduationYear || item.extracted.graduationYear || item.extracted.year || 'Year missing'}
                          </p>
                          {item.existing && (
                            <p className="text-[11px] text-surface-500 mt-0.5">
                              Existing: {item.existing.degree} · {item.existing.graduationYear || item.existing.year || 'Year N/A'}
                            </p>
                          )}
                          {item.uncertainReason && (
                            <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5">{item.uncertainReason}</p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                          {item.existing && (
                            <Button
                              size="sm"
                              variant={sel.decision === 'keep_existing' ? 'primary' : 'outline'}
                              onClick={() => updateSectionDecision('education', item.tempId, 'keep_existing')}
                            >
                              Keep Existing
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant={sel.decision === 'approve' || sel.decision === 'apply_extracted' ? 'primary' : 'outline'}
                            onClick={() => updateSectionDecision('education', item.tempId, item.existing ? 'apply_extracted' : 'approve')}
                          >
                            {item.existing ? 'Replace' : 'Include'}
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => toggleSectionEdit('education', item.tempId)}>
                            {sel.isEditing ? 'Done' : 'Edit'}
                          </Button>
                          <Button
                            size="sm"
                            variant={sel.decision === 'reject' ? 'danger' : 'ghost'}
                            onClick={() => updateSectionDecision('education', item.tempId, 'reject')}
                          >
                            Skip
                          </Button>
                        </div>
                      </div>
                      {sel.isEditing && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[var(--glass-border)]">
                          <input
                            type="text"
                            value={sel.edited?.degree || ''}
                            onChange={(e) => updateSectionEditedField('education', item.tempId, 'degree', e.target.value)}
                            placeholder="Degree"
                            className="input-field !w-auto !px-2 !py-1 !text-xs"
                          />
                          <input
                            type="text"
                            value={sel.edited?.institution || ''}
                            onChange={(e) => updateSectionEditedField('education', item.tempId, 'institution', e.target.value)}
                            placeholder="Institution"
                            className="input-field !w-auto !px-2 !py-1 !text-xs"
                          />
                          <input
                            type="text"
                            value={sel.edited?.graduationYear || ''}
                            onChange={(e) => updateSectionEditedField('education', item.tempId, 'graduationYear', e.target.value)}
                            placeholder="Graduation Year (e.g. 2024)"
                            className="input-field !w-auto !px-2 !py-1 !text-xs"
                          />
                          <input
                            type="text"
                            value={sel.edited?.gpaOrScore || ''}
                            onChange={(e) => updateSectionEditedField('education', item.tempId, 'gpaOrScore', e.target.value)}
                            placeholder="GPA / Score (optional)"
                            className="input-field !w-auto !px-2 !py-1 !text-xs"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          )}

          {diff.certifications?.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Award className="w-4 h-4 text-primary-600" />
                  Certifications ({diff.certifications.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {diff.certifications.map((item) => {
                  const sel = formState.certifications[item.tempId] || {};
                  const badge = STATUS_BADGE[item.status] || STATUS_BADGE.NEW;
                  return (
                    <div key={item.tempId} className="p-3.5 rounded-xl glass-surface-subtle space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold text-surface-900 dark:text-white">
                              {sel.edited?.name || item.extracted.name}
                            </span>
                            <Badge variant={badge.variant} size="sm">{badge.label}</Badge>
                          </div>
                          <p className="text-xs text-surface-600 dark:text-surface-400">
                            {sel.edited?.issuer || item.extracted.issuer}
                            {(sel.edited?.year || item.extracted.year) ? ` · ${sel.edited?.year || item.extracted.year}` : ''}
                          </p>
                          {item.uncertainReason && (
                            <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5">{item.uncertainReason}</p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                          {item.existing && (
                            <Button
                              size="sm"
                              variant={sel.decision === 'keep_existing' ? 'primary' : 'outline'}
                              onClick={() => updateSectionDecision('certifications', item.tempId, 'keep_existing')}
                            >
                              Keep Existing
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant={sel.decision === 'approve' || sel.decision === 'apply_extracted' ? 'primary' : 'outline'}
                            onClick={() => updateSectionDecision('certifications', item.tempId, item.existing ? 'apply_extracted' : 'approve')}
                          >
                            {item.existing ? 'Replace' : 'Include'}
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => toggleSectionEdit('certifications', item.tempId)}>
                            {sel.isEditing ? 'Done' : 'Edit'}
                          </Button>
                          <Button
                            size="sm"
                            variant={sel.decision === 'reject' ? 'danger' : 'ghost'}
                            onClick={() => updateSectionDecision('certifications', item.tempId, 'reject')}
                          >
                            Skip
                          </Button>
                        </div>
                      </div>
                      {sel.isEditing && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[var(--glass-border)]">
                          <input
                            type="text"
                            value={sel.edited?.name || ''}
                            onChange={(e) => updateSectionEditedField('certifications', item.tempId, 'name', e.target.value)}
                            placeholder="Certification Name"
                            className="input-field !w-auto !px-2 !py-1 !text-xs"
                          />
                          <input
                            type="text"
                            value={sel.edited?.issuer || ''}
                            onChange={(e) => updateSectionEditedField('certifications', item.tempId, 'issuer', e.target.value)}
                            placeholder="Issuer"
                            className="input-field !w-auto !px-2 !py-1 !text-xs"
                          />
                          <input
                            type="text"
                            value={sel.edited?.year || ''}
                            onChange={(e) => updateSectionEditedField('certifications', item.tempId, 'year', e.target.value)}
                            placeholder="Year (e.g. 2024)"
                            className="input-field !w-auto !px-2 !py-1 !text-xs"
                          />
                          <input
                            type="text"
                            value={sel.edited?.credentialUrl || ''}
                            onChange={(e) => updateSectionEditedField('certifications', item.tempId, 'credentialUrl', e.target.value)}
                            placeholder="Credential URL (optional)"
                            className="input-field !w-auto !px-2 !py-1 !text-xs"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* 6. Achievements, Spoken Languages, Relevant Domains & Profile Links */}
      {(diff.achievements?.newItems?.length > 0 ||
        diff.spokenLanguages?.newItems?.length > 0 ||
        diff.relevantDomains?.newItems?.length > 0 ||
        Object.keys(diff.socialLinks || {}).length > 0) && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Achievements, Languages, Domains & Public Links</CardTitle>
            <CardDescription>
              Non-contact professional highlights extracted from your resume.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {diff.achievements?.newItems?.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-surface-700 flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-primary-600" /> Achievements
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {diff.achievements.newItems.map((ach) => {
                    const selected = formState.approvedAchievements.includes(ach);
                    return (
                      <button
                        key={ach}
                        type="button"
                        onClick={() => toggleStringSelection('approvedAchievements', ach)}
                        className={`px-2.5 py-1 rounded-lg text-xs border transition ${
                          selected
                            ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-transparent font-medium'
                            : 'bg-[var(--glass-surface)] text-[var(--text-muted)] border-[var(--glass-border)] line-through'
                        }`}
                      >
                        {ach}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {diff.spokenLanguages?.newItems?.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-[var(--text-primary)]" /> Spoken Languages
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {diff.spokenLanguages.newItems.map((lang) => {
                    const selected = formState.approvedLanguages.includes(lang);
                    return (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => toggleStringSelection('approvedLanguages', lang)}
                        className={`px-2.5 py-1 rounded-full text-xs border transition ${
                          selected
                            ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-transparent font-medium'
                            : 'bg-[var(--glass-surface)] text-[var(--text-muted)] border-[var(--glass-border)] line-through'
                        }`}
                      >
                        {lang}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {diff.relevantDomains?.newItems?.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-[var(--text-primary)]" /> Relevant Professional Domains
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {diff.relevantDomains.newItems.map((dom) => {
                    const selected = formState.approvedDomains.includes(dom);
                    return (
                      <button
                        key={dom}
                        type="button"
                        onClick={() => toggleStringSelection('approvedDomains', dom)}
                        className={`px-2.5 py-1 rounded-full text-xs border transition ${
                          selected
                            ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-transparent font-medium'
                            : 'bg-[var(--glass-surface)] text-[var(--text-muted)] border-[var(--glass-border)] line-through'
                        }`}
                      >
                        {dom}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {Object.keys(diff.socialLinks || {}).length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-surface-700 flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-primary-600" /> Portfolio / Developer Links
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {Object.entries(diff.socialLinks).map(([linkKey, info]) => {
                    const sel = formState.socialLinks[linkKey] || {};
                    const useExtracted = sel.decision === 'approve' || sel.decision === 'apply_extracted';
                    return (
                      <div key={linkKey} className="p-3 rounded-xl glass-surface-subtle text-xs space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold capitalize">{linkKey}</span>
                          <Badge variant={STATUS_BADGE[info.status]?.variant || 'neutral'} size="sm">
                            {info.status}
                          </Badge>
                        </div>
                        <p className="text-primary-600 truncate">{info.extracted}</p>
                        <button
                          type="button"
                          onClick={() =>
                            setFormState((p) => ({
                              ...p,
                              socialLinks: {
                                ...p.socialLinks,
                                [linkKey]: {
                                  ...p.socialLinks[linkKey],
                                  decision: useExtracted ? 'keep_existing' : 'apply_extracted',
                                },
                              },
                            }))
                          }
                          className={`w-full py-1 rounded-md border text-[11px] font-medium ${
                            useExtracted
                              ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-transparent'
                              : 'bg-[var(--glass-surface)] text-[var(--text-secondary)] border-[var(--glass-border)]'
                          }`}
                        >
                          {useExtracted ? 'Will Update Link' : 'Keep Existing Link'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Save Sticky Action Bar */}
      <div className="sticky bottom-4 z-10 p-4 rounded-lg bg-[var(--surface-card)] border border-[var(--border-color)] shadow-erp-elevated flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="text-xs text-surface-600 dark:text-surface-300">
          Ready to apply approved changes from <strong>Resume v{preview.versionNumber}</strong>. Existing manual records and personal contact fields are safe.
        </div>
        <div className="flex items-center gap-2.5">
          <Button variant="secondary" size="sm" onClick={loadPreview} disabled={submitting}>
            Reset Selection
          </Button>
          <Button
            size="sm"
            onClick={handleConfirmSync}
            disabled={submitting}
            className="gap-1.5"
          >
            {submitting ? 'Saving Changes...' : 'Confirm & Sync to Profile'}
            <CheckCircle2 className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
