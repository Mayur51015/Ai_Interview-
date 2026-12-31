import { Link } from 'react-router-dom';
import { ArrowRight, Upload, AlertCircle, RefreshCw } from 'lucide-react';

/**
 * ResumeATSCard Component
 */
export default function ResumeATSCard({ resumeAnalysis = null, loading = false }) {
  if (loading) {
    return (
      <div className="erp-card p-5 space-y-3 animate-pulse">
        <div className="w-40 h-5 bg-[var(--surface-hover)] rounded" />
        <div className="w-full h-16 bg-[var(--surface-subtle)] rounded-lg" />
      </div>
    );
  }

  if (resumeAnalysis?.status === 'FAILED') {
    return (
      <div className="erp-card p-5 space-y-3.5">
        <div>
          <h2 className="erp-section-title">Resume ATS Health</h2>
          <p className="text-xs text-red-600 dark:text-red-400 mt-0.5">
            Analysis failed on last upload
          </p>
        </div>

        <div className="p-3.5 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800/40 rounded-lg space-y-2">
          <p className="text-xs text-red-700 dark:text-red-300">
            {resumeAnalysis.errorMessage || 'Text extraction could not complete for the uploaded document.'}
          </p>
          <Link
            to="/resume"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-300 hover:underline"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Re-upload Selectable Resume</span>
          </Link>
        </div>
      </div>
    );
  }

  if (resumeAnalysis?.status === 'RETRYABLE_FAILURE' && !resumeAnalysis.atsScore) {
    return (
      <div className="erp-card p-5 space-y-3.5">
        <div>
          <h2 className="erp-section-title">Resume ATS Health</h2>
          <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">
            AI analysis delayed · Ready for retry
          </p>
        </div>

        <div className="p-3.5 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 rounded-lg space-y-2">
          <p className="text-xs text-amber-700 dark:text-amber-300">
            {resumeAnalysis.failureReason || 'AI service was temporarily busy during evaluation. Extracted text was saved.'}
          </p>
          <Link
            to="/resume"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:underline"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Open Resume &amp; Retry Analysis</span>
          </Link>
        </div>
      </div>
    );
  }

  if (!resumeAnalysis || (!resumeAnalysis.atsScore && !resumeAnalysis.fileName)) {
    return (
      <div className="erp-card p-5 space-y-4">
        <div>
          <h2 className="erp-section-title">Resume ATS Health</h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Automated Applicant Tracking System screening
          </p>
        </div>

        <div className="p-6 text-center border border-dashed border-[var(--border-color)] rounded-lg space-y-3 erp-surface-subtle">
          <div className="w-9 h-9 rounded-lg bg-[var(--accent-subtle)] border border-[var(--accent-border)] text-[var(--accent-primary)] flex items-center justify-center mx-auto">
            <Upload className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-[13px] font-semibold text-[var(--text-primary)]">
              No Resume Analyzed
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-xs mx-auto leading-relaxed">
              Upload your resume to calculate ATS compatibility, extract skills, and receive recommendations.
            </p>
          </div>
          <Link
            to="/resume"
            className="btn-primary px-4 py-2 text-xs font-semibold"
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
    if (score >= 65) return 'text-[var(--accent-primary)]';
    return 'text-amber-600 dark:text-amber-400';
  };

  const getScoreBadge = (score) => {
    if (score >= 80) return 'Strong ATS Match';
    if (score >= 65) return 'Good Foundation';
    return 'Optimization Needed';
  };

  return (
    <div className="erp-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="erp-section-title">Resume ATS Health</h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Target: <strong className="text-[var(--text-primary)] font-semibold">{targetRole}</strong>
          </p>
        </div>

        <Link
          to="/resume"
          className="text-xs font-medium text-[var(--accent-primary)] hover:underline flex items-center gap-1 shrink-0"
        >
          <span>Analyzer</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="p-4 erp-surface-subtle rounded-lg flex items-center justify-between gap-4">
        <div className="space-y-0.5">
          <span className="text-[11px] font-medium text-[var(--text-muted)] block">
            Screening Score
          </span>
          <div className="flex items-baseline gap-1.5">
            <span className={`text-2xl font-semibold font-mono tabular-nums ${getScoreColor(atsScore)}`}>
              {atsScore}
            </span>
            <span className="text-xs text-[var(--text-muted)]">/ 100</span>
          </div>
          <span className="inline-block text-xs font-medium text-[var(--text-secondary)]">
            {getScoreBadge(atsScore)}
          </span>
        </div>

        <div className="w-32">
          <div className="w-full h-2 bg-[var(--surface-hover)] border border-[var(--border-color)] rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                atsScore >= 80 ? 'bg-emerald-500' : atsScore >= 65 ? 'bg-[var(--accent-primary)]' : 'bg-amber-500'
              }`}
              style={{ width: `${Math.min(100, Math.max(0, atsScore))}%` }}
            />
          </div>
          <span className="text-[11px] text-[var(--text-muted)] block text-right mt-1 truncate">
            {fileName}
          </span>
        </div>
      </div>

      {technicalSkills.length > 0 && (
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-[var(--text-muted)] block">
            Verified ATS Keywords ({technicalSkills.length})
          </span>
          <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
            {technicalSkills.slice(0, 8).map((skill, idx) => (
              <span
                key={skill ? `skill-${skill}-${idx}` : `skill-idx-${idx}`}
                className="badge-neutral text-[11px]"
              >
                {skill}
              </span>
            ))}
          </div>
        </div>
      )}

      {weaknesses.length > 0 && (
        <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 rounded-lg space-y-1">
          <span className="text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            Recommended Optimization
          </span>
          <p className="text-xs text-amber-800/90 dark:text-amber-200 leading-relaxed line-clamp-2">
            {weaknesses[0]}
          </p>
        </div>
      )}
    </div>
  );
}
