import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  Target,
  Award,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ArrowRight,
  RefreshCw,
  Code,
  Video,
  FileText,
  UserCheck,
  ChevronDown,
  ChevronUp,
  Info,
  ShieldAlert,
  Zap,
  TrendingUp,
} from 'lucide-react';
import { skillAPI } from '../../../api';
import toast from 'react-hot-toast';

const STATUS_CONFIG = {
  MET: {
    label: 'Requirement Met',
    bg: 'bg-emerald-50 dark:bg-emerald-950/30',
    border: 'border-emerald-200 dark:border-emerald-800/40',
    text: 'text-emerald-700 dark:text-emerald-300',
    icon: CheckCircle2,
  },
  PARTIALLY_MET: {
    label: 'Partially Met',
    bg: 'bg-amber-50 dark:bg-amber-950/30',
    border: 'border-amber-200 dark:border-amber-800/40',
    text: 'text-amber-700 dark:text-amber-300',
    icon: Clock,
  },
  CRITICAL_GAP: {
    label: 'Critical Gap',
    bg: 'bg-rose-50 dark:bg-rose-950/30',
    border: 'border-rose-200 dark:border-rose-800/40',
    text: 'text-rose-700 dark:text-rose-300',
    icon: AlertTriangle,
  },
  UNASSESSED: {
    label: 'Unassessed',
    bg: 'bg-slate-50 dark:bg-slate-800/40',
    border: 'border-slate-200 dark:border-slate-700',
    text: 'text-slate-600 dark:text-slate-400',
    icon: Info,
  },
};

const MODULE_ROUTING = {
  coding_playground: {
    label: 'Launch Technical Mock',
    to: '/interview',
    icon: Video,
    color: 'bg-blue-600 hover:bg-blue-700 text-white',
  },
  technical_interview: {
    label: 'Launch Technical Mock',
    to: '/interview',
    icon: Video,
    color: 'bg-indigo-600 hover:bg-indigo-700 text-white',
  },
  hr_simulator: {
    label: 'Behavioral HR Simulator',
    to: '/hr-coach',
    icon: UserCheck,
    color: 'bg-emerald-600 hover:bg-emerald-700 text-white',
  },
  resume_builder: {
    label: 'Optimize Resume ATS',
    to: '/resume',
    icon: FileText,
    color: 'bg-purple-600 hover:bg-purple-700 text-white',
  },
};

