import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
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
} from 'react-icons/hi';
import { resumeAPI } from '../api';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import { Tabs, TabList, TabTrigger, TabContent } from '../components/ui/Tabs';
import LoadingSpinner from '../components/common/LoadingSpinner';

export default function ResumePage() {
  const navigate = useNavigate();
  const [analysis, setAnalysis] = useState(null);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');

  // Target role configuration
  const [targetRole, setTargetRole] = useState('Full Stack Developer');

  // JD Matcher State
  const [jdText, setJdText] = useState('');
  const [matchingJd, setMatchingJd] = useState(false);
  const [jdMatchResult, setJdMatchResult] = useState(null);

  // Tailored Questions State
  const [questions, setQuestions] = useState([]);
  const [generatingQuestions, setGeneratingQuestions] = useState(false);

  // Load existing analysis on mount
  useEffect(() => {
    let ignore = false;
    async function loadLatest() {
      try {
        const res = await resumeAPI.getLatest();
        if (!ignore && res.data?.success && res.data.data?.analysis) {
          const rec = res.data.data.analysis;
          setAnalysis(rec);
          if (rec.lastJdMatch) setJdMatchResult(rec.lastJdMatch);
          if (rec.tailoredQuestions && rec.tailoredQuestions.length > 0) {
            setQuestions(rec.tailoredQuestions);
          }
          if (rec.targetRole) setTargetRole(rec.targetRole);
        }
      } catch (err) {
        console.warn('No previously analyzed resume found:', err.message);
      } finally {
        if (!ignore) setLoadingInitial(false);
      }
    }
    loadLatest();
    return () => { ignore = true; };
  }, []);

  const handleUpload = async (file) => {
    if (!file) return;
    const ext = file.name.split('.').pop().toLowerCase();
    if (!['pdf', 'docx'].includes(ext)) {
      toast.error('Only PDF and DOCX documents are accepted.');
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
        toast.success('Resume analyzed & securely stored in cloud vault!');

        // Pre-fetch questions in background
        loadTailoredQuestions(newRecord.rawText);
      }
    } catch (e) {
      toast.error(e.response?.data?.message || 'Resume upload and analysis failed.');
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

  const loadTailoredQuestions = async (rawText) => {
    setGeneratingQuestions(true);
    try {
      const res = await resumeAPI.getTailoredQuestions({
        targetRole,
        count: 5,
        resumeText: rawText || analysis?.rawText,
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

  const atsScore = analysis?.atsScore || 0;
  const atsVariant = atsScore >= 80 ? 'success' : atsScore >= 60 ? 'info' : atsScore >= 45 ? 'warning' : 'error';

  return (
    <div className="page-container py-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 animate-fade-in">
      {/* 1. Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-surface-200 dark:border-surface-800">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-bold text-surface-900 dark:text-white tracking-tight">
              AI Resume Intelligence & JD Matcher
            </h1>
            <Badge variant="primary" size="sm">
              Gemini Powered
            </Badge>
          </div>
          <p className="text-sm text-surface-500 dark:text-surface-400 mt-1">
            ATS scoring, structured extraction, Job Description keyword alignment, and resume-tailored interview preparation.
          </p>
        </div>

        {analysis && (
          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              size="md"
              icon={HiOutlineUpload}
              onClick={() => document.getElementById('resume-file-input').click()}
            >
              Upload New Version
            </Button>
          </div>
        )}
      </div>

      {/* 2. Upload Zone (Collapsible or Main if no analysis) */}
      {(!analysis || uploading) && (
        <Card className={`border-2 border-dashed transition-colors ${dragActive ? 'border-primary-500 bg-primary-50/20' : 'border-surface-300 dark:border-surface-700 hover:border-primary-500'}`}>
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
                <div className="py-8">
                  <LoadingSpinner size="lg" text="Uploading to encrypted cloud vault & parsing with Gemini AI..." />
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
                      Supports PDF and DOCX formats up to 10MB. Stored securely in private cloud storage.
                    </p>
                  </div>

                  <div className="max-w-xs mx-auto pt-2">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-surface-500 mb-1 text-left">
                      Target Role
                    </label>
                    <select
                      value={targetRole}
                      onChange={(e) => setTargetRole(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-surface-300 dark:border-surface-700 bg-white dark:bg-surface-900 text-surface-800 dark:text-surface-200 outline-none focus:ring-2 focus:ring-primary-500/20"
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
        accept=".pdf,.docx"
        className="hidden"
        onChange={(e) => handleUpload(e.target.files[0])}
      />

      {/* 3. Interactive Analysis Workspace */}
      {analysis && !uploading && (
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
                        {analysis.candidateInfo?.name || analysis.fileName || 'Candidate Resume'}
                      </h2>
                      <Badge variant="neutral" size="sm">
                        {analysis.targetRole || targetRole}
                      </Badge>
                    </div>
                    <p className="text-xs text-surface-500 dark:text-surface-400 mt-0.5">
                      {analysis.fileName} · {analysis.wordCount} words · {analysis.updatedAt ? `Analyzed on ${new Date(analysis.updatedAt).toLocaleDateString()}` : 'Analyzed recently'}
                    </p>
                    {analysis.fileUrl && (
                      <div className="mt-2">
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
                <div className="flex items-center gap-4 p-4 rounded-xl bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700">
                  <div className="text-right">
                    <p className="text-xs font-semibold uppercase tracking-wider text-surface-500">
                      ATS Readability Score
                    </p>
                    <p className="text-xs text-surface-400 mt-0.5">
                      {atsScore >= 80 ? 'Ready for screening' : 'Optimization advised'}
                    </p>
                  </div>
                  <div className="text-center">
                    <span className="text-3xl font-extrabold text-surface-900 dark:text-white">
                      {atsScore}
                    </span>
                    <span className="text-sm font-semibold text-surface-500">/100</span>
                    <div className="mt-0.5">
                      <Badge variant={atsVariant} size="sm">
                        {atsScore >= 80 ? 'Excellent' : atsScore >= 60 ? 'Strong' : 'Needs Polish'}
                      </Badge>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Navigation Tabs */}
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabList>
              <TabTrigger value="overview">Overview & ATS Audit</TabTrigger>
              <TabTrigger value="matcher">Job Description Matcher</TabTrigger>
              <TabTrigger value="questions">Resume-Tailored Questions ({questions.length})</TabTrigger>
            </TabList>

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
                  const present = analysis.sections?.[key];
                  return (
                    <div
                      key={key}
                      className={`p-4 rounded-xl border flex flex-col items-center text-center transition-all ${
                        present
                          ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-200'
                          : 'bg-surface-50 dark:bg-surface-900 border-surface-200 dark:border-surface-800 text-surface-400'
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
                      {analysis.skills?.technical?.map((skill, idx) => (
                        <Badge key={`tech-${skill || idx}`} variant="primary" size="md">
                          {skill}
                        </Badge>
                      )) || <p className="text-xs text-surface-400">None detected</p>}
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
                <Card className="border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/20 dark:bg-surface-900">
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <HiOutlineCheckCircle className="text-emerald-600 dark:text-emerald-400 w-5 h-5" />
                      <CardTitle>Key Profile Strengths</CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2.5">
                      {analysis.atsFeedback?.strengths?.map((str, i) => (
                        <li key={i} className="text-xs sm:text-sm text-surface-700 dark:text-surface-300 flex items-start gap-2">
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold shrink-0">✓</span>
                          <span>{str}</span>
                        </li>
                      )) || <p className="text-xs text-surface-400">No specific strengths recorded.</p>}
                    </ul>
                  </CardContent>
                </Card>

                <Card className="border-amber-200 dark:border-amber-900/60 bg-amber-50/20 dark:bg-surface-900">
                  <CardHeader>
                    <div className="flex items-center gap-2">
                      <HiOutlineExclamationCircle className="text-amber-600 dark:text-amber-400 w-5 h-5" />
                      <CardTitle>Actionable ATS Enhancements</CardTitle>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <ul className="space-y-2.5">
                      {analysis.atsFeedback?.improvements?.map((imp, i) => (
                        <li key={i} className="text-xs sm:text-sm text-surface-700 dark:text-surface-300 flex items-start gap-2">
                          <span className="text-amber-600 dark:text-amber-400 font-bold shrink-0">→</span>
                          <span>{imp}</span>
                        </li>
                      )) || <p className="text-xs text-surface-400">No improvement points noted.</p>}
                    </ul>
                  </CardContent>
                </Card>
              </div>
            </TabContent>

            {/* TAB 2: JOB DESCRIPTION MATCHER */}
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
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-surface-300 dark:border-surface-700 bg-white dark:bg-surface-900 text-surface-900 dark:text-surface-100 outline-none focus:ring-2 focus:ring-primary-500/20"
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
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-surface-300 dark:border-surface-700 bg-white dark:bg-surface-900 text-surface-900 dark:text-surface-100 outline-none focus:ring-2 focus:ring-primary-500/20 placeholder-surface-400"
                    />
                  </div>
                </CardContent>
              </Card>

              {/* JD Match Results Display */}
              {jdMatchResult && (
                <div className="space-y-6 animate-slide-up">
                  <Card className="border-indigo-100 dark:border-indigo-950">
                    <CardContent className="p-6">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6 pb-4 border-b border-surface-100 dark:border-surface-800">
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
                          <p className="text-sm text-surface-700 dark:text-surface-300 leading-relaxed bg-surface-50 dark:bg-surface-800/40 p-4 rounded-xl border border-surface-200 dark:border-surface-800">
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

            {/* TAB 3: RESUME-TAILORED QUESTIONS */}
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
                          className="p-5 rounded-xl border border-surface-200 dark:border-surface-800 bg-surface-50/50 dark:bg-surface-800/30 space-y-3"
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
                            <div className="text-xs text-surface-600 dark:text-surface-400 bg-white dark:bg-surface-900 p-3 rounded-lg border border-surface-200 dark:border-surface-800">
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
                                    className="text-[11px] px-2 py-0.5 rounded bg-surface-200 dark:bg-surface-700 text-surface-700 dark:text-surface-300"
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
    </div>
  );
}
