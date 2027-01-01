import { useState, useEffect, useCallback } from 'react';
import { Link, useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { opportunitiesAPI } from '../api';
import PageHeader from '../components/layout/PageHeader';
import Card, { CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Bookmark,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Building2,
  MapPin,
  Clock,
  BookOpen,
  Compass,
  ShieldCheck,
  Briefcase,
  Trash2,
} from 'lucide-react';

const FACTOR_LABELS = {
  technicalSkills: 'Technical Skills Alignment (30%)',
  careerRole: 'Career Role Alignment (20%)',
  education: 'Educational Qualification (15%)',
  projectRelevance: 'Project Relevance (15%)',
  experience: 'Experience Alignment (10%)',
  location: 'Location & Work Mode Preference (5%)',
  employmentPreference: 'Employment Type Preference (5%)',
};

const PROOF_LABEL = {
  demonstrated: { label: 'Demonstrated', variant: 'success' },
  self_reported: { label: 'Self-Reported', variant: 'info' },
  ai_extracted: { label: 'AI-Extracted (Unconfirmed)', variant: 'warning' },
};

const ELIG_BADGE = {
  eligible: { label: 'Eligible', variant: 'success', Icon: CheckCircle2 },
  potentially_eligible_missing_info: {
    label: 'Potentially Eligible — Information Missing',
    variant: 'warning',
    Icon: AlertCircle,
  },
  not_eligible: { label: 'Not Eligible', variant: 'error', Icon: XCircle },
};

export default function OpportunityDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') || 'overview';

  const [activeTab, setActiveTab] = useState(initialTab);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState(null);

  const [applyOpen, setApplyOpen] = useState(false);
  const [applySubmitting, setApplySubmitting] = useState(false);
  const [applyNotes, setApplyNotes] = useState('');
  const [resumeLabel, setResumeLabel] = useState('');

  const [saveNotesOpen, setSaveNotesOpen] = useState(false);
  const [savedIntention, setSavedIntention] = useState('interested');
  const [savedNotes, setSavedNotes] = useState('');

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await opportunitiesAPI.getDetail(id);
      const data = res.data?.data;
      setDetail(data);
      if (data?.savedRecord) {
        setSavedIntention(data.savedRecord.intention || 'interested');
        setSavedNotes(data.savedRecord.notes || '');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load opportunity details.');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadDetail();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadDetail]);

  const handleSaveNotes = async (e) => {
    e.preventDefault();
    try {
      await opportunitiesAPI.save(id, { intention: savedIntention, notes: savedNotes });
      toast.success('Saved opportunity bookmark and notes updated.');
      setSaveNotesOpen(false);
      await loadDetail();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to save opportunity.');
    }
  };

  const handleInternalApply = async (trackExternalOnly = false) => {
    setApplySubmitting(true);
    try {
      const res = await opportunitiesAPI.apply(id, {
        notes: applyNotes,
        resumeVersionLabel: resumeLabel,
        trackExternalOnly,
      });
      const data = res.data?.data || {};
      if (data.alreadyApplied) {
        toast.success('This opportunity is already tracked in your Career Applications.');
      } else if (data.submittedOnMavi) {
        toast.success('Application submitted and recorded in Career Applications!');
      } else {
        toast.success('Opportunity added to your Career Application tracker.');
      }
      setApplyOpen(false);
      await loadDetail();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Application request failed.');
    } finally {
      setApplySubmitting(false);
    }
  };

  const handleDeletePrivate = async () => {
    try {
      await opportunitiesAPI.deleteManualExternalLink(id);
      toast.success('Private external opportunity deleted.');
      navigate('/opportunities');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to delete external listing.');
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 bg-[var(--surface-subtle)] rounded w-1/3 animate-pulse" />
        <Card>
          <CardContent className="p-6 h-48 animate-pulse" />
        </Card>
      </div>
    );
  }

  if (error || !detail?.opportunity) {
    return (
      <Card>
        <CardContent className="p-8 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
          <p className="text-sm font-medium text-[var(--text-primary)]">{error || 'Opportunity not found.'}</p>
          <Button variant="secondary" size="sm" onClick={() => navigate('/opportunities')}>
            Back to Opportunities
          </Button>
        </CardContent>
      </Card>
    );
  }

  const { opportunity: opp, match, isSaved, applicationRecord } = detail;
  const eligMeta = ELIG_BADGE[match?.eligibility?.status] || ELIG_BADGE.eligible;
  const EligIcon = eligMeta.Icon;

  const compText = opp.compensation?.rawText
    ? opp.compensation.rawText
    : opp.compensation?.minAmount !== null && opp.compensation?.minAmount !== undefined
    ? `${opp.compensation.currency || ''} ${opp.compensation.minAmount.toLocaleString()}${
        opp.compensation.maxAmount ? ` – ${opp.compensation.maxAmount.toLocaleString()}` : ''
      }${opp.compensation.period ? ` / ${opp.compensation.period}` : ''}`
    : 'Not disclosed by employer';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <Link
          to="/opportunities"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--accent-primary)]"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Opportunity Hub
        </Link>

        <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>
            Last verified:{' '}
            {opp.lastVerifiedAt ? new Date(opp.lastVerifiedAt).toLocaleDateString() : 'Verified on entry'}
          </span>
        </div>
      </div>

      <PageHeader
        title={opp.title}
        subtitle={`${opp.companyName} · ${opp.location || 'Unspecified'} (${opp.workMode || 'unspecified'})`}
        badge={
          <div className="flex items-center gap-1.5 flex-wrap">
            <Badge
              variant={
                opp.sourceCategory === 'internal'
                  ? 'primary'
                  : opp.dataOrigin === 'student_submitted'
                  ? 'warning'
                  : 'info'
              }
            >
              {opp.sourceCategory === 'internal'
                ? 'MaVi Internal Recruiter'
                : opp.dataOrigin === 'student_submitted'
                ? `Student-Submitted · Private (${opp.sourcePlatform || 'External'})`
                : `Provider Verified · ${opp.sourcePlatform || opp.sourceName}`}
            </Badge>
          </div>
        }
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            {opp.isPrivateUserSubmission && (
              <Button variant="outline" size="sm" icon={Trash2} onClick={handleDeletePrivate}>
                Delete Link
              </Button>
            )}
            <Button
              variant={isSaved ? 'secondary' : 'outline'}
              size="sm"
              icon={Bookmark}
              onClick={() => setSaveNotesOpen(true)}
            >
              {isSaved ? 'Saved & Notes' : 'Save Opportunity'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              icon={Compass}
              onClick={() => navigate('/blueprints')}
            >
              Prepare Interview
            </Button>
            <Button variant="primary" size="sm" onClick={() => setApplyOpen(true)}>
              {opp.sourceCategory === 'internal'
                ? applicationRecord
                  ? 'Application Submitted'
                  : 'Apply via MaVi'
                : 'Apply Now (External Source)'}
            </Button>
          </div>
        }
      />

      {/* Match & Separate Eligibility Summary Banner */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-[var(--text-secondary)]">Overall Profile Match</p>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-3xl font-bold text-[var(--accent-primary)] tabular-nums">
                {match?.overallScore ?? 0}%
              </span>
              <span className="text-xs text-[var(--text-muted)]">
                (Weighted across {Math.round((match?.availableWeightSum || 0) * 100)}% available signals)
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="md:col-span-2">
          <CardContent className="p-4 flex items-start justify-between gap-3 flex-wrap">
            <div className="space-y-1">
              <p className="text-xs text-[var(--text-secondary)]">Mandatory Eligibility Evaluation (Separate from Score)</p>
              <div className="flex items-center gap-2">
                <EligIcon className="w-4 h-4 shrink-0" />
                <Badge variant={eligMeta.variant}>{eligMeta.label}</Badge>
              </div>
              <p className="text-xs text-[var(--text-secondary)] pt-1">
                {match?.eligibility?.checks?.[0]?.message}
              </p>
            </div>
            {match?.eligibility?.status === 'potentially_eligible_missing_info' && (
              <Link to="/profile" className="text-xs font-medium text-[var(--accent-primary)] hover:underline">
                Update Profile Details →
              </Link>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex items-center gap-2 border-b border-[var(--border-color)]">
        {[
          { key: 'overview', label: 'Role Overview & Eligibility' },
          { key: 'matching', label: 'Transparent Match Explanation' },
          { key: 'skill-gap', label: 'Personalized Skill Gap Analysis' },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              setActiveTab(t.key);
              setSearchParams({ tab: t.key });
            }}
            className={`px-4 py-2.5 text-xs font-medium border-b-2 transition-colors ${
              activeTab === t.key
                ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Role Description & Qualifications</CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-5 text-xs leading-relaxed text-[var(--text-primary)]">
              <div className="whitespace-pre-line">{opp.description}</div>

              {opp.requiredSkills?.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-2">Required Skills</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {opp.requiredSkills.map((s) => (
                      <Badge key={s} variant="primary" size="sm">
                        {s}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {opp.preferredSkills?.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-2">Preferred Skills</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {opp.preferredSkills.map((s) => (
                      <Badge key={s} variant="neutral" size="sm">
                        {s}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {opp.requiredQualifications?.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-1.5">Qualifications & Requirements</h4>
                  <ul className="list-disc pl-5 space-y-1 text-[var(--text-secondary)]">
                    {opp.requiredQualifications.map((q, idx) => (
                      <li key={idx}>{q}</li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Opportunity Facts & Attribution</CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-2.5 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--text-muted)] flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5" /> Company
                  </span>
                  <span className="font-medium text-right">{opp.companyName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--text-muted)] flex items-center gap-1">
                    <Briefcase className="w-3.5 h-3.5" /> Type
                  </span>
                  <span className="font-medium capitalize">{opp.opportunityType}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--text-muted)] flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" /> Location
                  </span>
                  <span className="font-medium text-right">
                    {opp.location} ({opp.workMode})
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--text-muted)] flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> Deadline
                  </span>
                  <span className="font-medium">
                    {opp.applicationDeadline
                      ? new Date(opp.applicationDeadline).toLocaleDateString()
                      : 'Not specified'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--text-muted)]">Compensation</span>
                  <span className="font-medium text-right">{compText}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--text-muted)]">Source</span>
                  <span className="font-medium text-right">{opp.sourceName}</span>
                </div>
                {opp.sourcePlatform && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--text-muted)]">Platform / Origin</span>
                    <span className="font-medium text-right">
                      {opp.sourcePlatform} ·{' '}
                      {opp.dataOrigin === 'student_submitted'
                        ? 'Student-Submitted'
                        : opp.dataOrigin === 'provider_verified'
                        ? 'Provider Verified'
                        : 'Internal'}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--text-muted)]">Ingestion Mode</span>
                  <span className="font-medium text-right">
                    {opp.importMethod === 'scheduled_polling'
                      ? 'Scheduled Polling (Periodic)'
                      : opp.importMethod === 'webhook_realtime'
                      ? 'Webhook Real-Time Push'
                      : opp.importMethod === 'on_demand_search'
                      ? 'On-Demand Search API'
                      : opp.importMethod === 'student_manual_import'
                      ? 'Student Manual Link'
                      : opp.importMethod || 'Verified API'}
                  </span>
                </div>
                {opp.attributionNote && (
                  <p className="text-[11px] text-[var(--text-secondary)] pt-1 border-t border-[var(--border-color)]">
                    {opp.attributionNote}
                  </p>
                )}
                {opp.retrievedAt && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--text-muted)]">Retrieved</span>
                    <span className="font-medium">{new Date(opp.retrievedAt).toLocaleDateString()}</span>
                  </div>
                )}
                {opp.licenseReference && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[var(--text-muted)]">Permission / License</span>
                    <span className="font-medium text-right truncate max-w-[180px]" title={opp.licenseReference}>
                      {opp.licenseReference}
                    </span>
                  </div>
                )}
                {opp.originalUrl && (
                  <div className="pt-2 border-t border-[var(--border-color)]">
                    <a
                      href={opp.originalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-[var(--accent-primary)] hover:underline font-medium"
                    >
                      View Original Source Page
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Eligibility Checklist</CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-2.5 text-xs">
                {(match?.eligibility?.checks || []).map((c, idx) => (
                  <div key={idx} className="p-2.5 rounded border border-[var(--border-color)] bg-[var(--surface-subtle)]">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-semibold">{c.criterion}</span>
                      <Badge
                        variant={c.status === 'met' ? 'success' : c.status === 'missing_info' ? 'warning' : 'error'}
                        size="sm"
                      >
                        {c.status === 'met' ? 'Met' : c.status === 'missing_info' ? 'Missing Info' : 'Not Met'}
                      </Badge>
                    </div>
                    <p className="text-[var(--text-secondary)]">{c.message}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {activeTab === 'matching' && (
        <Card>
          <CardHeader>
            <CardTitle>Transparent 7-Factor Matching Model</CardTitle>
          </CardHeader>
          <CardContent className="p-5 space-y-4">
            <p className="text-xs text-[var(--text-secondary)]">
              Weighted alignment is calculated dynamically from your demonstrated skills, profile, resume extractions, projects,
              and preferences. Missing optional fields are excluded cleanly from the denominator so you are not penalized unfairly.
            </p>
            <div className="space-y-3">
              {Object.entries(match?.factorScores || {}).map(([key, factor]) => (
                <div key={key} className="p-3 rounded-lg border border-[var(--border-color)] space-y-1.5">
                  <div className="flex items-center justify-between text-xs gap-2 flex-wrap">
                    <span className="font-semibold text-[var(--text-primary)]">{FACTOR_LABELS[key] || key}</span>
                    {factor.available ? (
                      <span className="font-bold text-[var(--accent-primary)] tabular-nums">{factor.score}%</span>
                    ) : (
                      <Badge variant="neutral" size="sm">
                        Not Scored (Optional / Missing Info)
                      </Badge>
                    )}
                  </div>
                  {factor.available && (
                    <div className="w-full h-2 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--accent-primary)] rounded-full transition-all"
                        style={{ width: `${factor.score || 0}%` }}
                      />
                    </div>
                  )}
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {factor.explanation} {factor.evidenceSource ? `· Source: ${factor.evidenceSource}` : ''}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {activeTab === 'skill-gap' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Matching Skills (With Proof Level)</CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-2 text-xs">
                {(match?.skillComparison?.matchedSkills || []).length === 0 ? (
                  <p className="text-[var(--text-muted)]">No matching skills detected yet against your current profile/resume.</p>
                ) : (
                  match.skillComparison.matchedSkills.map((m) => {
                    const pm = PROOF_LABEL[m.proofLevel] || PROOF_LABEL.self_reported;
                    return (
                      <div
                        key={m.skill}
                        className="flex items-center justify-between gap-2 p-2 rounded border border-[var(--border-color)]"
                      >
                        <div>
                          <span className="font-medium text-[var(--text-primary)]">{m.skill}</span>
                          <p className="text-[11px] text-[var(--text-muted)]">{m.sourceLabel}</p>
                        </div>
                        <Badge variant={pm.variant} size="sm">
                          {pm.label}
                        </Badge>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Skills Not Yet Demonstrated & Improvement Areas</CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-3 text-xs">
                <p className="text-[11px] text-[var(--text-muted)]">
                  Skills absent from your profile are marked &ldquo;Not Yet Demonstrated&rdquo; — update your profile if you already know them.
                </p>

                {(match?.skillComparison?.skillsRequiringImprovement || []).map((imp) => (
                  <div key={imp.skill} className="p-2 rounded border border-amber-200 bg-amber-50/40 dark:bg-amber-950/20 flex justify-between items-center">
                    <span className="font-medium">{imp.skill}</span>
                    <Badge variant="warning" size="sm">
                      Requires Assessment
                    </Badge>
                  </div>
                ))}

                {(match?.skillComparison?.partiallyMatchingSkills || []).map((pm) => (
                  <div key={pm.requiredSkill} className="p-2 rounded border border-[var(--border-color)]">
                    <div className="flex justify-between items-center mb-0.5">
                      <span className="font-medium">{pm.requiredSkill}</span>
                      <Badge variant="info" size="sm">
                        Partial / Related
                      </Badge>
                    </div>
                    <p className="text-[11px] text-[var(--text-secondary)]">{pm.reason}</p>
                  </div>
                ))}

                {(match?.skillComparison?.missingRequiredSkills || [])
                  .filter(
                    (ms) =>
                      !(match?.skillComparison?.partiallyMatchingSkills || []).some(
                        (pm) => pm.requiredSkill.toLowerCase() === ms.toLowerCase()
                      )
                  )
                  .map((ms) => (
                  <div key={ms} className="p-2 rounded border border-[var(--border-color)] flex justify-between items-center">
                    <span className="font-medium">{ms}</span>
                    <Badge variant="neutral" size="sm">
                      Not Yet Demonstrated
                    </Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          {(match?.skillComparison?.learningRecommendations || []).length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle>Opportunity-Prioritized Preparation Actions</CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-3 text-xs">
                {match.skillComparison.learningRecommendations.map((rec) => (
                  <div
                    key={rec.skill}
                    className="p-3 rounded-lg border border-[var(--border-color)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[var(--text-primary)]">{rec.skill}</span>
                        <Badge variant="primary" size="sm">
                          {rec.priority}
                        </Badge>
                      </div>
                      <p className="text-[var(--text-secondary)]">{rec.learningObjective}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">{rec.practicalExercise}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Link
                        to="/learning"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--border-color)] hover:bg-[var(--surface-subtle)] font-medium"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        Microlearning Planner
                      </Link>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Save & Notes Modal */}
      <Modal
        isOpen={saveNotesOpen}
        onClose={() => setSaveNotesOpen(false)}
        title="Bookmark & Track Preparation Intention"
        size="md"
      >
        <form onSubmit={handleSaveNotes} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium mb-1">Preparation Status</label>
            <select
              value={savedIntention}
              onChange={(e) => setSavedIntention(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
            >
              <option value="interested">Interested</option>
              <option value="preparing">Preparing Skills & Projects</option>
              <option value="applying_soon">Applying Soon</option>
              <option value="applied">Already Applied</option>
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Personal Notes</label>
            <textarea
              rows={4}
              value={savedNotes}
              onChange={(e) => setSavedNotes(e.target.value)}
              placeholder="Key prep items, referral reminders, or questions..."
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setSaveNotesOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit">
              Save Bookmark
            </Button>
          </div>
        </form>
      </Modal>

      {/* Apply Now Modal (Truthful Internal vs External Separation) */}
      <Modal
        isOpen={applyOpen}
        onClose={() => setApplyOpen(false)}
        title={opp.sourceCategory === 'internal' ? `Apply via MaVi — ${opp.title}` : `External Application — ${opp.sourceName}`}
        size="md"
      >
        {opp.sourceCategory === 'internal' ? (
          <div className="space-y-4 text-xs">
            <p className="text-[var(--text-secondary)]">
              This opportunity is hosted directly by verified recruiter <strong>{opp.companyName}</strong> inside MaVi. Submitting creates a tracked application record in your Career Applications hub and notifies the recruiter.
            </p>
            <div>
              <label className="block font-medium mb-1">Resume Version Used (optional)</label>
              <input
                type="text"
                value={resumeLabel}
                onChange={(e) => setResumeLabel(e.target.value)}
                placeholder="e.g., FullStack_Resume_2026"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Cover / Application Note (optional)</label>
              <textarea
                rows={3}
                value={applyNotes}
                onChange={(e) => setApplyNotes(e.target.value)}
                placeholder="Highlight relevant experience or availability..."
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setApplyOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                loading={applySubmitting}
                disabled={Boolean(applicationRecord)}
                onClick={() => handleInternalApply(false)}
              >
                {applicationRecord ? 'Already Applied' : 'Submit MaVi Application'}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="p-3 rounded-lg bg-sky-50 border border-sky-200 text-sky-900 dark:bg-sky-950/30 dark:border-sky-800/50 dark:text-sky-200">
              <strong>External Source Attribution ({opp.sourceName}):</strong> This opening is hosted externally. MaVi does not submit applications to third-party portals on your behalf — please complete your application directly on the source page.
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={opp.applicationUrl || opp.originalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent-primary)] text-white font-medium hover:opacity-90"
              >
                Open Original Application Page
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <Button
                variant="outline"
                size="sm"
                loading={applySubmitting}
                disabled={Boolean(applicationRecord)}
                onClick={() => handleInternalApply(true)}
              >
                {applicationRecord ? 'Tracked in My Applications' : 'Log in Career Applications (Preparing)'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
