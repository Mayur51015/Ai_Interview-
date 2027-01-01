import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { opportunitiesAPI } from '../api';
import PageHeader from '../components/layout/PageHeader';
import Card, { CardContent } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import toast from 'react-hot-toast';
import {
  Briefcase,
  Search,
  RefreshCw,
  Bookmark,
  ExternalLink,
  MapPin,
  Clock,
  Sliders,
  CheckCircle2,
  AlertCircle,
  XCircle,
  EyeOff,
  Compass,
  Building2,
  Sparkles,
  BarChart3,
  Plus,
  Trash2,
  Link2,
} from 'lucide-react';

const FEED_TABS = [
  { key: 'best_matches', label: 'Best Matches' },
  { key: 'all', label: 'All Opportunities' },
  { key: 'jobs', label: 'Jobs' },
  { key: 'matching_internships', label: 'Internships' },
  { key: 'recently_added', label: 'Recently Added' },
  { key: 'closing_soon', label: 'Closing Soon' },
  { key: 'entry_level', label: 'Entry-Level' },
  { key: 'based_on_projects', label: 'Based on Projects' },
  { key: 'based_on_skills', label: 'Based on Skills' },
  { key: 'manual_imports', label: 'My External Links' },
  { key: 'saved', label: 'Saved Opportunities' },
];

const ELIGIBILITY_META = {
  eligible: { label: 'Eligible', variant: 'success', Icon: CheckCircle2 },
  potentially_eligible_missing_info: {
    label: 'Potentially Eligible — Info Missing',
    variant: 'warning',
    Icon: AlertCircle,
  },
  not_eligible: { label: 'Not Eligible', variant: 'error', Icon: XCircle },
};

function formatCompensation(comp) {
  if (!comp) return 'Not disclosed by employer';
  if (comp.rawText) return comp.rawText;
  if (comp.minAmount !== null && comp.minAmount !== undefined) {
    const cur = comp.currency ? `${comp.currency} ` : '';
    const range =
      comp.maxAmount && comp.maxAmount !== comp.minAmount
        ? `${comp.minAmount.toLocaleString()} – ${comp.maxAmount.toLocaleString()}`
        : comp.minAmount.toLocaleString();
    const period = comp.period ? ` / ${comp.period}` : '';
    return `${cur}${range}${period}`;
  }
  return 'Not disclosed by employer';
}

const IMPORT_METHOD_LABELS = {
  scheduled_polling: 'Scheduled Polling · Periodic Sync',
  on_demand_search: 'On-Demand Search API',
  webhook_realtime: 'Webhook · Real-Time Push',
  official_board_api: 'Official Career Board API · Periodic',
  partner_api: 'Partner API · Periodic',
  rss_feed: 'RSS/Atom Feed · Periodic',
  approved_import: 'Approved Admin Import',
  student_manual_import: 'Student-Submitted · Manual Link',
  recruiter_posted: 'Internal MaVi Recruiter',
};

