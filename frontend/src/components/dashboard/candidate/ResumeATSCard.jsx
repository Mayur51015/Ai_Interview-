import { Link } from 'react-router-dom';
import { ArrowRight, Upload, AlertCircle, RefreshCw, CheckCircle2 } from 'lucide-react';

/**
 * ResumeATSCard Component
 * Displays candidate's actual ATS score, parsed skills, and key improvement
 * indicators returned by backend. Shows useful empty state if no resume exists,
 * or failure state if analysis failed.
 */
export default function ResumeATSCard({ resumeAnalysis = null, loading = false }) {
  if (loading) {
    return (
      <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 shadow-2xs space-y-3 animate-pulse">
        <div className="w-40 h-5 bg-surface-200 dark:bg-surface-800 rounded" />
        <div className="w-full h-16 bg-surface-100 dark:bg-surface-800/60 rounded-xl" />
        <div className="w-28 h-4 bg-surface-200 dark:bg-surface-800 rounded" />
      </div>
    );
  }

  // Handle Failure State
  if (resumeAnalysis?.status === 'FAILED') {
    return (
      <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#172033] dark:text-white tracking-tight">
              Resume ATS Health
            </h2>
            <p className="text-xs text-red-600 dark:text-red-400 mt-0.5">
              Analysis failed on last upload
            </p>
          </div>
        </div>

        <div className="p-4 bg-red-50/50 dark:bg-red-950/20 border border-red-200 dark:border-red-800/60 rounded-xl space-y-2">
          <p className="text-xs text-red-800 dark:text-red-300">
            {resumeAnalysis.errorMessage || 'Text extraction or parsing could not complete for the uploaded document.'}
          </p>
          <Link
            to="/resume"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400 hover:underline pt-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Re-upload Selectable Resume</span>
          </Link>
        </div>
      </div>
    );
  }

  // Handle Retryable Failure State without Score
  if (resumeAnalysis?.status === 'RETRYABLE_FAILURE' && !resumeAnalysis.atsScore) {
    return (
      <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#172033] dark:text-white tracking-tight">
              Resume ATS Health
            </h2>
            <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">
              AI analysis delayed · Ready for retry
            </p>
          </div>
        </div>

        <div className="p-4 bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 rounded-xl space-y-2">
          <p className="text-xs text-amber-800 dark:text-amber-300">
            {resumeAnalysis.failureReason || 'AI provider was momentarily busy during evaluation. Text was extracted.'}
          </p>
          <Link
            to="/resume"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400 hover:underline pt-1"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Open Resume & Retry Analysis</span>
          </Link>
        </div>
      </div>
    );
  }

  // Handle Empty State
  if (!resumeAnalysis || (!resumeAnalysis.atsScore && !resumeAnalysis.fileName)) {
    return (
      <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#172033] dark:text-white tracking-tight">
              Resume ATS Health
            </h2>
            <p className="text-xs text-[#64748B] dark:text-surface-400 mt-0.5">
              Automated Applicant Tracking System screening
            </p>
          </div>
        </div>

        <div className="p-6 text-center border border-dashed border-surface-200 dark:border-surface-800 rounded-xl space-y-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#2563EB] flex items-center justify-center mx-auto">
            <Upload className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-[#172033] dark:text-white">
              No Resume Analyzed
            </h3>
            <p className="text-xs text-[#64748B] dark:text-surface-400 mt-1 max-w-xs mx-auto leading-relaxed">
              Upload your resume to calculate your ATS match score, identify missing keywords, and get tailored recommendations.
            </p>
          </div>
          <Link
            to="/resume"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-xs transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Resume</span>
          </Link>
        </div>
      </div>
    );
  }

  const atsScore = resumeAnalysis.atsScore ?? 0;
  const targetRole = resumeAnalysis.targetRole || 'Software Engineer';
  const fileName = resumeAnalysis.fileName || 'Resume Document';
  const technicalSkills = resumeAnalysis.skills?.technical || [];
  const weaknesses = resumeAnalysis.atsFeedback?.improvements || resumeAnalysis.weaknesses || resumeAnalysis.recommendations || [];

  const getScoreColor = (score) => {
    if (score >= 80) return 'text-emerald-600 dark:text-emerald-400';
    if (score >= 65) return 'text-[#2563EB] dark:text-blue-400';
    return 'text-amber-600 dark:text-amber-400';
  };

  const getScoreBadge = (score) => {
    if (score >= 80) return 'Strong ATS Match';
    if (score >= 65) return 'Good Foundation';
    return 'Optimization Needed';
  };

  return (
    <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[#172033] dark:text-white tracking-tight">
            Resume ATS Health
          </h2>
          <p className="text-xs text-[#64748B] dark:text-surface-400 mt-0.5">
            Target: <strong className="text-[#172033] dark:text-white">{targetRole}</strong>
          </p>
        </div>

        <Link
          to="/resume"
          className="text-xs font-semibold text-[#2563EB] dark:text-blue-400 hover:underline flex items-center gap-1"
        >
          <span>Analyzer</span>
          <ArrowRight className="w-3 h-3" />
        </Link>
      </div>

      {/* Score Overview */}
      <div className="p-4 bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700/80 rounded-xl flex items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] dark:text-surface-400 block">
            Screening Score
          </span>
          <div className="flex items-baseline gap-1.5">
            <span className={`text-2xl font-bold font-mono tracking-tight ${getScoreColor(atsScore)}`}>
              {atsScore}
            </span>
            <span className="text-xs text-[#64748B] dark:text-surface-400 font-medium">/ 100</span>
          </div>
          <span className="inline-block text-[10px] font-semibold text-[#64748B] dark:text-surface-400">
            {getScoreBadge(atsScore)}
          </span>
        </div>

        <div className="w-32">
          <div className="w-full h-2 bg-surface-200 dark:bg-surface-700 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                atsScore >= 80 ? 'bg-emerald-500' : atsScore >= 65 ? 'bg-[#2563EB]' : 'bg-amber-500'
              }`}
              style={{ width: `${Math.min(100, Math.max(0, atsScore))}%` }}
            />
          </div>
          <span className="text-[10px] text-slate-400 block text-right mt-1 truncate">
            {fileName}
          </span>
        </div>
      </div>

      {/* Extracted Skills Chips */}
      {technicalSkills.length > 0 && (
        <div className="space-y-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#94A3B8] dark:text-surface-400 block">
            Verified ATS Keywords ({technicalSkills.length})
          </span>
          <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
            {technicalSkills.slice(0, 8).map((skill, idx) => (
              <span
                key={skill ? `skill-${skill}-${idx}` : `skill-idx-${idx}`}
                className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white dark:bg-surface-800 border border-surface-200 dark:border-surface-700 text-[#172033] dark:text-surface-200 shadow-2xs"
              >
                {skill}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Key Improvement Recommendations */}
      {weaknesses.length > 0 && (
        <div className="p-3 bg-amber-50/50 dark:bg-amber-950/30 border border-amber-200/50 dark:border-amber-800/40 rounded-xl space-y-1">
          <span className="text-[11px] font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
            Recommended Optimization:
          </span>
          <p className="text-[11px] text-amber-800/90 dark:text-amber-200 leading-normal line-clamp-2">
            {weaknesses[0]}
          </p>
        </div>
      )}
    </div>
  );
}
