import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
  HiOutlineUpload,
  HiOutlineDocumentText,
  HiOutlineCheckCircle,
  HiOutlineExclamationCircle,
  HiOutlineExternalLink,
  HiOutlineSparkles,
  HiOutlineBriefcase,
  HiOutlineAcademicCap,
  HiOutlineCode,
  HiOutlineLightningBolt,
  HiOutlineArrowRight,
  HiOutlineRefresh,
  HiOutlineClock,
  HiOutlineSwitchHorizontal,
} from 'react-icons/hi';
import { resumeAPI } from '../api';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import { Tabs, TabList, TabTrigger, TabContent } from '../components/ui/Tabs';
import LoadingSpinner from '../components/common/LoadingSpinner';
import ResumeProfileSyncPanel from '../components/resume/ResumeProfileSyncPanel';
import {
  ShieldCheck as SyncShieldIcon,
  ArrowRight as SyncArrowIcon,
  AlertTriangle as SyncAlertIcon,
} from 'lucide-react';

export default function ResumePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const validTabs = ['overview', 'profile-sync', 'structured', 'matcher', 'questions'];
  const [analysis, setAnalysis] = useState(null);
  const [versions, setVersions] = useState([]);
  const [selectedVersionId, setSelectedVersionId] = useState('');
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [activeTab, setActiveTabState] = useState(
    requestedTab && validTabs.includes(requestedTab) ? requestedTab : 'overview'
  );

  const setActiveTab = (tabValue) => {
    setActiveTabState(tabValue);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (tabValue && tabValue !== 'overview') {
        next.set('tab', tabValue);
      } else {
        next.delete('tab');
      }
      return next;
    }, { replace: true });
  };

  // Target role configuration
  const [targetRole, setTargetRole] = useState('Full Stack Developer');

  // Comparison State
  const [comparing, setComparing] = useState(false);
  const [comparisonResult, setComparisonResult] = useState(null);
  const [showComparisonModal, setShowComparisonModal] = useState(false);

  // JD Matcher State
  const [jdText, setJdText] = useState('');
  const [matchingJd, setMatchingJd] = useState(false);
  const [jdMatchResult, setJdMatchResult] = useState(null);

  // Tailored Questions State
  const [questions, setQuestions] = useState([]);
  const [generatingQuestions, setGeneratingQuestions] = useState(false);

  // Load existing analysis and version history on mount
  useEffect(() => {
    let ignore = false;
    async function loadResumeData() {
      try {
        const [latestRes, versionsRes] = await Promise.allSettled([
          resumeAPI.getLatest(),
          resumeAPI.getVersions(),
        ]);

        if (!ignore) {
          let loadedAnalysis = null;
          let loadedVersions = [];

          if (versionsRes.status === 'fulfilled' && versionsRes.value.data?.success) {
            loadedVersions = versionsRes.value.data.data?.versions || [];
            setVersions(loadedVersions);
          }

          if (latestRes.status === 'fulfilled' && latestRes.value.data?.success) {
            const dataObj = latestRes.value.data.data;
            // Prefer latest successful analysis so verified scores & sections are displayed
            loadedAnalysis = dataObj?.latestSuccessful || dataObj?.analysis || null;
          }

          // Fallback: If latest analysis was not directly returned but versions exist, load latest successful version
          if (!loadedAnalysis && loadedVersions.length > 0) {
            const successfulVer = loadedVersions.find((v) => v.status === 'COMPLETED' || v.isLatestSuccessful);
            const target = successfulVer || loadedVersions[0];
            const targetId = target.versionId || target._id;
            try {
              const vRes = await resumeAPI.getVersion(targetId);
              if (vRes.data?.success && vRes.data.data?.analysis) {
                loadedAnalysis = vRes.data.data.analysis;
              } else {
                loadedAnalysis = target;
              }
            } catch {
              loadedAnalysis = target;
            }
          }

          if (loadedAnalysis) {
            setAnalysis(loadedAnalysis);
            const activeId =
              loadedAnalysis.versionId ||
              loadedAnalysis._id ||
              (loadedVersions[0]?.versionId || loadedVersions[0]?._id) ||
              '';
            setSelectedVersionId(activeId);
            if (loadedAnalysis.lastJdMatch) setJdMatchResult(loadedAnalysis.lastJdMatch);
            if (loadedAnalysis.tailoredQuestions && loadedAnalysis.tailoredQuestions.length > 0) {
              setQuestions(loadedAnalysis.tailoredQuestions);
            }
            if (loadedAnalysis.targetRole) setTargetRole(loadedAnalysis.targetRole);
          }
        }
      } catch (err) {
        console.warn('No previously analyzed resume found:', err.message);
      } finally {
        if (!ignore) setLoadingInitial(false);
      }
    }
    loadResumeData();
    return () => {
      ignore = true;
    };
  }, []);

  const handleSelectVersion = async (vId) => {
    setSelectedVersionId(vId);

    // Immediate reactive update from cached versions list
    const matched = versions.find(
      (v) => (v.versionId && v.versionId === vId) || (v._id && v._id === vId)
    );
    if (matched) {
      setAnalysis((prev) => ({
        ...(prev || {}),
        ...matched,
        atsScore: matched.atsScore,
        scoreBreakdown: matched.scoreBreakdown || prev?.scoreBreakdown,
        versionNumber: matched.versionNumber || prev?.versionNumber,
        fileName: matched.fileName || prev?.fileName,
        wordCount: matched.wordCount || prev?.wordCount,
      }));
    }

    try {
      const res = await resumeAPI.getVersion(vId);
      if (res.data?.success && res.data.data?.analysis) {
        const rec = res.data.data.analysis;
        setAnalysis(rec);
        // Clear previous version state and set this exact version's data to prevent cross-version contamination
        setJdMatchResult(rec.lastJdMatch || null);
        setQuestions(rec.tailoredQuestions && rec.tailoredQuestions.length > 0 ? rec.tailoredQuestions : []);
        if (rec.targetRole) setTargetRole(rec.targetRole);
        toast.success(`Loaded Version ${rec.versionNumber || 1}`);
      }
    } catch {
      toast.error('Failed to load selected resume version.');
    }
  };

  const handleRetry = async (vId = null) => {
    const targetId = vId || selectedVersionId;
    if (!targetId) return;

    setRetrying(true);
    try {
      const res = await resumeAPI.retryVersion(targetId);
      if (res.data?.success && res.data.data?.analysis) {
        const completedRecord = res.data.data.analysis;
        setAnalysis(completedRecord);
        setSelectedVersionId(completedRecord.versionId || completedRecord._id);
        toast.success(`Resume Version ${completedRecord.versionNumber || 1} analysis completed!`);

        // Refresh version list
        try {
          const vRes = await resumeAPI.getVersions();
          if (vRes.data?.success) setVersions(vRes.data.data?.versions || []);
        } catch {
          // Non-blocking version history refresh
        }

        if (completedRecord.lastJdMatch) setJdMatchResult(completedRecord.lastJdMatch);
        if (completedRecord.tailoredQuestions && completedRecord.tailoredQuestions.length > 0) {
          setQuestions(completedRecord.tailoredQuestions);
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Retry failed. AI service may still be unavailable.');
    } finally {
      setRetrying(false);
    }
  };

  const handleCompare = async () => {
    if (versions.length < 2) {
      toast.error('At least two resume versions are required for comparison.');
      return;
    }

    setComparing(true);
    try {
      const vLatest = versions[0];
      const vPrev = versions[1];
      const res = await resumeAPI.compareVersions({
        version1Id: vPrev.versionId || vPrev._id,
        version2Id: vLatest.versionId || vLatest._id,
      });

      if (res.data?.success) {
        setComparisonResult(res.data.data.comparison);
        setShowComparisonModal(true);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to compare resume versions.');
    } finally {
      setComparing(false);
    }
  };

  const handleUpload = async (file) => {
    if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase();
    if (!['pdf', 'docx', 'txt'].includes(ext)) {
      toast.error('Only PDF, DOCX, and TXT documents are accepted.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File size cannot exceed 10MB.');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('resume', file);
      formData.append('targetRole', targetRole);

      const res = await resumeAPI.upload(formData);
      if (res.data.success) {
        const newRecord = res.data.data.analysis;
        setAnalysis(newRecord);
        setSelectedVersionId(newRecord.versionId || newRecord._id);
        setQuestions(newRecord.tailoredQuestions || []);
        setJdMatchResult(newRecord.lastJdMatch || null);
        toast.success(`Resume Version ${newRecord.versionNumber || 1} analyzed & saved!`);

        // Refresh version list
        try {
          const vRes = await resumeAPI.getVersions();
          if (vRes.data?.success) setVersions(vRes.data.data?.versions || []);
        } catch {
          // Non-blocking version history refresh
        }

        // If tailored questions were not generated directly, fetch them now
        if ((!newRecord.tailoredQuestions || newRecord.tailoredQuestions.length === 0) && newRecord.rawText) {
          loadTailoredQuestions(newRecord.rawText, newRecord.versionId || newRecord._id);
        }
      }
    } catch (e) {
      toast.error(e.response?.data?.message || 'Resume upload and analysis failed.');
      try {
        const vRes = await resumeAPI.getVersions();
        if (vRes.data?.success) setVersions(vRes.data.data?.versions || []);
      } catch {
        // Ignore version list failure on upload error fallback
      }
    } finally {
      setUploading(false);
    }
  };

  const handleJdMatch = async () => {
    if (!jdText || jdText.trim().length < 50) {
      toast.error('Please enter a comprehensive job description (at least 50 characters).');
      return;
    }

    setMatchingJd(true);
    try {
      const res = await resumeAPI.matchJD({
        jobDescription: jdText,
        targetRole,
        resumeText: analysis?.rawText,
        versionId: selectedVersionId,
      });
      if (res.data.success) {
        setJdMatchResult(res.data.data.match);
        toast.success('Job description match analysis completed!');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to analyze Job Description fit.');
    } finally {
      setMatchingJd(false);
    }
  };

  const loadTailoredQuestions = async (rawText, vId = null) => {
    setGeneratingQuestions(true);
    try {
      const res = await resumeAPI.getTailoredQuestions({
        targetRole,
        count: 5,
        resumeText: rawText || analysis?.rawText,
        versionId: vId || selectedVersionId,
      });
      if (res.data.success) {
        setQuestions(res.data.data?.questions || []);
      }
    } catch (err) {
      console.warn('Could not generate tailored questions:', err.message);
    } finally {
      setGeneratingQuestions(false);
    }
  };

  const handlePracticeQuestion = (questionObj) => {
    navigate('/interview', {
      state: {
        category: questionObj.category || 'Technical',
        role: targetRole,
        customQuestion: questionObj.question,
      },
    });
  };

  if (loadingInitial) {
    return <LoadingSpinner size="lg" text="Loading Resume Intelligence vault..." />;
  }

  // Derive selectedVersion from versions array by matching selectedVersionId, _id, or versionNumber
  const selectedVersion = versions.find(
    (v) =>
      (v.versionId && v.versionId === selectedVersionId) ||
      (v._id && v._id === selectedVersionId) ||
      (v.versionNumber && v.versionNumber === analysis?.versionNumber)
  );

  // Multi-tier fallback to guarantee the true ATS score is displayed:
  // 1. Direct from active analysis.atsScore
  // 2. From matched selectedVersion.atsScore in the loaded versions list
  // 3. From latest version in versions if this is latest
  const rawScore =
    analysis?.atsScore !== null && analysis?.atsScore !== undefined
      ? analysis.atsScore
      : selectedVersion?.atsScore !== null && selectedVersion?.atsScore !== undefined
        ? selectedVersion.atsScore
        : null;

  const atsScore =
    rawScore !== null && rawScore !== undefined && !isNaN(Number(rawScore))
      ? Number(rawScore)
      : null;

  const isFailed = analysis?.status === 'FAILED';
  const isRetryableFailure = analysis?.status === 'RETRYABLE_FAILURE';
  const atsVariant = atsScore >= 80 ? 'success' : atsScore >= 65 ? 'info' : atsScore >= 45 ? 'warning' : 'error';
  const breakdown = analysis?.scoreBreakdown || selectedVersion?.scoreBreakdown || null;

  const currentVersionNumber = analysis?.versionNumber || selectedVersion?.versionNumber || (versions[0]?.versionNumber ?? 1);
  const currentFileName = analysis?.fileName || selectedVersion?.fileName || 'Candidate Resume';
  const currentWordCount =
    analysis?.wordCount !== undefined && analysis?.wordCount !== null && analysis?.wordCount > 0
      ? analysis.wordCount
      : selectedVersion?.wordCount || 0;

  return (
    <div className="page-container py-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 animate-fade-in font-sans">
      {/* 1. Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--glass-border)]">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold text-surface-900 dark:text-white tracking-tight">
              AI Resume Intelligence & ATS Auditor
            </h1>
            <Badge variant="primary" size="sm">
              Gemini Powered
            </Badge>
          </div>
          <p className="text-sm text-surface-500 dark:text-surface-400 mt-1">
            Deterministic ATS scoring, version control, Job Description keyword alignment, and tailored interview prep.
          </p>
        </div>

        {analysis && (
          <div className="flex items-center flex-wrap gap-2.5">
            {versions.length > 1 && (
              <Button
                variant="secondary"
                size="sm"
                icon={HiOutlineSwitchHorizontal}
                loading={comparing}
                onClick={handleCompare}
              >
                Compare Versions
              </Button>
            )}
            <Button
              variant="primary"
              size="sm"
              icon={HiOutlineUpload}
              onClick={() => document.getElementById('resume-file-input').click()}
            >
              Upload New Version
            </Button>
          </div>
        )}
      </div>

      {/* Version Selector Bar (When versions exist) */}
      {versions.length > 0 && (analysis || versions[0]) && (
        <div className="flex items-center justify-between flex-wrap gap-3 p-3 glass-surface-subtle rounded-xl">
          <div className="flex items-center gap-2">
            <HiOutlineClock className="w-4 h-4 text-surface-400" />
            <span className="text-xs font-semibold uppercase tracking-wider text-surface-600 dark:text-surface-400">
              Version History ({versions.length}):
            </span>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
            {versions.map((v) => {
              const isSelected =
                (v.versionId && v.versionId === selectedVersionId) ||
                (v._id && v._id === selectedVersionId) ||
                (!selectedVersionId && (v.isLatestSuccessful || v.isLatest));
              return (
                <button
                  key={v.versionId || v._id}
                  onClick={() => handleSelectVersion(v.versionId || v._id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 shrink-0 ${
                    isSelected
                      ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] shadow-xs'
                      : 'glass-button text-[var(--text-secondary)]'
                  }`}
                >
                  <span>v{v.versionNumber || 1}</span>
                  {v.isLatestSuccessful && <span className="text-[10px] opacity-80">(Latest)</span>}
                  {v.status === 'RETRYABLE_FAILURE' && (
                    <span className="text-[10px] px-1 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                      Retryable
                    </span>
                  )}
                  {v.status === 'FAILED' && (
                    <span className="text-[10px] px-1 py-0.5 rounded bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300">
                      Failed
                    </span>
                  )}
                  <span className="font-mono text-[11px] opacity-90">
                    {v.atsScore !== null && v.atsScore !== undefined ? `${v.atsScore}/100` : '—'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. Upload Zone (Shown if no analysis or during active upload) */}
      {(!analysis || uploading) && (
        <Card className={`border-2 border-dashed transition-colors ${dragActive ? 'border-[var(--glass-border-strong)] bg-[var(--glass-hover)]' : 'border-[var(--glass-border)] hover:border-[var(--glass-border-strong)]'}`}>
          <CardContent className="p-8 sm:p-12 text-center">
            <div
              onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                handleUpload(e.dataTransfer.files[0]);
              }}
              className="space-y-4"
            >
              {uploading ? (
                <div className="py-8 max-w-md mx-auto space-y-4">
                  <LoadingSpinner size="lg" text="Uploading, parsing text & extracting structured career data..." />
                  <div className="grid grid-cols-3 gap-2 text-[11px] text-center text-surface-600 dark:text-surface-400">
                    <div className="p-2 rounded-lg bg-primary-50 dark:bg-primary-900/20 border border-primary-200 dark:border-primary-800 font-medium text-primary-700 dark:text-primary-300">
                      1. Parse File
                    </div>
                    <div className="p-2 rounded-lg bg-[var(--glass-hover)] border border-[var(--glass-border)]">
                      2. Strip PII
                    </div>
                    <div className="p-2 rounded-lg bg-[var(--glass-hover)] border border-[var(--glass-border)]">
                      3. Diff Profile
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="w-16 h-16 mx-auto rounded-2xl bg-primary-50 dark:bg-primary-950/60 text-primary-600 dark:text-primary-400 flex items-center justify-center">
                    <HiOutlineUpload className="w-8 h-8" />
                  </div>
                  <div>
                    <p className="text-base font-semibold text-surface-900 dark:text-white">
                      Drop your resume here or click to browse
                    </p>
                    <p className="text-xs text-surface-500 dark:text-surface-400 mt-1">
                      Supports PDF, DOCX, and TXT formats up to 10MB. Stored securely in private cloud storage.
                    </p>
                  </div>

                  <div className="max-w-xs mx-auto pt-2">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-surface-500 mb-1 text-left">
                      Target Role
                    </label>
                    <select
                      value={targetRole}
                      onChange={(e) => setTargetRole(e.target.value)}
                      className="input-field"
                    >
                      <option value="Full Stack Developer">Full Stack Developer</option>
                      <option value="Backend Engineer">Backend Engineer</option>
                      <option value="Frontend Developer">Frontend Developer</option>
                      <option value="DevOps / Cloud Engineer">DevOps / Cloud Engineer</option>
                      <option value="Machine Learning Engineer">Machine Learning Engineer</option>
                      <option value="Data Engineer">Data Engineer</option>
                    </select>
                  </div>

                  <div className="pt-2">
                    <Button
                      variant="primary"
                      size="md"
                      onClick={() => document.getElementById('resume-file-input').click()}
                    >
                      Select Resume Document
                    </Button>
                  </div>
                </>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Hidden file input */}
      <input
        id="resume-file-input"
        type="file"
        accept=".pdf,.docx,.txt"
        className="hidden"
        onChange={(e) => handleUpload(e.target.files[0])}
      />

      {/* RETRYABLE FAILURE ALERT */}
      {analysis && isRetryableFailure && !uploading && (
        <Card className="border-amber-300 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20">
          <CardContent className="p-6">
            <div className="flex items-start gap-4">
              <HiOutlineExclamationCircle className="w-8 h-8 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-2 flex-1">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <h3 className="text-base font-bold text-amber-900 dark:text-amber-200">
                    AI Analysis Incomplete (High Provider Demand)
                  </h3>
                  <span className="text-xs px-2 py-0.5 rounded-full font-medium bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                    Retryable Attempt
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-amber-800/90 dark:text-amber-300 leading-relaxed">
                  {analysis.failureReason || analysis.errorMessage || 'AI analysis temporarily delayed due to rate limiting or provider demand.'}
                  {' '}Text was successfully extracted ({currentWordCount} words, Quality: {analysis.extractionQuality || 'HIGH'}).
                  {analysis.isPartial && ' Partial ATS score and detected competencies are visible below.'}
                </p>
                <div className="flex items-center gap-3 pt-2 flex-wrap">
                  <Button
                    variant="primary"
                    size="sm"
                    icon={HiOutlineRefresh}
                    loading={retrying}
                    onClick={() => handleRetry(analysis.versionId || analysis._id)}
                  >
                    Retry AI Analysis
                  </Button>
                  {versions.some(
                    (v) =>
                      (v.status === 'COMPLETED' || v.isLatestSuccessful) &&
                      (v.versionId !== selectedVersionId && v._id !== selectedVersionId)
                  ) && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const completed = versions.find((v) => v.status === 'COMPLETED' || v.isLatestSuccessful);
                        if (completed) handleSelectVersion(completed.versionId || completed._id);
                      }}
                    >
                      View Last Successful Version
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* FAILED STATE ALERT */}
      {analysis && isFailed && !uploading && (
        <Card className="border-red-300 dark:border-red-900/60 bg-red-50/40 dark:bg-red-950/20">
          <CardContent className="p-6">
            <div className="flex items-start gap-4">
              <HiOutlineExclamationCircle className="w-8 h-8 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <div className="space-y-2">
                <h3 className="text-base font-bold text-red-900 dark:text-red-200">
                  Resume Analysis Encountered an Error
                </h3>
                <p className="text-xs sm:text-sm text-red-800/90 dark:text-red-300 leading-relaxed">
                  {analysis.errorMessage || 'Text extraction or parsing could not complete. This usually occurs with scanned image PDFs or unselectable text.'}
                </p>
                <div className="pt-2 flex items-center gap-3 flex-wrap">
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => document.getElementById('resume-file-input').click()}
                  >
                    Re-upload Selectable Resume
                  </Button>
                  {versions.some((v) => v.status === 'COMPLETED' || v.isLatestSuccessful) && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const completed = versions.find((v) => v.status === 'COMPLETED' || v.isLatestSuccessful);
                        if (completed) handleSelectVersion(completed.versionId || completed._id);
                      }}
                    >
                      Return to Last Successful Version
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 3. Interactive Analysis Workspace */}
      {(analysis || versions.length > 0) && !isFailed && !uploading && (
        <div className="space-y-6">
          {/* Document Summary Card */}
          <Card>
            <CardContent className="p-6">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-primary-100 dark:bg-primary-950/60 text-primary-600 dark:text-primary-400 flex items-center justify-center shrink-0">
                    <HiOutlineDocumentText className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-bold text-surface-900 dark:text-white">
                        {currentFileName}
                      </h2>
                      <Badge variant="primary" size="sm">
                        Version {currentVersionNumber}
                      </Badge>
                      <Badge variant="neutral" size="sm">
                        {analysis?.targetRole || targetRole}
                      </Badge>
                      {analysis?.profileSync?.status && (
                        <Badge
                          variant={analysis.profileSync.status === 'SYNCED' ? 'success' : 'warning'}
                          size="sm"
                        >
                          Profile: {analysis.profileSync.status === 'SYNCED' ? 'Synced' : 'Ready for Review'}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-surface-500 dark:text-surface-400 mt-1">
                      {currentFileName} · {currentWordCount} words · {analysis?.updatedAt ? `Audited ${new Date(analysis.updatedAt).toLocaleDateString()}` : 'Audited recently'}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-surface-600 dark:text-surface-400 mt-1.5">
                      <span className="inline-flex items-center gap-1 text-primary-700 dark:text-primary-300 font-medium">
                        <SyncShieldIcon className="w-3.5 h-3.5" />
                        Personal Name, Email, Phone & Location excluded
                      </span>
                      {analysis?.candidateInfo?.linkedin && analysis.candidateInfo.linkedin !== 'Not specified' && (
                        <span>LinkedIn: {analysis.candidateInfo.linkedin}</span>
                      )}
                      {analysis?.candidateInfo?.github && analysis.candidateInfo.github !== 'Not specified' && (
                        <span>GitHub: {analysis.candidateInfo.github}</span>
                      )}
                      {analysis?.candidateInfo?.portfolio && analysis.candidateInfo.portfolio !== 'Not specified' && (
                        <span>Portfolio: {analysis.candidateInfo.portfolio}</span>
                      )}
                    </div>
                    {analysis?.fileUrl && (
                      <div className="mt-2.5">
                        <a
                          href={analysis.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-primary-600 dark:text-primary-400 font-medium hover:underline"
                        >
                          View Verified Cloud Document <HiOutlineExternalLink />
                        </a>
                      </div>
                    )}
                  </div>
                </div>

                {/* ATS Scorecard Pill */}
                <div className="flex items-center gap-5 p-4 rounded-xl glass-surface-subtle">
                  <div className="text-right">
                    <p className="text-xs font-semibold uppercase tracking-wider text-surface-500">
                      ATS Readability Score
                    </p>
                    <p className="text-xs text-surface-400 mt-0.5">
                      {atsScore !== null && atsScore !== undefined
                        ? atsScore >= 80
                          ? 'Optimized for screening'
                          : atsScore >= 65
                          ? 'Competitive foundation'
                          : 'Optimization advised'
                        : 'Awaiting evaluation'}
                    </p>
                  </div>
                  <div className="text-center">
                    <span className="text-3xl font-extrabold text-surface-900 dark:text-white">
                      {atsScore !== null && atsScore !== undefined ? atsScore : '—'}
                    </span>
                    <span className="text-sm font-semibold text-surface-500">/100</span>
                    <div className="mt-0.5">
                      <Badge variant={atsVariant} size="sm">
                        {atsScore !== null && atsScore !== undefined
                          ? atsScore >= 80
                            ? 'Excellent'
                            : atsScore >= 65
                            ? 'Strong'
                            : 'Needs Polish'
                          : 'Unscored'}
                      </Badge>
                    </div>
                  </div>
                </div>
              </div>

              {/* Deterministic ATS Score Breakdown */}
              {breakdown && (
                <div className="mt-6 pt-5 border-t border-[var(--glass-border)]">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-surface-500 mb-3">
                    Audited ATS Scoring Breakdown (Deterministic Weights):
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    {[
                      { label: 'Contact Details', score: breakdown.contact, max: 15 },
                      { label: 'Essential Sections', score: breakdown.sections, max: 25 },
                      { label: 'Technical Keywords', score: breakdown.skills, max: 20 },
                      { label: 'Impact & Metrics', score: breakdown.impact, max: 25 },
                      { label: 'Format & Length', score: breakdown.formatting, max: 15 },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="p-3 glass-surface-subtle rounded-xl text-center space-y-1 shadow-2xs"
                      >
                        <span className="text-[11px] font-medium text-surface-500 dark:text-surface-400 block truncate">
                          {item.label}
                        </span>
                        <div className="text-sm font-bold text-surface-900 dark:text-white">
                          <span className={item.score / item.max >= 0.75 ? 'text-emerald-600' : 'text-amber-600'}>
                            {item.score}
                          </span>
                          <span className="text-xs text-surface-400 font-normal"> / {item.max}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Navigation Tabs */}
          {/* Profile Synchronization Callout Banner */}
          {!analysis?.extractionFailed && (
            <div className="mb-4 p-4 rounded-2xl border border-primary-200 dark:border-primary-800/60 bg-primary-50/50 dark:bg-primary-950/20 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start gap-2.5">
                {analysis?.isPartial ? (
                  <SyncAlertIcon className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                ) : (
                  <SyncShieldIcon className="w-5 h-5 text-primary-600 flex-shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="text-sm font-semibold text-surface-900 dark:text-white">
                    {analysis?.isPartial
                      ? 'Partial resume extraction ready for manual review & profile sync'
                      : 'Synchronize extracted skills, experience, projects & education to your Profile'}
                  </p>
                  <p className="text-xs text-surface-600 dark:text-surface-400">
                    Review conflicts, approve or edit items, and save safely without overwriting manual entries or contact details.
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant={activeTab === 'profile-sync' ? 'secondary' : 'primary'}
                onClick={() => setActiveTab('profile-sync')}
                className="gap-1.5 flex-shrink-0"
              >
                Review & Sync to Profile
                <SyncArrowIcon className="w-4 h-4" />
              </Button>
            </div>
          )}

          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabList>
              <TabTrigger value="overview">Overview & ATS Audit</TabTrigger>
              <TabTrigger value="profile-sync">Sync to Profile</TabTrigger>
              <TabTrigger value="structured">Structured Profile Content</TabTrigger>
              <TabTrigger value="matcher">Job Description Matcher</TabTrigger>
              <TabTrigger value="questions">Resume-Tailored Questions ({questions.length})</TabTrigger>
            </TabList>
            <TabContent value="profile-sync">
              <ResumeProfileSyncPanel
                key={selectedVersionId || analysis?.versionId || analysis?._id || 'latest'}
                versionId={selectedVersionId || analysis?.versionId || analysis?._id || 'latest'}
                onSynced={(syncData) => {
                  setAnalysis((prev) =>
                    prev
                      ? {
                          ...prev,
                          profileSync: {
                            ...(prev.profileSync || {}),
                            status: 'SYNCED',
                            lastSyncId: syncData?.syncId,
                            lastAppliedSummary: syncData?.appliedSummary,
                          },
                        }
                      : prev
                  );
                }}
              />
            </TabContent>

            {/* TAB 1: OVERVIEW & ATS AUDIT */}
            <TabContent value="overview" className="space-y-6">
              {/* Executive Summary */}
              {analysis.summary && (
                <Card>
                  <CardHeader>
                    <CardTitle>Professional Profile Summary</CardTitle>
                    <CardDescription>Synthesized executive profile generated by Gemini AI</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-surface-700 dark:text-surface-300 leading-relaxed">
                      {analysis.summary}
                    </p>
                  </CardContent>
                </Card>
              )}

              {/* Sections Breakdown */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {[
                  { key: 'hasExperience', label: 'Work Experience', icon: HiOutlineBriefcase },
                  { key: 'hasSkills', label: 'Technical Skills', icon: HiOutlineCode },
                  { key: 'hasProjects', label: 'Projects & Portfolio', icon: HiOutlineSparkles },
                  { key: 'hasEducation', label: 'Education Credentials', icon: HiOutlineAcademicCap },
                  { key: 'hasContact', label: 'Contact Details', icon: HiOutlineDocumentText },
                ].map(({ key, label, icon: Icon }) => {
                  const present = Boolean(analysis.sections?.[key]);
                  return (
                    <div
                      key={key}
                      className={`p-4 rounded-xl border flex flex-col items-center text-center transition-all ${
                        present
                          ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200'
                          : 'glass-surface-subtle text-[var(--text-muted)]'
                      }`}
                    >
                      <Icon className="w-5 h-5 mb-2" />
                      <p className="text-xs font-semibold">{label}</p>
                      <span className="text-[11px] mt-1 flex items-center gap-1 font-medium">
                        {present ? (
                          <>
                            <HiOutlineCheckCircle className="text-emerald-600 dark:text-emerald-400" />
                            Detected
                          </>
                        ) : (
                          <>
                            <HiOutlineExclamationCircle className="text-amber-500" />
                            Missing
                          </>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Detected Skills Breakdown */}
              <Card>
                <CardHeader>
                  <CardTitle>Identified Technical & Professional Competencies</CardTitle>
                  <CardDescription>Extracted keywords and tools recognized by recruitment parsers</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-surface-500 block mb-2">
                      Technical Skills ({analysis.skills?.technical?.length || 0})
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {analysis.skills?.technical && analysis.skills.technical.length > 0 ? (
                        analysis.skills.technical.map((skill, idx) => (
                          <Badge key={`tech-${skill || idx}`} variant="primary" size="md">
                            {skill}
                          </Badge>
                        ))
                      ) : (
                        <p className="text-xs text-surface-400">No technical competencies detected</p>
                      )}
                    </div>
                  </div>

                  {analysis.skills?.tools && analysis.skills.tools.length > 0 && (
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-wider text-surface-500 block mb-2">
                        Developer Tools & Platforms ({analysis.skills.tools.length})
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {analysis.skills.tools.map((tool, idx) => (
                          <Badge key={`tool-${tool || idx}`} variant="neutral" size="md">
                            {tool}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  {analysis.skills?.soft && analysis.skills.soft.length > 0 && (
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-wider text-surface-500 block mb-2">
                        Leadership & Communication ({analysis.skills.soft.length})
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {analysis.skills.soft.map((soft, idx) => (
                          <Badge key={`soft-${soft || idx}`} variant="info" size="md">
                            {soft}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Strengths & Improvements */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Card className="border-emerald-500/25 bg-emerald-500/10">
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <HiOutlineCheckCircle className="text-emerald-600 dark:text-emerald-400 w-5 h-5" />
                      <CardTitle>Key Profile Strengths</CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2.5">
                      {analysis.atsFeedback?.strengths && analysis.atsFeedback.strengths.length > 0 ? (
                        analysis.atsFeedback.strengths.map((str, i) => (
                          <li key={i} className="text-xs sm:text-sm text-surface-700 dark:text-surface-300 flex items-start gap-2">
                            <span className="text-emerald-600 dark:text-emerald-400 font-bold shrink-0">✓</span>
                            <span>{str}</span>
                          </li>
                        ))
                      ) : (
                        <p className="text-xs text-surface-400">No specific strengths recorded.</p>
                      )}
                    </ul>
                  </CardContent>
                </Card>

                <Card className="border-amber-500/25 bg-amber-500/10">
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <HiOutlineExclamationCircle className="text-amber-600 dark:text-amber-400 w-5 h-5" />
                      <CardTitle>Actionable ATS Enhancements</CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2.5">
                      {analysis.atsFeedback?.improvements && analysis.atsFeedback.improvements.length > 0 ? (
                        analysis.atsFeedback.improvements.map((imp, i) => (
                          <li key={i} className="text-xs sm:text-sm text-surface-700 dark:text-surface-300 flex items-start gap-2">
                            <span className="text-amber-600 dark:text-amber-400 font-bold shrink-0">→</span>
                            <span>{imp}</span>
                          </li>
                        ))
                      ) : (
                        <p className="text-xs text-surface-400">No improvement points noted.</p>
                      )}
                    </ul>
                  </CardContent>
                </Card>
              </div>
            </TabContent>

            {/* TAB 2: STRUCTURED PROFILE CONTENT */}
            <TabContent value="structured" className="space-y-6">
              {/* Work Experience */}
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <HiOutlineBriefcase className="w-5 h-5 text-primary-600" />
                    <CardTitle>Work Experience ({analysis.workExperience?.length || 0})</CardTitle>
                  </div>
                  <CardDescription>Extracted roles, companies, and achievements</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {analysis.workExperience && analysis.workExperience.length > 0 ? (
                    analysis.workExperience.map((exp, i) => {
                      const bulletItems =
                        (Array.isArray(exp.responsibilities) && exp.responsibilities.length > 0
                          ? exp.responsibilities
                          : exp.highlights) || [];
                      return (
                        <div
                          key={`exp-${i}`}
                          className="p-4 glass-surface-subtle rounded-xl space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="text-sm font-bold text-surface-900 dark:text-white">
                              {exp.title || exp.role || 'Position'} · <span className="text-primary-600 font-semibold">{exp.company || 'Organization'}</span>
                            </h4>
                            {(exp.duration || exp.startDate || exp.endDate) && (
                              <Badge variant="neutral" size="sm">
                                {exp.duration || [exp.startDate, exp.endDate].filter(Boolean).join(' - ')}
                              </Badge>
                            )}
                          </div>
                          {bulletItems.length > 0 && (
                            <ul className="space-y-1.5 pt-1 pl-4 list-disc text-xs sm:text-sm text-surface-700 dark:text-surface-300">
                              {bulletItems.map((h, hIdx) => (
                                <li key={hIdx}>{h}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    })
                  ) : (
                    <p className="text-xs text-surface-400">No structured work experience recorded.</p>
                  )}
                </CardContent>
              </Card>

              {/* Projects & Portfolio */}
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <HiOutlineSparkles className="w-5 h-5 text-primary-600" />
                    <CardTitle>Projects & Technical Portfolio ({analysis.projects?.length || 0})</CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {analysis.projects && analysis.projects.length > 0 ? (
                    analysis.projects.map((proj, pIdx) => (
                      <div
                        key={`proj-${pIdx}`}
                        className="p-4 glass-surface-subtle rounded-xl space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-sm font-bold text-surface-900 dark:text-white">
                            {proj.title}
                          </h4>
                          {proj.link && (
                            <a
                              href={proj.link}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs text-primary-600 hover:underline flex items-center gap-1"
                            >
                              View Project <HiOutlineExternalLink />
                            </a>
                          )}
                        </div>
                        {proj.description && (
                          <p className="text-xs text-surface-600 dark:text-surface-400">{proj.description}</p>
                        )}
                        {Array.isArray(proj.technologies) && proj.technologies.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {proj.technologies.map((t, tIdx) => (
                              <span
                                key={tIdx}
                                className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[var(--glass-surface-strong)] border border-[var(--glass-border)] text-[var(--text-secondary)]"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-surface-400">No structured projects extracted.</p>
                  )}
                </CardContent>
              </Card>

              {/* Education & Credentials */}
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <HiOutlineAcademicCap className="w-5 h-5 text-primary-600" />
                    <CardTitle>Education & Academic Credentials</CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {analysis.education && analysis.education.length > 0 ? (
                    analysis.education.map((edu, eIdx) => (
                      <div
                        key={`edu-${eIdx}`}
                        className="p-3 glass-surface-subtle rounded-xl flex items-center justify-between gap-4"
                      >
                        <div>
                          <h4 className="text-sm font-bold text-surface-900 dark:text-white">
                            {edu.degree || 'Degree'}
                          </h4>
                          <p className="text-xs text-surface-500">
                            {edu.institution || 'University / College'} {edu.year ? `· ${edu.year}` : ''}
                          </p>
                        </div>
                        {edu.gpaOrScore && (
                          <Badge variant="neutral" size="sm">CGPA: {edu.gpaOrScore}</Badge>
                        )}
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-surface-400">No education credentials detected.</p>
                  )}
                </CardContent>
              </Card>

              {/* Certifications, Achievements, Spoken Languages & Domains */}
              {(analysis.certifications?.length > 0 ||
                analysis.achievements?.length > 0 ||
                analysis.spokenLanguages?.length > 0 ||
                analysis.relevantDomains?.length > 0) && (
                <Card>
                  <CardHeader>
                    <CardTitle>Certifications, Achievements, Languages & Domains</CardTitle>
                    <CardDescription>Additional non-PII career attributes extracted for profile sync</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {analysis.certifications?.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-surface-500 mb-2">Certifications</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {analysis.certifications.map((c, idx) => (
                            <div key={idx} className="p-2.5 rounded-lg glass-surface-subtle text-xs">
                              <p className="font-semibold text-surface-900 dark:text-white">{typeof c === 'string' ? c : c.name}</p>
                              {typeof c === 'object' && (
                                <p className="text-surface-500">{c.issuer}{c.year ? ` · ${c.year}` : ''}</p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {analysis.achievements?.length > 0 && (
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-surface-500 mb-1.5">Achievements</p>
                        <ul className="list-disc list-inside text-xs text-surface-700 dark:text-surface-300 space-y-1">
                          {analysis.achievements.map((a, i) => (
                            <li key={i}>{a}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    <div className="flex flex-wrap gap-6">
                      {analysis.spokenLanguages?.length > 0 && (
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wider text-surface-500 mb-1.5">Spoken Languages</p>
                          <div className="flex flex-wrap gap-1.5">
                            {analysis.spokenLanguages.map((l) => (
                              <Badge key={l} variant="neutral" size="sm">{l}</Badge>
                            ))}
                          </div>
                        </div>
                      )}
                      {analysis.relevantDomains?.length > 0 && (
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wider text-surface-500 mb-1.5">Relevant Domains</p>
                          <div className="flex flex-wrap gap-1.5">
                            {analysis.relevantDomains.map((d) => (
                              <Badge key={d} variant="primary" size="sm">{d}</Badge>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )}
            </TabContent>

            {/* TAB 3: JOB DESCRIPTION MATCHER */}
            <TabContent value="matcher" className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Target Job Description Matcher</CardTitle>
                  <CardDescription>
                    Paste any job description from LinkedIn, Greenhouse, or Lever to evaluate technical fit, identify missing keywords, and get ATS alignment tips.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold uppercase tracking-wider text-surface-500 mb-1.5">
                        Target Role Title
                      </label>
                      <input
                        type="text"
                        value={targetRole}
                        onChange={(e) => setTargetRole(e.target.value)}
                        placeholder="e.g. Senior Backend Engineer"
                        className="input-field"
                      />
                    </div>
                    <div className="flex items-end">
                      <Button
                        variant="primary"
                        size="md"
                        loading={matchingJd}
                        disabled={matchingJd || !jdText.trim()}
                        onClick={handleJdMatch}
                        icon={HiOutlineSparkles}
                        className="w-full"
                      >
                        Analyze Fit vs JD
                      </Button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-surface-500 mb-1.5">
                      Paste Job Description Content
                    </label>
                    <textarea
                      rows={6}
                      value={jdText}
                      onChange={(e) => setJdText(e.target.value)}
                      placeholder="Paste the complete job description text here, including requirements, qualifications, and responsibilities..."
                      className="input-field"
                    />
                  </div>
                </CardContent>
              </Card>

              {/* JD Match Results Display */}
              {jdMatchResult && (
                <div className="space-y-6 animate-slide-up">
                  <Card className="border-indigo-100 dark:border-indigo-950">
                    <CardContent className="p-6">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6 pb-4 border-b border-[var(--glass-border)]">
                        <div>
                          <Badge variant={jdMatchResult.matchScore >= 75 ? 'success' : 'warning'} size="md" dot>
                            {jdMatchResult.matchScore >= 75 ? 'Strong Role Fit' : 'Moderate Match'}
                          </Badge>
                          <h3 className="text-xl font-bold text-surface-900 dark:text-white mt-1">
                            {jdMatchResult.matchScore}% Match for {jdMatchResult.targetRole || targetRole}
                          </h3>
                          <p className="text-xs text-surface-500 dark:text-surface-400 mt-0.5">
                            Evaluated against provided job requirements
                          </p>
                        </div>

                        <div className="text-center sm:text-right">
                          <span className="text-4xl font-extrabold text-primary-600 dark:text-primary-400">
                            {jdMatchResult.matchScore}%
                          </span>
                        </div>
                      </div>

                      {jdMatchResult.roleFitSummary && (
                        <div className="mt-4">
                          <p className="text-sm text-[var(--text-secondary)] leading-relaxed glass-surface-subtle p-4 rounded-xl">
                            {jdMatchResult.roleFitSummary}
                          </p>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {/* Matched vs Missing Skills Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <Card>
                      <CardHeader>
                        <CardTitle className="text-emerald-600 dark:text-emerald-400">
                          Matched Skills ({jdMatchResult.matchedSkills?.length || 0})
                        </CardTitle>
                        <CardDescription>Requirements present in both your resume and the posting</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="flex flex-wrap gap-2">
                          {jdMatchResult.matchedSkills?.map((s, idx) => (
                            <Badge key={`matched-${s || idx}`} variant="success" size="md">
                              ✓ {s}
                            </Badge>
                          )) || <p className="text-xs text-surface-400">No matching skills identified.</p>}
                        </div>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader>
                        <CardTitle className="text-red-600 dark:text-red-400">
                          Missing Critical Skills ({jdMatchResult.missingCriticalSkills?.length || 0})
                        </CardTitle>
                        <CardDescription>Required competencies in the JD that are not mentioned</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="flex flex-wrap gap-2">
                          {jdMatchResult.missingCriticalSkills?.map((s, idx) => (
                            <Badge key={`missing-${s || idx}`} variant="error" size="md">
                              ✗ {s}
                            </Badge>
                          )) || <p className="text-xs text-emerald-600">All critical skills covered!</p>}
                        </div>
                      </CardContent>
                    </Card>
                  </div>

                  {/* ATS Optimization Recommendations */}
                  {jdMatchResult.atsOptimizationTips && jdMatchResult.atsOptimizationTips.length > 0 && (
                    <Card>
                      <CardHeader>
                        <CardTitle>ATS Screening Optimization Tips</CardTitle>
                        <CardDescription>Tailor your resume wording to increase shortlist probability</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <ul className="space-y-2">
                          {jdMatchResult.atsOptimizationTips.map((tip, idx) => (
                            <li key={`tip-${idx}-${(tip || '').slice(0, 20)}`} className="text-xs sm:text-sm text-surface-700 dark:text-surface-300 flex items-start gap-2.5">
                              <span className="w-5 h-5 rounded-full bg-primary-100 dark:bg-primary-950/60 text-primary-600 dark:text-primary-400 text-xs flex items-center justify-center shrink-0 mt-0.5">
                                {idx + 1}
                              </span>
                              <span>{tip}</span>
                            </li>
                          ))}
                        </ul>
                      </CardContent>
                    </Card>
                  )}
                </div>
              )}
            </TabContent>

            {/* TAB 4: RESUME-TAILORED QUESTIONS */}
            <TabContent value="questions" className="space-y-6">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between">
                  <div>
                    <CardTitle>Resume-Tied Interview Questions</CardTitle>
                    <CardDescription>
                      Probing questions formulated directly from your claimed projects and bullet points.
                    </CardDescription>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={HiOutlineRefresh}
                    loading={generatingQuestions}
                    onClick={() => loadTailoredQuestions()}
                  >
                    Regenerate
                  </Button>
                </CardHeader>

                <CardContent className="space-y-5">
                  {generatingQuestions ? (
                    <div className="py-8">
                      <LoadingSpinner size="md" text="Analyzing bullet points and generating tailored questions..." />
                    </div>
                  ) : questions.length > 0 ? (
                    <div className="space-y-4">
                      {questions.map((q, idx) => (
                        <div
                          key={q.id || idx}
                          className="p-5 rounded-xl glass-surface-subtle space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-primary-600 dark:text-primary-400">
                                Question #{idx + 1}
                              </span>
                              <Badge variant="neutral" size="sm">{q.category || 'Technical'}</Badge>
                              <Badge variant="info" size="sm">{q.difficulty || 'intermediate'}</Badge>
                            </div>

                            <Button
                              variant="primary"
                              size="sm"
                              iconRight={HiOutlineArrowRight}
                              onClick={() => handlePracticeQuestion(q)}
                            >
                              Practice in AI Mock
                            </Button>
                          </div>

                          <p className="text-sm font-semibold text-surface-900 dark:text-white leading-snug">
                            {q.question}
                          </p>

                          {q.resumeContext && (
                            <div className="text-xs text-[var(--text-secondary)] glass-surface-strong p-3 rounded-lg">
                              <span className="font-semibold text-primary-600 dark:text-primary-400">
                                Resume Claim:
                              </span>{' '}
                              "{q.resumeContext}"
                            </div>
                          )}

                          {q.starGuidance && (
                            <div className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 p-2.5 rounded-lg border border-amber-200 dark:border-amber-900">
                              <span className="font-semibold">STAR Guidance:</span> {q.starGuidance}
                            </div>
                          )}

                          {q.expectedTopics && q.expectedTopics.length > 0 && (
                            <div className="flex items-center gap-2 pt-1">
                              <span className="text-[11px] font-semibold text-surface-500 uppercase">
                                Expected Topics:
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {q.expectedTopics.map((top, tIdx) => (
                                  <span
                                    key={tIdx}
                                    className="text-[11px] px-2 py-0.5 rounded bg-[var(--glass-hover)] text-[var(--text-primary)] border border-[var(--glass-border)]"
                                  >
                                    {top}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-10">
                      <HiOutlineLightningBolt className="w-10 h-10 text-surface-300 dark:text-surface-600 mx-auto mb-2" />
                      <p className="text-sm font-semibold text-surface-900 dark:text-white">
                        No Questions Generated Yet
                      </p>
                      <p className="text-xs text-surface-500 dark:text-surface-400 mt-1 max-w-sm mx-auto">
                        Click below to scan your resume's experience and project highlights to create tailored mock interview questions.
                      </p>
                      <div className="mt-4">
                        <Button
                          variant="primary"
                          size="md"
                          onClick={() => loadTailoredQuestions()}
                        >
                          Generate Tailored Questions
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabContent>
          </Tabs>
        </div>
      )}

      {/* VERSION COMPARISON MODAL */}
      {showComparisonModal && comparisonResult && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
          <div className="glass-surface-strong rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--glass-border)]">
              <h3 className="text-lg font-bold text-surface-900 dark:text-white flex items-center gap-2">
                <HiOutlineSwitchHorizontal className="text-primary-600" />
                Resume Version Comparison
              </h3>
              <button
                onClick={() => setShowComparisonModal(false)}
                className="text-surface-400 hover:text-surface-600 dark:hover:text-white text-lg font-bold"
              >
                ✕
              </button>
            </div>

            {/* Score Delta Pill */}
            <div className="p-4 rounded-xl glass-surface-subtle flex items-center justify-between">
              <div>
                <p className="text-xs text-surface-500">
                  Version {comparisonResult.version1.versionNumber} ({comparisonResult.version1.atsScore}/100) → Version {comparisonResult.version2.versionNumber} ({comparisonResult.version2.atsScore}/100)
                </p>
                <h4 className="text-base font-bold text-surface-900 dark:text-white mt-0.5">
                  Net ATS Score Evolution
                </h4>
              </div>
              <div className="text-right">
                <span className={`text-2xl font-extrabold ${comparisonResult.scoreDelta >= 0 ? 'text-emerald-600' : 'text-amber-600'}`}>
                  {comparisonResult.scoreDelta >= 0 ? `+${comparisonResult.scoreDelta}` : comparisonResult.scoreDelta}
                </span>
                <span className="text-xs text-surface-400 block">points</span>
              </div>
            </div>

            {/* Newly Added Skills */}
            {comparisonResult.newlyAddedSkills && comparisonResult.newlyAddedSkills.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-600">
                  Newly Detected Skills in Latest Version ({comparisonResult.newlyAddedSkills.length})
                </h4>
                <div className="flex flex-wrap gap-1.5">
                  {comparisonResult.newlyAddedSkills.map((s, idx) => (
                    <Badge key={idx} variant="success" size="sm">
                      + {s}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            {/* Close Button */}
            <div className="pt-2 flex justify-end">
              <Button
                variant="primary"
                size="sm"
                onClick={() => setShowComparisonModal(false)}
              >
                Done
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