function formatDateLabel(val) {
  if (!val) return null;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function OpportunitiesPage() {
  const navigate = useNavigate();

  const [feed, setFeed] = useState('best_matches');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [workMode, setWorkMode] = useState('');
  const [sourceCategory, setSourceCategory] = useState('');
  const [experienceLevel, setExperienceLevel] = useState('');
  const [eligibilityStatus, setEligibilityStatus] = useState('');
  const [minScore, setMinScore] = useState(0);
  const [sort, setSort] = useState('match_desc');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [summary, setSummary] = useState({
    totalActive: 0,
    totalMatching: 0,
    savedCount: 0,
    recentlyAddedCount: 0,
    closingSoonCount: 0,
  });

  // Preferences Modal state
  const [prefsOpen, setPrefsOpen] = useState(false);

  // Add External Opportunity Modal state
  const [extImportOpen, setExtImportOpen] = useState(false);
  const [extImporting, setExtImporting] = useState(false);
  const [extForm, setExtForm] = useState({
    sourcePlatform: 'LinkedIn',
    originalUrl: '',
    title: '',
    companyName: '',
    opportunityType: 'job',
    workMode: 'unspecified',
    location: '',
    requiredSkillsText: '',
    applicationDeadline: '',
    description: '',
    notes: '',
    saveBookmark: true,
  });
  const [prefsLoading, setPrefsLoading] = useState(false);
  const [prefsSaving, setPrefsSaving] = useState(false);
  const [prefsForm, setPrefsForm] = useState({
    preferredRolesText: '',
    preferredLocationsText: '',
    desiredSkillsText: '',
    preferredIndustriesText: '',
    preferredOpportunityTypes: ['job', 'internship'],
    workModes: [],
    preferredExperienceLevel: 'any',
    graduationYear: '',
    highestEducation: '',
    notificationEnabled: true,
    notifyNewMatches: true,
    highMatchThreshold: 75,
    notifyDeadlineHours: 72,
    frequency: 'immediate',
  });

  // Debounce search input cleanly
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const loadOpportunities = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {
        feed,
        search: debouncedSearch || undefined,
        workMode: workMode || undefined,
        sourceCategory: sourceCategory || undefined,
        experienceLevel: experienceLevel || undefined,
        eligibilityStatus: eligibilityStatus || undefined,
        minScore: minScore > 0 ? minScore : undefined,
        sort,
        page,
        limit: 12,
      };
      const res = await opportunitiesAPI.list(params);
      const data = res.data?.data || {};
      setItems(data.items || []);
      setTotal(data.total || 0);
      setTotalPages(data.totalPages || 1);
      if (data.summary) setSummary(data.summary);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load opportunities right now.');
    } finally {
      setLoading(false);
    }
  }, [feed, debouncedSearch, workMode, sourceCategory, experienceLevel, eligibilityStatus, minScore, sort, page]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadOpportunities();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadOpportunities]);

  const openPreferencesModal = async () => {
    setPrefsOpen(true);
    setPrefsLoading(true);
    try {
      const res = await opportunitiesAPI.getPreferences();
      const pref = res.data?.data?.preferences || {};
      setPrefsForm({
        preferredRolesText: (pref.preferredRoles || []).join(', '),
        preferredLocationsText: (pref.preferredLocations || []).join(', '),
        desiredSkillsText: (pref.desiredSkills || []).join(', '),
        preferredIndustriesText: (pref.preferredIndustries || []).join(', '),
        preferredOpportunityTypes: pref.preferredOpportunityTypes?.length
          ? pref.preferredOpportunityTypes
          : ['job', 'internship'],
        workModes: pref.workModes || [],
        preferredExperienceLevel: pref.preferredExperienceLevel || 'any',
        graduationYear: pref.graduationYear || '',
        highestEducation: pref.highestEducation || '',
        notificationEnabled: pref.notificationPreferences?.enabled ?? true,
        notifyNewMatches: pref.notificationPreferences?.notifyNewMatches ?? true,
        highMatchThreshold: pref.notificationPreferences?.highMatchThreshold ?? 75,
        notifyDeadlineHours: pref.notificationPreferences?.notifyDeadlineHours ?? 72,
        frequency: pref.notificationPreferences?.frequency || 'immediate',
      });
    } catch {
      toast.error('Failed to load saved opportunity preferences.');
    } finally {
      setPrefsLoading(false);
    }
  };

  const handleSavePreferences = async (e) => {
    e.preventDefault();
    setPrefsSaving(true);
    const splitCsv = (txt) =>
      String(txt || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    try {
      await opportunitiesAPI.updatePreferences({
        preferredRoles: splitCsv(prefsForm.preferredRolesText),
        preferredLocations: splitCsv(prefsForm.preferredLocationsText),
        desiredSkills: splitCsv(prefsForm.desiredSkillsText),
        preferredIndustries: splitCsv(prefsForm.preferredIndustriesText),
        preferredOpportunityTypes: prefsForm.preferredOpportunityTypes,
        workModes: prefsForm.workModes,
        preferredExperienceLevel: prefsForm.preferredExperienceLevel,
        graduationYear: prefsForm.graduationYear ? Number(prefsForm.graduationYear) : null,
        highestEducation: prefsForm.highestEducation,
        notificationPreferences: {
          enabled: prefsForm.notificationEnabled,
          notifyNewMatches: prefsForm.notifyNewMatches,
          highMatchThreshold: Number(prefsForm.highMatchThreshold) || 75,
          notifyDeadlineHours: Number(prefsForm.notifyDeadlineHours) || 72,
          frequency: prefsForm.frequency,
        },
      });
      toast.success('Career opportunity preferences updated. Refreshing matches...');
      setPrefsOpen(false);
      await loadOpportunities();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to save preferences.');
    } finally {
      setPrefsSaving(false);
    }
  };

  const handleToggleSave = async (opp) => {
    try {
      if (opp.isSaved) {
        await opportunitiesAPI.removeSaved(opp._id);
        toast.success('Removed from saved opportunities.');
      } else {
        await opportunitiesAPI.save(opp._id, { intention: 'interested' });
        toast.success('Opportunity saved.');
      }
      await loadOpportunities();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update saved state.');
    }
  };

  const handleDismiss = async (opp, action = 'not_interested') => {
    try {
      await opportunitiesAPI.recordFeedback(opp._id, {
        action,
        reason: action === 'not_interested' ? 'Marked not interested from Opportunity Hub' : '',
      });
      toast.success('Recommendation removed from feed.');
      await loadOpportunities();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not update feed preference.');
    }
  };

  const handleImportExternalLink = async (e) => {
    e.preventDefault();
    setExtImporting(true);
    try {
      const skills = String(extForm.requiredSkillsText || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await opportunitiesAPI.importExternalLink({
        sourcePlatform: extForm.sourcePlatform,
        originalUrl: extForm.originalUrl,
        title: extForm.title,
        companyName: extForm.companyName,
        opportunityType: extForm.opportunityType,
        workMode: extForm.workMode,
        location: extForm.location || 'Unspecified',
        requiredSkills: skills,
        applicationDeadline: extForm.applicationDeadline || null,
        description: extForm.description,
        notes: extForm.notes,
        saveBookmark: extForm.saveBookmark,
      });
      const createdId = res.data?.data?.opportunity?._id;
      toast.success('External opportunity imported privately for matching & skill-gap analysis.');
      setExtImportOpen(false);
      setExtForm({
        sourcePlatform: 'LinkedIn',
        originalUrl: '',
        title: '',
        companyName: '',
        opportunityType: 'job',
        workMode: 'unspecified',
        location: '',
        requiredSkillsText: '',
        applicationDeadline: '',
        description: '',
        notes: '',
        saveBookmark: true,
      });
      await loadOpportunities();
      if (createdId) {
        navigate(`/opportunities/${createdId}`);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to import external opportunity.');
    } finally {
      setExtImporting(false);
    }
  };

  const handleDeleteManualLink = async (opp) => {
    try {
      await opportunitiesAPI.deleteManualExternalLink(opp._id);
      toast.success('Private external opportunity removed.');
      await loadOpportunities();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to delete imported opportunity.');
    }
  };

  const handleResetFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setWorkMode('');
    setSourceCategory('');
    setExperienceLevel('');
    setEligibilityStatus('');
    setMinScore(0);
    setSort('match_desc');
    setPage(1);
  };

  const toggleMultiPref = (field, val) => {
    setPrefsForm((prev) => {
      const current = prev[field] || [];
      const exists = current.includes(val);
      return {
        ...prev,
        [field]: exists ? current.filter((x) => x !== val) : [...current, val],
      };
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Unified Opportunity Hub"
        subtitle="Discover verified internal recruiter opportunities and authorized external roles with transparent matching, eligibility evaluation, and skill-gap diagnostics."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Button variant="primary" size="sm" icon={Plus} onClick={() => setExtImportOpen(true)}>
              Add External Opportunity
            </Button>
            <Button variant="outline" size="sm" icon={Sliders} onClick={openPreferencesModal}>
              My Preferences
            </Button>
            <Button variant="secondary" size="sm" icon={RefreshCw} onClick={loadOpportunities} loading={loading}>
              Refresh Feed
            </Button>
          </div>
        }
      />

      {/* Summary KPI Bar (Real DB counts only) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">Active Matching Roles</p>
              <p className="text-2xl font-semibold text-[var(--text-primary)] mt-1">{summary.totalMatching}</p>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5">of {summary.totalActive} verified active</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-[var(--accent-subtle)] text-[var(--accent-primary)] flex items-center justify-center">
              <Compass className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">Saved Opportunities</p>
              <p className="text-2xl font-semibold text-[var(--text-primary)] mt-1">{summary.savedCount}</p>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5">Bookmarked for preparation</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300 flex items-center justify-center">
              <Bookmark className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">Recently Added</p>
              <p className="text-2xl font-semibold text-[var(--text-primary)] mt-1">{summary.recentlyAddedCount}</p>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5">Posted within 14 days</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-[var(--text-secondary)]">Closing Soon</p>
              <p className="text-2xl font-semibold text-[var(--text-primary)] mt-1">{summary.closingSoonCount}</p>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5">Deadlines in next 10 days</p>
            </div>
            <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Category Feed Tabs */}
      <div className="border-b border-[var(--border-color)] overflow-x-auto">
        <div className="flex items-center gap-1 min-w-max">
          {FEED_TABS.map((t) => {
            const active = feed === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => {
                  setFeed(t.key);
                  setPage(1);
                }}
                className={`px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                    : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Search & Structured Filter Controls */}
      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="lg:col-span-2 relative">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, company, skills, or city..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>

            <select
              value={workMode}
              onChange={(e) => {
                setWorkMode(e.target.value);
                setPage(1);
              }}
              aria-label="Work Mode"
              className="px-3 py-2 text-xs rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)] text-[var(--text-primary)]"
            >
              <option value="">All Work Modes</option>
              <option value="remote">Remote</option>
              <option value="hybrid">Hybrid</option>
              <option value="onsite">On-Site</option>
              <option value="flexible">Flexible</option>
            </select>

            <select
              value={sourceCategory}
              onChange={(e) => {
                setSourceCategory(e.target.value);
                setPage(1);
              }}
              aria-label="Source Category"
              className="px-3 py-2 text-xs rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)] text-[var(--text-primary)]"
            >
              <option value="">All Verified Sources</option>
              <option value="internal">MaVi Internal Recruiters</option>
              <option value="external">Authorized External Sources</option>
            </select>

            <select
              value={eligibilityStatus}
              onChange={(e) => {
                setEligibilityStatus(e.target.value);
                setPage(1);
              }}
              aria-label="Eligibility Status"
              className="px-3 py-2 text-xs rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)] text-[var(--text-primary)]"
            >
              <option value="">All Eligibility</option>
              <option value="eligible">Eligible</option>
              <option value="potentially_eligible_missing_info">Potentially Eligible (Info Missing)</option>
              <option value="not_eligible">Not Eligible</option>
            </select>

            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              aria-label="Sort Order"
              className="px-3 py-2 text-xs rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)] text-[var(--text-primary)]"
            >
              <option value="match_desc">Sort: Highest Relevance</option>
              <option value="newest">Sort: Recently Posted</option>
              <option value="deadline_asc">Sort: Deadline Earliest</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-[var(--text-secondary)]">
            <div className="flex items-center gap-3 flex-wrap">
              <label className="flex items-center gap-2">
                <span>Min Match Score:</span>
                <select
                  value={minScore}
                  onChange={(e) => {
                    setMinScore(Number(e.target.value));
                    setPage(1);
                  }}
                  className="pl-2.5 pr-7 py-1 rounded border border-[var(--border-color)] bg-[var(--surface-bg)] text-[var(--text-primary)]"
                >
                  <option value={0}>Any</option>
                  <option value={50}>50%+</option>
                  <option value={70}>70%+</option>
                  <option value={80}>80%+</option>
                </select>
              </label>

              <label className="flex items-center gap-2">
                <span>Experience:</span>
                <select
                  value={experienceLevel}
                  onChange={(e) => {
                    setExperienceLevel(e.target.value);
                    setPage(1);
                  }}
                  className="pl-2.5 pr-7 py-1 rounded border border-[var(--border-color)] bg-[var(--surface-bg)] text-[var(--text-primary)]"
                >
                  <option value="">Any Level</option>
                  <option value="fresher">Fresher / Student</option>
                  <option value="entry">Entry-Level</option>
                  <option value="junior">Junior</option>
                  <option value="mid">Mid-Level</option>
                </select>
              </label>
            </div>

            <div className="flex items-center gap-3">
              <span>Showing {items.length} of {total} opportunities</span>
              {(search || workMode || sourceCategory || experienceLevel || eligibilityStatus || minScore > 0) && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-[var(--accent-primary)] hover:underline font-medium"
                >
                  Reset filters
                </button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Feed List */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((idx) => (
            <Card key={idx}>
              <CardContent className="p-5 animate-pulse space-y-3">
                <div className="h-5 bg-[var(--surface-subtle)] rounded w-2/3" />
                <div className="h-3 bg-[var(--surface-subtle)] rounded w-1/3" />
                <div className="h-12 bg-[var(--surface-subtle)] rounded w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : error ? (
        <Card>
          <CardContent className="p-8 text-center space-y-3">
            <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
            <p className="text-sm font-medium text-[var(--text-primary)]">{error}</p>
            <Button variant="secondary" size="sm" onClick={loadOpportunities}>
              Retry Loading
            </Button>
          </CardContent>
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center space-y-3 max-w-lg mx-auto">
            <Briefcase className="w-9 h-9 text-[var(--text-muted)] mx-auto" />
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              No matching verified opportunities right now
            </h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {feed === 'saved'
                ? 'Save jobs or internships while browsing to organize deadlines and interview prep here.'
                : 'Try clearing active filters, adjusting your Career Preferences, or checking back as recruiters and authorized external feeds publish new openings.'}
            </p>
            <div className="flex items-center justify-center gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={handleResetFilters}>
                Clear Filters
              </Button>
              <Button variant="primary" size="sm" onClick={openPreferencesModal}>
                Configure Preferences
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {items.map((opp) => {
            const matchScore = opp.match?.overallScore ?? 0;
            const eligibilityKey = opp.match?.eligibility?.status || 'eligible';
            const eligMeta = ELIGIBILITY_META[eligibilityKey] || ELIGIBILITY_META.eligible;
            const EligIcon = eligMeta.Icon;
            const deadlineLabel = formatDateLabel(opp.applicationDeadline);
            const postedLabel = formatDateLabel(opp.postedAt);
            const matchedSet = new Set(
              (opp.match?.skillComparison?.matchedSkills || []).map((m) => m.skill.toLowerCase())
            );

            return (
              <Card key={opp._id} hover className="flex flex-col justify-between">
                <CardContent className="p-5 space-y-4">
                  {/* Top Row: Title + Match Score */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <Badge
                          variant={
                            opp.sourceCategory === 'internal'
                              ? 'primary'
                              : opp.dataOrigin === 'student_submitted'
                              ? 'warning'
                              : 'info'
                          }
                          size="sm"
                        >
                          {opp.sourceCategory === 'internal'
                            ? 'MaVi Internal Recruiter'
                            : opp.dataOrigin === 'student_submitted'
                            ? `Student-Submitted · Private (${opp.sourcePlatform || 'External'})`
                            : `Provider Verified · ${opp.sourcePlatform || opp.sourceName || 'External'}`}
                        </Badge>
                        <Badge variant="neutral" size="sm">
                          {opp.opportunityType === 'internship' ? 'Internship' : 'Full-Time / Role'}
                        </Badge>
                        {opp.status && opp.status !== 'active' && (
                          <Badge variant="error" size="sm">
                            {opp.status.toUpperCase()}
                          </Badge>
                        )}
                      </div>

                      <Link
                        to={`/opportunities/${opp._id}`}
                        className="text-base font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] transition-colors block truncate"
                      >
                        {opp.title}
                      </Link>
                      <p className="text-xs font-medium text-[var(--text-secondary)] flex items-center gap-1.5 mt-0.5">
                        <Building2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{opp.companyName}</span>
                      </p>
                    </div>

                    <div className="shrink-0 text-right">
                      <div className="inline-flex flex-col items-end">
                        <span className="text-lg font-bold text-[var(--accent-primary)] tabular-nums">
                          {matchScore}%
                        </span>
                        <span className="text-[11px] text-[var(--text-muted)]">Profile Match</span>
                      </div>
                    </div>
                  </div>

                  {/* Separate Eligibility Status */}
                  <div className="flex items-center justify-between gap-2 flex-wrap bg-[var(--surface-subtle)] border border-[var(--border-color)] rounded-lg px-3 py-2">
                    <div className="flex items-center gap-1.5 text-xs">
                      <EligIcon className="w-4 h-4 shrink-0" />
                      <span className="font-medium text-[var(--text-primary)]">Eligibility:</span>
                      <Badge variant={eligMeta.variant} size="sm">
                        {eligMeta.label}
                      </Badge>
                    </div>
                    {opp.applicationRecord && (
                      <Badge variant="success" size="sm">
                        Application Tracked ({opp.applicationRecord.status})
                      </Badge>
                    )}
                  </div>

                  {/* Key Facts */}
                  <div className="grid grid-cols-2 gap-y-1.5 gap-x-3 text-xs text-[var(--text-secondary)]">
                    <div className="flex items-center gap-1.5 truncate">
                      <MapPin className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                      <span className="truncate">
                        {opp.location || 'Unspecified'} ({opp.workMode || 'unspecified'})
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 truncate">
                      <Clock className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                      <span className="truncate">
                        {deadlineLabel ? `Closes ${deadlineLabel}` : postedLabel ? `Posted ${postedLabel}` : 'Open window'}
                      </span>
                    </div>
                    <div className="truncate">
                      <span className="text-[var(--text-muted)]">Exp: </span>
                      <span>{opp.experienceLevel || 'Unspecified'}</span>
                    </div>
                    <div className="truncate">
                      <span className="text-[var(--text-muted)]">Comp: </span>
                      <span>{formatCompensation(opp.compensation)}</span>
                    </div>
                  </div>

                  {/* Ingestion Mode & Sync Freshness (Never mislabels periodic sync as real-time) */}
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)] bg-[var(--surface-subtle)] px-2.5 py-1.5 rounded border border-[var(--border-color)]">
                    <span>{IMPORT_METHOD_LABELS[opp.importMethod] || opp.importMethod || 'Verified Source'}</span>
                    <span>Verified {formatDateLabel(opp.lastVerifiedAt || opp.postedAt) || 'Recently'}</span>
                  </div>

                  {/* Required Skills */}
                  {opp.requiredSkills?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {opp.requiredSkills.slice(0, 6).map((skill) => {
                        const isMatched = matchedSet.has(skill.toLowerCase());
                        return (
                          <span
                            key={skill}
                            className={`text-[11px] px-2 py-0.5 rounded border ${
                              isMatched
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-800/50'
                                : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-color)]'
                            }`}
                          >
                            {skill}
                          </span>
                        );
                      })}
                      {opp.requiredSkills.length > 6 && (
                        <span className="text-[11px] text-[var(--text-muted)] px-1.5 py-0.5">
                          +{opp.requiredSkills.length - 6} more
                        </span>
                      )}
                    </div>
                  )}

                  {/* Match Reasons */}
                  {opp.match?.reasons?.length > 0 && (
                    <ul className="text-[11px] text-[var(--text-secondary)] space-y-1 border-t border-[var(--border-color)] pt-2.5">
                      {opp.match.reasons.slice(0, 2).map((reason, rIdx) => (
                        <li key={rIdx} className="truncate">
                          • {reason}
                        </li>
                      ))}
                    </ul>
                  )}

                  {/* Footer Actions */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-color)] flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => navigate(`/opportunities/${opp._id}`)}
                      >
                        View Details
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        icon={BarChart3}
                        onClick={() => navigate(`/opportunities/${opp._id}?tab=skill-gap`)}
                      >
                        Skill Gaps
                      </Button>
                      {opp.sourceCategory === 'external' && opp.applicationUrl && (
                        <a
                          href={opp.applicationUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg border border-[var(--border-color)] text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
                        >
                          Source Link
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        variant={opp.isSaved ? 'secondary' : 'ghost'}
                        size="sm"
                        icon={Bookmark}
                        onClick={() => handleToggleSave(opp)}
                        title={opp.isSaved ? 'Remove bookmark' : 'Save opportunity'}
                      >
                        {opp.isSaved ? 'Saved' : 'Save'}
                      </Button>
                      {opp.isPrivateUserSubmission && (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={Trash2}
                          onClick={() => handleDeleteManualLink(opp)}
                          title="Delete my private external link"
                        />
                      )}
                      {feed !== 'saved' && !opp.isPrivateUserSubmission && (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={EyeOff}
                          onClick={() => handleDismiss(opp, 'not_interested')}
                          title="Mark not interested"
                        />
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </Button>
          <span className="text-xs text-[var(--text-secondary)]">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Next
          </Button>
        </div>
      )}

      {/* Career Opportunity Preferences Modal */}
      <Modal
        isOpen={prefsOpen}
        onClose={() => setPrefsOpen(false)}
        title="Career Opportunity & Alert Preferences"
        description="Customize how opportunities are prioritized and choose which opportunity alerts you want to receive."
        size="2xl"
      >
        {prefsLoading ? (
          <div className="py-8 text-center text-xs text-[var(--text-secondary)]">Loading preferences...</div>
        ) : (
          <form onSubmit={handleSavePreferences} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-medium text-[var(--text-primary)] mb-1">
                  Preferred Roles (comma-separated)
                </label>
                <input
                  type="text"
                  value={prefsForm.preferredRolesText}
                  onChange={(e) => setPrefsForm((p) => ({ ...p, preferredRolesText: e.target.value }))}
                  placeholder="Full Stack Developer, Backend Engineer"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)] text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label className="block font-medium text-[var(--text-primary)] mb-1">
                  Desired Technical Skills (comma-separated)
                </label>
                <input
                  type="text"
                  value={prefsForm.desiredSkillsText}
                  onChange={(e) => setPrefsForm((p) => ({ ...p, desiredSkillsText: e.target.value }))}
                  placeholder="React, Node.js, PostgreSQL, Docker"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)] text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label className="block font-medium text-[var(--text-primary)] mb-1">
                  Preferred Locations (comma-separated)
                </label>
                <input
                  type="text"
                  value={prefsForm.preferredLocationsText}
                  onChange={(e) => setPrefsForm((p) => ({ ...p, preferredLocationsText: e.target.value }))}
                  placeholder="Bengaluru, Hyderabad, Remote"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)] text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label className="block font-medium text-[var(--text-primary)] mb-1">
                  Preferred Experience Level
                </label>
                <select
                  value={prefsForm.preferredExperienceLevel}
                  onChange={(e) => setPrefsForm((p) => ({ ...p, preferredExperienceLevel: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)] text-[var(--text-primary)]"
                >
                  <option value="any">Any Relevant Level</option>
                  <option value="fresher">Fresher / Student</option>
                  <option value="entry">Entry-Level (0-1 yrs)</option>
                  <option value="junior">Junior (1-3 yrs)</option>
                  <option value="mid">Mid-Level</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-[var(--text-primary)] mb-1">Highest Education / Degree</label>
                <input
                  type="text"
                  value={prefsForm.highestEducation}
                  onChange={(e) => setPrefsForm((p) => ({ ...p, highestEducation: e.target.value }))}
                  placeholder="B.Tech Computer Science"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)] text-[var(--text-primary)]"
                />
              </div>

              <div>
                <label className="block font-medium text-[var(--text-primary)] mb-1">Graduation Year</label>
                <input
                  type="number"
                  min={1990}
                  max={2040}
                  value={prefsForm.graduationYear}
                  onChange={(e) => setPrefsForm((p) => ({ ...p, graduationYear: e.target.value }))}
                  placeholder="2026"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)] text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--border-color)]">
              <div>
                <span className="block font-medium text-[var(--text-primary)] mb-1.5">Opportunity Types</span>
                <div className="flex gap-3">
                  {['job', 'internship'].map((t) => (
                    <label key={t} className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={prefsForm.preferredOpportunityTypes.includes(t)}
                        onChange={() => toggleMultiPref('preferredOpportunityTypes', t)}
                      />
                      <span className="capitalize">{t}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <span className="block font-medium text-[var(--text-primary)] mb-1.5">Work Modes</span>
                <div className="flex gap-3 flex-wrap">
                  {['remote', 'hybrid', 'onsite', 'flexible'].map((wm) => (
                    <label key={wm} className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={prefsForm.workModes.includes(wm)}
                        onChange={() => toggleMultiPref('workModes', wm)}
                      />
                      <span className="capitalize">{wm}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {/* Notification Alert Controls */}
            <div className="p-3 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-color)] space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[var(--text-primary)]">Smart Opportunity Notifications</span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefsForm.notificationEnabled}
                    onChange={(e) => setPrefsForm((p) => ({ ...p, notificationEnabled: e.target.checked }))}
                  />
                  <span>Enable Opportunity Alerts</span>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={prefsForm.notifyNewMatches}
                    onChange={(e) => setPrefsForm((p) => ({ ...p, notifyNewMatches: e.target.checked }))}
                  />
                  <span>High-Match New Roles</span>
                </label>
                <div>
                  <span className="block text-[11px] text-[var(--text-secondary)]">High Match Threshold (%)</span>
                  <input
                    type="number"
                    min={40}
                    max={100}
                    value={prefsForm.highMatchThreshold}
                    onChange={(e) => setPrefsForm((p) => ({ ...p, highMatchThreshold: e.target.value }))}
                    className="w-full px-2 py-1 mt-0.5 rounded border border-[var(--border-color)] bg-[var(--surface-bg)]"
                  />
                </div>
                <div>
                  <span className="block text-[11px] text-[var(--text-secondary)]">Deadline Reminder (Hours)</span>
                  <input
                    type="number"
                    min={12}
                    max={336}
                    value={prefsForm.notifyDeadlineHours}
                    onChange={(e) => setPrefsForm((p) => ({ ...p, notifyDeadlineHours: e.target.value }))}
                    className="w-full px-2 py-1 mt-0.5 rounded border border-[var(--border-color)] bg-[var(--surface-bg)]"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setPrefsOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" type="submit" loading={prefsSaving}>
                Save Preferences
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Add External Opportunity Modal (Compliant Manual Import for LinkedIn / Unstop / Company Boards) */}
      <Modal
        isOpen={extImportOpen}
        onClose={() => setExtImportOpen(false)}
        title="Add External Opportunity Link"
        description="Save a job or internship from LinkedIn, Unstop, company boards, or external career sites privately for personalized matching and skill-gap analysis."
        size="2xl"
      >
        <form onSubmit={handleImportExternalLink} className="space-y-3.5 text-xs">
          <div className="p-3 rounded-lg bg-sky-50 border border-sky-200 text-sky-900 dark:bg-sky-950/30 dark:border-sky-800/50 dark:text-sky-200 flex items-start gap-2">
            <Link2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Student-submitted listings are kept <strong>private to your account</strong>, clearly labeled as user-submitted details (never claimed as provider-verified feeds), and MaVi does not scrape external pages or auto-apply on third-party sites.
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Source Platform *</label>
              <select
                value={extForm.sourcePlatform}
                onChange={(e) => setExtForm((p) => ({ ...p, sourcePlatform: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              >
                <option value="LinkedIn">LinkedIn</option>
                <option value="Unstop">Unstop</option>
                <option value="Greenhouse">Greenhouse</option>
                <option value="Lever">Lever</option>
                <option value="Ashby">Ashby</option>
                <option value="Company Career Site">Company Career Site</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="block font-medium mb-1">Original Opportunity URL *</label>
              <input
                required
                type="url"
                value={extForm.originalUrl}
                onChange={(e) => setExtForm((p) => ({ ...p, originalUrl: e.target.value }))}
                placeholder="https://www.linkedin.com/jobs/view/..."
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              />
            </div>

            <div>
              <label className="block font-medium mb-1">Job / Internship Title *</label>
              <input
                required
                minLength={2}
                value={extForm.title}
                onChange={(e) => setExtForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g., Software Engineer Intern"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              />
            </div>

            <div>
              <label className="block font-medium mb-1">Company *</label>
              <input
                required
                minLength={2}
                value={extForm.companyName}
                onChange={(e) => setExtForm((p) => ({ ...p, companyName: e.target.value }))}
                placeholder="e.g., Acme Systems"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              />
            </div>

            <div>
              <label className="block font-medium mb-1">Opportunity Type</label>
              <select
                value={extForm.opportunityType}
                onChange={(e) => setExtForm((p) => ({ ...p, opportunityType: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              >
                <option value="job">Job</option>
                <option value="internship">Internship</option>
              </select>
            </div>

            <div>
              <label className="block font-medium mb-1">Location & Work Mode</label>
              <div className="flex gap-2">
                <input
                  value={extForm.location}
                  onChange={(e) => setExtForm((p) => ({ ...p, location: e.target.value }))}
                  placeholder="City / Remote"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
                />
                <select
                  value={extForm.workMode}
                  onChange={(e) => setExtForm((p) => ({ ...p, workMode: e.target.value }))}
                  className="px-2.5 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
                >
                  <option value="unspecified">Mode</option>
                  <option value="remote">Remote</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="onsite">On-Site</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-medium mb-1">Required Skills (comma-separated)</label>
              <input
                value={extForm.requiredSkillsText}
                onChange={(e) => setExtForm((p) => ({ ...p, requiredSkillsText: e.target.value }))}
                placeholder="React, Node.js, SQL, Docker"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              />
            </div>

            <div>
              <label className="block font-medium mb-1">Application Deadline (optional)</label>
              <input
                type="date"
                value={extForm.applicationDeadline}
                onChange={(e) => setExtForm((p) => ({ ...p, applicationDeadline: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium mb-1">Job Description * (used for weighted matching & skill gap)</label>
            <textarea
              required
              minLength={15}
              rows={4}
              value={extForm.description}
              onChange={(e) => setExtForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Paste the job responsibilities, required technologies, and qualifications here..."
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
            />
          </div>

          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={extForm.saveBookmark}
              onChange={(e) => setExtForm((p) => ({ ...p, saveBookmark: e.target.checked }))}
            />
            <span>Also bookmark in Saved Opportunities for deadline tracking</span>
          </label>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setExtImportOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit" loading={extImporting}>
              Import & Run Match Analysis
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
