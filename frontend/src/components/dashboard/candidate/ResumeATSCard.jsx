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
      <div className="glass-card p-5 space-y-3 animate-pulse">
        <div className="w-40 h-5 bg-[var(--glass-hover)] rounded" />
        <div className="w-full h-16 bg-[var(--glass-surface-subtle)] rounded-xl" />
        <div className="w-28 h-4 bg-[var(--glass-hover)] rounded" />
      </div>
    );
  }

  // Handle Failure State
  if (resumeAnalysis?.status === 'FAILED') {
    return (
      <div className="glass-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)] tracking-tight">
              Resume ATS Health
            </h2>
            <p className="text-xs text-red-600 dark:text-red-400 mt-0.5">
              Analysis failed on last upload
            </p>
          </div>
        </div>

        <div className="p-4 bg-red-500/10 border border-red-500/25 rounded-xl space-y-2">
          <p className="text-xs text-red-700 dark:text-red-300">
            {resumeAnalysis.errorMessage || 'Text extraction or parsing could not complete for the uploaded document.'}
          </p>
          <Link
            to="/resume"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-300 hover:underline pt-1"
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
      <div className="glass-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)] tracking-tight">
              Resume ATS Health
            </h2>
            <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">
              AI analysis delayed · Ready for retry
            </p>
          </div>
        </div>

        <div className="p-4 bg-amber-500/10 border border-amber-500/25 rounded-xl space-y-2">
          <p className="text-xs text-amber-700 dark:text-amber-300">
            {resumeAnalysis.failureReason || 'AI provider was momentarily busy during evaluation. Text was extracted.'}
          </p>
          <Link
            to="/resume"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 hover:underline pt-1"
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
      <div className="glass-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)] tracking-tight">
              Resume ATS Health
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Automated Applicant Tracking System screening
            </p>
          </div>
        </div>

        <div className="p-6 text-center border border-dashed border-[var(--glass-border)] rounded-xl space-y-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--glass-hover)] border border-[var(--glass-border)] text-[var(--text-primary)] flex items-center justify-center mx-auto">
            <Upload className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-[var(--text-primary)]">
              No Resume Analyzed
            </h3>
            <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-xs mx-auto leading-relaxed">
              Upload your resume to calculate your ATS match score, identify missing keywords, and get tailored recommendations.
            </p>
          </div>
          <Link
            to="/resume"
            className="btn-primary px-4 py-2 rounded-xl text-xs font-semibold"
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
    if (score >= 65) return 'text-[var(--text-primary)]';
    return 'text-amber-600 dark:text-amber-400';
  };

  const getScoreBadge = (score) => {
    if (score >= 80) return 'Strong ATS Match';
    if (score >= 65) return 'Good Foundation';
    return 'Optimization Needed';
  };

  return (
    <div className="glass-card p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[var(--text-primary)] tracking-tight">
            Resume ATS Health
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Target: <strong className="text-[var(--text-primary)]">{targetRole}</strong>
          </p>
        </div>

        <Link
          to="/resume"
          className="text-xs font-semibold text-[var(--text-primary)] hover:underline flex items-center gap-1"
        >
          <span>Analyzer</span>
          <ArrowRight className="w-3 h-3" />
        </Link>
      </div>

      {/* Score Overview */}
      <div className="p-4 glass-surface-subtle rounded-xl flex items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] block">
            Screening Score
          </span>
          <div className="flex items-baseline gap-1.5">
            <span className={`text-2xl font-bold font-mono tracking-tight ${getScoreColor(atsScore)}`}>
              {atsScore}
            </span>
            <span className="text-xs text-[var(--text-muted)] font-medium">/ 100</span>
          </div>
          <span className="inline-block text-[10px] font-semibold text-[var(--text-secondary)]">
            {getScoreBadge(atsScore)}
          </span>
        </div>

        <div className="w-32">
          <div className="w-full h-2 bg-[var(--glass-hover)] border border-[var(--glass-border)] rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                atsScore >= 80 ? 'bg-emerald-500' : atsScore >= 65 ? 'bg-[var(--btn-primary-bg)]' : 'bg-amber-500'
              }`}
              style={{ width: `${Math.min(100, Math.max(0, atsScore))}%` }}
            />
          </div>
          <span className="text-[10px] text-[var(--text-muted)] block text-right mt-1 truncate">
            {fileName}
          </span>
        </div>
      </div>

      {/* Extracted Skills Chips */}
      {technicalSkills.length > 0 && (
        <div className="space-y-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] block">
            Verified ATS Keywords ({technicalSkills.length})
          </span>
          <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
            {technicalSkills.slice(0, 8).map((skill, idx) => (
              <span
                key={skill ? `skill-${skill}-${idx}` : `skill-idx-${idx}`}
                className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[var(--glass-surface-strong)] border border-[var(--glass-border)] text-[var(--text-primary)] shadow-2xs"
              >
                {skill}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Key Improvement Recommendations */}
      {weaknesses.length > 0 && (
        <div className="p-3 bg-amber-500/10 border border-amber-500/25 rounded-xl space-y-1">
          <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1">
            <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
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