export default function SkillIntelligenceHub() {
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('gaps'); // 'gaps' | 'matrix' | 'recommendations' | 'briefing'
  const [selectedRole, setSelectedRole] = useState('Full Stack Developer');
  const [availableRoles, setAvailableRoles] = useState([]);
  const [profileData, setProfileData] = useState(null);
  const [gapData, setGapData] = useState(null);
  const [expandedSkill, setExpandedSkill] = useState(null);
  const [classificationFilter, setClassificationFilter] = useState('ALL');

  // Load available roles
  useEffect(() => {
    skillAPI
      .getRoles()
      .then((res) => {
        if (res.data?.success && res.data.data?.roles) {
          setAvailableRoles(res.data.data.roles);
        }
      })
      .catch((err) => {
        console.warn('Could not load role taxonomy catalog:', err.message);
      });
  }, []);

  // Fetch skill profile and gap analysis for selected role
  const loadSkillIntelligence = useCallback(
    async (role = selectedRole, isTrigger = false, signal = null) => {
      if (isTrigger) setAnalyzing(true);
      else setLoading(true);
      setError(null);

      try {
        if (isTrigger) {
          const runRes = await skillAPI.analyze({ targetRole: role }, signal ? { signal } : {});
          if (signal?.aborted) return;
          if (runRes.data?.success) {
            setProfileData(runRes.data.data.skillProfile);
            setGapData(runRes.data.data.gapAnalysis);
            setError(null);
            toast.success(`Skill intelligence updated for ${role}`);
          }
        } else {
          const [profRes, gapRes] = await Promise.allSettled([
            skillAPI.getProfile(signal ? { signal } : {}),
            skillAPI.getGaps({ targetRole: role }, signal ? { signal } : {}),
          ]);

          if (signal?.aborted) return;

          let hadSuccess = false;
          if (profRes.status === 'fulfilled' && profRes.value.data?.success) {
            setProfileData(profRes.value.data.data);
            hadSuccess = true;
          }
          if (gapRes.status === 'fulfilled' && gapRes.value.data?.success) {
            setGapData(gapRes.value.data.data);
            hadSuccess = true;
          }

          if (!hadSuccess) {
            // Check rejected reason from settled promises
            const rejected = [profRes, gapRes].find((r) => r.status === 'rejected');
            if (rejected) {
              throw rejected.reason;
            }
          }
        }
      } catch (err) {
        if (err?.name === 'CanceledError' || err?.name === 'AbortError' || signal?.aborted) {
          return;
        }
        console.error('Failed to load skill intelligence:', err);
        const status = err?.response?.status;
        const serverMsg = err?.response?.data?.message || err?.message;

        let errType = 'general';
        let friendlyMsg = 'Unable to sync skill intelligence records.';

        if (status === 503 || err?.code === 'ECONNREFUSED' || serverMsg?.includes('ECONNREFUSED')) {
          errType = 'service_unavailable';
          friendlyMsg = 'Skill Intelligence Engine is warming up or temporarily offline. Your interview and practice data remain completely safe.';
        } else if (status === 400) {
          errType = 'bad_request';
          friendlyMsg = serverMsg || 'Invalid skill analysis request parameters.';
        } else if (status === 401) {
          errType = 'unauthorized';
          friendlyMsg = 'Your session has expired. Please log in again to assess skills.';
        } else if (err?.code === 'ECONNABORTED' || status === 504 || status === 408) {
          errType = 'timeout';
          friendlyMsg = 'Skill analysis request timed out while processing evidence. Please retry.';
        } else if (!err?.response && err?.request) {
          errType = 'network';
          friendlyMsg = 'Network connection issue. Please check your internet connection.';
        }

        setError({
          status,
          message: friendlyMsg,
          detail: serverMsg,
          type: errType,
          role,
          isTrigger,
        });
        toast.error(friendlyMsg);
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
          setAnalyzing(false);
        }
      }
    },
    [selectedRole]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadSkillIntelligence(selectedRole, false, controller.signal);
    return () => {
      controller.abort();
    };
  }, [selectedRole, loadSkillIntelligence]);

  const handleRoleChange = (e) => {
    const newRole = e.target.value;
    setSelectedRole(newRole);
  };

  const handleReanalyze = () => {
    loadSkillIntelligence(selectedRole, true);
  };

  const toggleSkillExpand = (skillId) => {
    setExpandedSkill((prev) => (prev === skillId ? null : skillId));
  };

  if (loading && !profileData && !gapData && !error) {
    return (
      <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-6 shadow-2xs space-y-4 animate-pulse">
        <div className="flex items-center justify-between">
          <div className="w-56 h-6 bg-surface-200 dark:bg-surface-800 rounded-lg" />
          <div className="w-32 h-8 bg-surface-200 dark:bg-surface-800 rounded-xl" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 bg-surface-100 dark:bg-surface-800/60 rounded-xl" />
          ))}
        </div>
        <div className="h-64 bg-surface-100 dark:bg-surface-800/40 rounded-xl" />
      </div>
    );
  }

  // Full-card Error State when no cached data exists
  if (!loading && !profileData && !gapData && error) {
    return (
      <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-surface-200 dark:border-surface-800 pb-5">
          <div>
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
                <Sparkles className="w-5 h-5" />
              </div>
              <h2 className="text-lg font-bold text-[#172033] dark:text-white tracking-tight">
                ML-01 Skill Intelligence & Competency Engine
              </h2>
            </div>
            <p className="text-xs text-[#64748B] dark:text-surface-400 mt-1 max-w-xl">
              Multi-source evidence synthesis across your coding submissions, AI mock interviews, and resume ATS records.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Target Role:</span>
            <select
              value={selectedRole}
              onChange={handleRoleChange}
              disabled={analyzing || loading}
              className="text-xs font-semibold px-3 py-2 bg-surface-50 dark:bg-surface-800 border border-surface-300 dark:border-surface-700 rounded-xl text-[#172033] dark:text-white cursor-pointer shadow-2xs disabled:opacity-50"
            >
              {availableRoles.length > 0 ? (
                availableRoles.map((r) => (
                  <option key={r.role_id} value={r.title}>
                    {r.title} ({r.seniority})
                  </option>
                ))
              ) : (
                <option value="Full Stack Developer">Full Stack Developer</option>
              )}
            </select>
          </div>
        </div>

        <div className={`p-6 sm:p-8 rounded-2xl border ${
          error.type === 'service_unavailable'
            ? 'border-amber-200 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/20'
            : 'border-rose-200 dark:border-rose-900/50 bg-rose-50/60 dark:bg-rose-950/20'
        } text-center space-y-4`}>
          <div className="flex justify-center">
            <div className={`p-3 rounded-2xl ${
              error.type === 'service_unavailable'
                ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-400'
                : 'bg-rose-100 dark:bg-rose-900/40 text-rose-700 dark:text-rose-400'
            }`}>
              {error.type === 'service_unavailable' ? (
                <AlertTriangle className="w-8 h-8" />
              ) : (
                <ShieldAlert className="w-8 h-8" />
              )}
            </div>
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {error.type === 'service_unavailable'
                ? 'Skill Intelligence Engine Warming Up'
                : 'Unable to Complete Skill Analysis'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {error.message}
            </p>
            {error.type === 'service_unavailable' && (
              <p className="text-2xs text-slate-500 dark:text-slate-400">
                The ML model embedding service is currently initializing or offline. Your mock interviews, coding assessments, and ATS records are safe and intact.
              </p>
            )}
          </div>
          <div className="pt-2 flex flex-wrap justify-center items-center gap-3">
            <button
              onClick={handleReanalyze}
              disabled={analyzing}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 transition-colors shadow-2xs cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${analyzing ? 'animate-spin' : ''}`} />
              <span>{analyzing ? 'Retrying Analysis...' : 'Retry Analysis Now'}</span>
            </button>
            <Link
              to="/interview"
              className="inline-flex items-center gap-1 px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-surface-100 dark:bg-surface-800 hover:bg-surface-200 dark:hover:bg-surface-700 transition-colors shadow-2xs"
            >
              <span>Practice Mock Interview</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const roleAlignmentScore = gapData?.roleAlignmentScore || 0;
  const evaluatedRequirements = gapData?.evaluatedRequirements || [];
  const recommendations = gapData?.recommendations || [];
  const competencies = profileData?.competencies || [];
  const evidenceSummary = profileData?.evidenceSummary || {};
  const executiveSummary = gapData?.executiveSummary || '';
  const actionPlanBrief = gapData?.actionPlanBrief || [];
  const disclaimer =
    gapData?.disclaimer ||
    'This competency analysis and skill-gap report is an evidence-based diagnostic tool designed to guide personal learning and interview preparation. It must never be presented or relied upon as a definitive hiring decision or guaranteed measure of professional ability.';

  // Filtered competencies for Matrix tab
  const filteredCompetencies = competencies.filter((c) => {
    if (classificationFilter === 'ALL') return true;
    return c.classification === classificationFilter;
  });

  return (
    <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-6">
      {/* 1. Header with Role Selection & Action Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-surface-200 dark:border-surface-800 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-bold text-[#172033] dark:text-white tracking-tight">
              ML-01 Skill Intelligence & Competency Engine
            </h2>
          </div>
          <p className="text-xs text-[#64748B] dark:text-surface-400 mt-1 max-w-xl">
            Multi-source evidence synthesis across your coding submissions, AI mock interviews, and resume ATS records.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Target Role:</span>
            <select
              value={selectedRole}
              onChange={handleRoleChange}
              disabled={analyzing || loading}
              className="text-xs font-semibold px-3 py-2 bg-surface-50 dark:bg-surface-800 border border-surface-300 dark:border-surface-700 rounded-xl text-[#172033] dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer shadow-2xs disabled:opacity-50"
            >
              {availableRoles.length > 0 ? (
                availableRoles.map((r) => (
                  <option key={r.role_id} value={r.title}>
                    {r.title} ({r.seniority})
                  </option>
                ))
              ) : (
                <>
                  <option value="Full Stack Developer">Full Stack Developer</option>
                  <option value="Frontend Developer">Frontend Developer</option>
                  <option value="Backend Developer">Backend Developer</option>
                  <option value="Python Developer">Python Developer</option>
                  <option value="Java Developer">Java Developer</option>
                  <option value="Data Analyst">Data Analyst</option>
                  <option value="Software Engineer">Software Engineer</option>
                </>
              )}
            </select>
          </div>

          <button
            onClick={handleReanalyze}
            disabled={analyzing || loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 transition-colors shadow-2xs cursor-pointer disabled:cursor-not-allowed"
            title="Recalculate competencies from latest platform records"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${analyzing ? 'animate-spin' : ''}`} />
            <span>{analyzing ? 'Analyzing...' : 'Re-Analyze Skills'}</span>
          </button>
        </div>
      </div>

      {/* Inline Warning Banner if refresh failed while displaying cached data */}
      {error && (
        <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-800/40 bg-amber-50 dark:bg-amber-950/30 flex items-center justify-between gap-3 text-xs text-amber-800 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              <strong>Note:</strong> {error.message} Showing last recorded evaluation.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleReanalyze}
              disabled={analyzing || loading}
              className="text-2xs font-semibold px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              Retry
            </button>
            <button
              onClick={() => setError(null)}
              className="text-2xs text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* 2. Top Metric Cards & Alignment Gauge */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Role Alignment Gauge Card */}
        <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/40 bg-gradient-to-br from-blue-50/60 to-indigo-50/30 dark:from-blue-950/20 dark:to-indigo-950/10 shadow-2xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-blue-900 dark:text-blue-200">Role Alignment</span>
            <Target className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black tracking-tight text-blue-700 dark:text-blue-300 font-mono">
              {roleAlignmentScore}%
            </span>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {roleAlignmentScore >= 75 ? 'Role Ready' : roleAlignmentScore >= 50 ? 'Strong Foundation' : 'Growth Focus'}
            </span>
          </div>
          <div className="w-full h-2 bg-blue-100 dark:bg-blue-950/60 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-700 ${
                roleAlignmentScore >= 75 ? 'bg-emerald-500' : roleAlignmentScore >= 50 ? 'bg-blue-600' : 'bg-amber-500'
              }`}
              style={{ width: `${Math.min(100, Math.max(5, roleAlignmentScore))}%` }}
            />
          </div>
        </div>

        {/* Demonstrated Competencies */}
        <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-900/40 bg-emerald-50/40 dark:bg-emerald-950/20 shadow-2xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">Demonstrated</span>
            <Award className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-2xl font-black tracking-tight text-emerald-700 dark:text-emerald-300 font-mono">
            {profileData?.demonstratedCount ?? 0}
          </p>
          <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/70">
            Backed by verified multi-source tests
          </p>
        </div>

        {/* Developing Skills */}
        <div className="p-4 rounded-xl border border-indigo-200 dark:border-indigo-900/40 bg-indigo-50/40 dark:bg-indigo-950/20 shadow-2xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-indigo-900 dark:text-indigo-200">Developing</span>
            <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <p className="text-2xl font-black tracking-tight text-indigo-700 dark:text-indigo-300 font-mono">
            {profileData?.developingCount ?? 0}
          </p>
          <p className="text-[11px] text-indigo-800/80 dark:text-indigo-300/70">
            In progress across platform assessments & mocks
          </p>
        </div>

        {/* Critical Role Gaps */}
        <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-900/40 bg-rose-50/40 dark:bg-rose-950/20 shadow-2xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-rose-900 dark:text-rose-200">Priority Gaps</span>
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
          </div>
          <p className="text-2xl font-black tracking-tight text-rose-700 dark:text-rose-300 font-mono">
            {gapData?.gapBreakdown?.criticalGapsCount ?? 0}
          </p>
          <p className="text-[11px] text-rose-800/80 dark:text-rose-300/70">
            Target role requirements to bridge
          </p>
        </div>
      </div>

      {/* 3. Evidence Sources Provenance Strip */}
      <div className="p-3 bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700/60 rounded-xl flex flex-wrap items-center justify-between text-xs gap-3">
        <div className="flex items-center gap-4 flex-wrap">
          <span className="font-semibold text-slate-700 dark:text-slate-300">Evidence Provenance:</span>
          <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
            <Code className="w-3.5 h-3.5 text-blue-500" />
            <span>{evidenceSummary.codingSubmissionsCount ?? 0} Code Submissions</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
            <Video className="w-3.5 h-3.5 text-indigo-500" />
            <span>{evidenceSummary.interviewsCount ?? 0} Mock Interviews</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
            <FileText className="w-3.5 h-3.5 text-purple-500" />
            <span>{evidenceSummary.hasResume ? 'ATS Resume Parsed' : 'No Resume Uploaded'}</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
          <span>Overall Confidence:</span>
          <span className="font-bold text-slate-700 dark:text-slate-300 font-mono">
            {Math.round((profileData?.overallConfidence || 0.8) * 100)}%
          </span>
        </div>
      </div>

      {/* 4. Tab Navigation */}
      <div className="border-b border-surface-200 dark:border-surface-800 flex items-center gap-1 overflow-x-auto pb-px">
        <button
          onClick={() => setActiveTab('gaps')}
          className={`px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all cursor-pointer border-b-2 flex items-center gap-2 ${
            activeTab === 'gaps'
              ? 'border-blue-600 text-blue-600 dark:text-blue-400 bg-blue-50/40 dark:bg-blue-950/20'
              : 'border-transparent text-slate-600 dark:text-surface-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Target className="w-3.5 h-3.5" />
          <span>Role Gap Breakdown ({evaluatedRequirements.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('recommendations')}
          className={`px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all cursor-pointer border-b-2 flex items-center gap-2 ${
            activeTab === 'recommendations'
              ? 'border-blue-600 text-blue-600 dark:text-blue-400 bg-blue-50/40 dark:bg-blue-950/20'
              : 'border-transparent text-slate-600 dark:text-surface-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Zap className="w-3.5 h-3.5" />
          <span>Personalized Action Plan ({recommendations.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('matrix')}
          className={`px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all cursor-pointer border-b-2 flex items-center gap-2 ${
            activeTab === 'matrix'
              ? 'border-blue-600 text-blue-600 dark:text-blue-400 bg-blue-50/40 dark:bg-blue-950/20'
              : 'border-transparent text-slate-600 dark:text-surface-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Award className="w-3.5 h-3.5" />
          <span>Competency Matrix ({competencies.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('briefing')}
          className={`px-4 py-2.5 text-xs font-bold rounded-t-xl transition-all cursor-pointer border-b-2 flex items-center gap-2 ${
            activeTab === 'briefing'
              ? 'border-blue-600 text-blue-600 dark:text-blue-400 bg-blue-50/40 dark:bg-blue-950/20'
              : 'border-transparent text-slate-600 dark:text-surface-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>AI Executive Briefing</span>
        </button>
      </div>

      {/* 5. Tab Content Sections */}

      {/* TAB 1: ROLE GAP BREAKDOWN */}
      {activeTab === 'gaps' && (
        <div className="space-y-4 animate-fade-in">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Evaluating requirements for <strong>{selectedRole}</strong></span>
            <span>Target threshold: Core (75%), Important (65%)</span>
          </div>

          {evaluatedRequirements.length === 0 ? (
            <div className="p-8 text-center border border-dashed border-surface-200 dark:border-surface-800 rounded-xl space-y-2">
              <Target className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-xs text-slate-500">No role requirements found. Select another target role.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {evaluatedRequirements.map((req) => {
                const conf = STATUS_CONFIG[req.status] || STATUS_CONFIG.UNASSESSED;
                const IconComponent = conf.icon;
                const candidateScore = Math.round(req.candidateProficiency * 100);
                const requiredScore = Math.round(req.requiredProficiency * 100);

                return (
                  <div
                    key={req.skillId}
                    className={`p-3.5 rounded-xl border ${conf.border} ${conf.bg} flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors`}
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-[#172033] dark:text-white">
                          {req.canonicalName}
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                            req.importance === 'CORE'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                              : req.importance === 'IMPORTANT'
                              ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {req.importance}
                        </span>
                        <div className={`inline-flex items-center gap-1 text-[11px] font-semibold ${conf.text}`}>
                          <IconComponent className="w-3.5 h-3.5" />
                          <span>{conf.label}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                        <span>Candidate Proficiency: <strong className="font-mono text-slate-700 dark:text-slate-200">{candidateScore}%</strong></span>
                        <span>Required: <strong className="font-mono text-slate-700 dark:text-slate-200">{requiredScore}%</strong></span>
                        <span>Evidence items: <strong className="font-mono">{req.evidenceCount}</strong></span>
                      </div>
                    </div>

                    {/* Visual Progress Bar */}
                    <div className="w-full sm:w-44 space-y-1">
                      <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                        <span>{candidateScore}%</span>
                        <span>Target: {requiredScore}%</span>
                      </div>
                      <div className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            req.status === 'MET'
                              ? 'bg-emerald-500'
                              : req.status === 'PARTIALLY_MET'
                              ? 'bg-amber-500'
                              : req.status === 'CRITICAL_GAP'
                              ? 'bg-rose-500'
                              : 'bg-slate-400'
                          }`}
                          style={{ width: `${Math.min(100, Math.max(5, candidateScore))}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: PERSONALIZED ACTION PLAN */}
      {activeTab === 'recommendations' && (
        <div className="space-y-4 animate-fade-in">
          <div className="text-xs text-slate-500">
            Prioritized deterministic recommendations linked directly to MaVi practice modules.
          </div>

          {recommendations.length === 0 ? (
            <div className="p-8 text-center border border-dashed border-surface-200 dark:border-surface-800 rounded-xl space-y-2">
              <Award className="w-8 h-8 text-emerald-500 mx-auto" />
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">No Critical Gaps Detected</p>
              <p className="text-xs text-slate-500">You currently meet the target role profile requirements!</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {recommendations.map((rec) => {
                const routing = MODULE_ROUTING[rec.targetPlatformModule] || MODULE_ROUTING.coding_playground;
                const ActionIcon = routing.icon;

                return (
                  <div
                    key={rec.recommendationId}
                    className="p-4 rounded-xl border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-800/60 shadow-2xs space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                            rec.priority === 'CRITICAL'
                              ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                              : rec.priority === 'HIGH'
                              ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                          }`}
                        >
                          {rec.priority} PRIORITY
                        </span>
                        <h4 className="text-xs font-bold text-[#172033] dark:text-white">
                          {rec.skillName}
                        </h4>
                      </div>

                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Estimated Effort: {rec.estimatedEffort}</span>
                      </div>
                    </div>

                    <p className="text-xs text-slate-700 dark:text-slate-300 font-medium leading-relaxed">
                      {rec.suggestedAction}
                    </p>

                    {rec.rationale && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 bg-surface-50 dark:bg-surface-900/50 p-2.5 rounded-lg border border-surface-200 dark:border-surface-800">
                        <strong className="text-slate-700 dark:text-slate-300">Why this matters: </strong>
                        {rec.rationale}
                      </p>
                    )}

                    <div className="pt-2 flex items-center justify-between border-t border-surface-100 dark:border-surface-700/50">
                      <div className="text-[11px] text-slate-500">
                        {rec.prerequisites?.length > 0 && (
                          <span>Prerequisites: {rec.prerequisites.join(', ')}</span>
                        )}
                      </div>

                      {(() => {
                        const targetUrl =
                          rec.actionUrl === '/playground' || rec.actionUrl === '/coding'
                            ? '/interview'
                            : rec.actionUrl === '/hr-simulator'
                            ? '/hr-coach'
                            : rec.actionUrl || routing.to;

                        return (
                          <Link
                            to={targetUrl}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${routing.color}`}
                          >
                            <ActionIcon className="w-3.5 h-3.5" />
                            <span>{routing.label}</span>
                            <ArrowRight className="w-3 h-3" />
                          </Link>
                        );
                      })()}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: COMPETENCY MATRIX */}
      {activeTab === 'matrix' && (
        <div className="space-y-4 animate-fade-in">
          {/* Classification Filter Chips */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs font-semibold text-slate-500 mr-1">Filter by status:</span>
            {['ALL', 'DEMONSTRATED', 'DEVELOPING', 'NEEDS_ASSESSMENT'].map((filter) => (
              <button
                key={filter}
                onClick={() => setClassificationFilter(filter)}
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg transition-colors cursor-pointer ${
                  classificationFilter === filter
                    ? 'bg-blue-600 text-white'
                    : 'bg-surface-100 dark:bg-surface-800 text-slate-600 dark:text-slate-400 hover:bg-surface-200 dark:hover:bg-surface-700'
                }`}
              >
                {filter}
              </button>
            ))}
          </div>

          {filteredCompetencies.length === 0 ? (
            <div className="p-8 text-center border border-dashed border-surface-200 dark:border-surface-800 rounded-xl space-y-2">
              <Award className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-xs text-slate-500">No competencies matching selected classification.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredCompetencies.map((comp) => {
                const isExpanded = expandedSkill === comp.skillId;
                const scorePercent = Math.round(comp.compositeScore * 100);
                const confPercent = Math.round(comp.confidence * 100);

                return (
                  <div
                    key={comp.skillId}
                    className="rounded-xl border border-surface-200 dark:border-surface-800 bg-white dark:bg-surface-800/40 overflow-hidden transition-all shadow-2xs"
                  >
                    <div
                      onClick={() => toggleSkillExpand(comp.skillId)}
                      className="p-3.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-surface-50 dark:hover:bg-surface-800/80 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                            comp.classification === 'DEMONSTRATED'
                              ? 'bg-emerald-500'
                              : comp.classification === 'DEVELOPING'
                              ? 'bg-blue-500'
                              : 'bg-amber-500'
                          }`}
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="text-xs font-bold text-[#172033] dark:text-white">
                              {comp.canonicalName}
                            </h4>
                            <span className="text-[10px] text-slate-500 capitalize">
                              ({comp.category.replace('_', ' ')})
                            </span>
                          </div>
                          <span
                            className={`text-[10px] font-semibold uppercase tracking-wider ${
                              comp.classification === 'DEMONSTRATED'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : comp.classification === 'DEVELOPING'
                                ? 'text-blue-600 dark:text-blue-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {comp.classification}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-right">
                          <p className="text-xs font-bold font-mono text-[#172033] dark:text-white">
                            {scorePercent}%
                          </p>
                          <p className="text-[10px] text-slate-500">Conf: {confPercent}%</p>
                        </div>

                        <div className="p-1 rounded-lg text-slate-400 hover:text-slate-600">
                          {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </div>
                      </div>
                    </div>

                    {/* Expandable Supporting Evidence Provenance */}
                    {isExpanded && (
                      <div className="p-3.5 bg-surface-50 dark:bg-surface-900/60 border-t border-surface-200 dark:border-surface-800 space-y-2 text-xs animate-fade-in">
                        <p className="font-semibold text-slate-700 dark:text-slate-300">
                          Supporting Evidence ({comp.sources?.length || 0} items):
                        </p>
                        {comp.sources?.length > 0 ? (
                          <div className="space-y-1.5">
                            {comp.sources.map((src, sIdx) => (
                              <div
                                key={sIdx}
                                className="p-2 rounded-lg bg-white dark:bg-surface-800 border border-surface-200 dark:border-surface-700/60 flex items-start justify-between gap-2"
                              >
                                <div className="space-y-0.5">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-[10px] font-bold uppercase text-blue-600 dark:text-blue-400">
                                      {src.sourceType.replace('_', ' ')}
                                    </span>
                                    <span className="text-slate-400">•</span>
                                    <span className="text-slate-600 dark:text-slate-400 text-[11px]">
                                      {src.sourceReference}
                                    </span>
                                  </div>
                                  <p className="text-slate-600 dark:text-slate-300 text-[11px] leading-relaxed">
                                    {src.evidenceSummary}
                                  </p>
                                </div>
                                <span className="font-mono text-slate-700 dark:text-slate-300 font-bold shrink-0">
                                  {Math.round(src.proficiencyScore * 100)}%
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-slate-500 italic">No direct evidence items attached.</p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: AI EXECUTIVE BRIEFING */}
      {activeTab === 'briefing' && (
        <div className="space-y-4 animate-fade-in">
          <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/40 bg-blue-50/30 dark:bg-blue-950/20 space-y-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-blue-600" />
              <h3 className="text-xs font-bold text-blue-900 dark:text-blue-200 uppercase tracking-wider">
                Grounded Competency Summary
              </h3>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {executiveSummary ||
                `Candidate demonstrates grounded competencies across evaluated platform records for ${selectedRole}. Regular participation in Mock Technical Interviews and specialized assessments will bridge identified requirement gaps.`}
            </p>
          </div>

          {actionPlanBrief.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-[#172033] dark:text-white">Action Plan Highlights:</h4>
              <ul className="space-y-1.5">
                {actionPlanBrief.map((item, idx) => (
                  <li
                    key={idx}
                    className="text-xs text-slate-600 dark:text-slate-400 flex items-start gap-2 bg-surface-50 dark:bg-surface-800/40 p-2.5 rounded-lg"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* 6. Mandatory Ethical / Diagnostic Disclaimer Banner */}
      <div className="p-3 bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 rounded-xl flex items-start gap-2.5 text-[11px] text-amber-900 dark:text-amber-300/90 leading-relaxed">
        <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <strong className="font-semibold">Diagnostic Assessment Notice: </strong>
          <span>{disclaimer}</span>
        </div>
      </div>
    </div>
  );
}
