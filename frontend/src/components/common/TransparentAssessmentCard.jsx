import {
  HiOutlineClipboardCheck,
  HiOutlineLightBulb,
  HiOutlineSparkles,
  HiOutlineCheckCircle,
  HiOutlineQuestionMarkCircle,
  HiOutlineDocumentText,
} from 'react-icons/hi';

/**
 * Displays the structured 7-field transparent evaluation criteria returned for
 * adaptive answers so assessments are never reduced to an opaque numeric score.
 */
export default function TransparentAssessmentCard({ assessment, compact = false }) {
  if (!assessment || !assessment.assessmentReason) return null;

  const evidenceList = Array.isArray(assessment.candidateResponseEvidence)
    ? assessment.candidateResponseEvidence.filter(Boolean)
    : [];

  return (
    <div
      className={`erp-card border border-[var(--border-color)] ${
        compact ? 'p-3.5 space-y-2.5 bg-[var(--surface-subtle)]' : 'p-5 sm:p-6 space-y-4'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-color)]">
        <div className="flex items-center gap-2">
          <HiOutlineClipboardCheck className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
          <h4 className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-[var(--text-primary)]">
            Transparent Evaluation Criteria
          </h4>
        </div>
        {assessment.competency && (
          <span className="text-[11px] font-medium px-2.5 py-0.5 rounded bg-[var(--accent-subtle)] text-[var(--accent-primary)] border border-[var(--accent-border)]">
            Competency: {assessment.competency}
          </span>
        )}
      </div>

      {/* 7-Field Grid */}
      <div className="grid sm:grid-cols-2 gap-3 text-xs">
        <div className="p-3 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)]">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] block mb-1">
            Evaluation Criterion
          </span>
          <p className="text-[var(--text-primary)] leading-relaxed font-medium">
            {assessment.evaluationCriterion || 'Role-calibrated rubric alignment'}
          </p>
        </div>

        <div className="p-3 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)]">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] block mb-1 flex items-center gap-1">
            <HiOutlineSparkles className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            Reason for Assessment
          </span>
          <p className="text-[var(--text-secondary)] leading-relaxed">
            {assessment.assessmentReason}
          </p>
        </div>

        <div className="p-3 rounded-md bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/50">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400 block mb-1 flex items-center gap-1">
            <HiOutlineCheckCircle className="w-3.5 h-3.5" />
            Identified Strength
          </span>
          <p className="text-[var(--text-primary)] leading-relaxed">
            {assessment.identifiedStrength}
          </p>
        </div>

        <div className="p-3 rounded-md bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/50">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400 block mb-1 flex items-center gap-1">
            <HiOutlineLightBulb className="w-3.5 h-3.5" />
            Improvement Area
          </span>
          <p className="text-[var(--text-primary)] leading-relaxed">
            {assessment.improvementArea}
          </p>
        </div>
      </div>

      {/* Candidate Response Evidence */}
      <div className="p-3 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] text-xs">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)] block mb-1 flex items-center gap-1">
          <HiOutlineDocumentText className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
          Candidate Response Evidence
        </span>
        {evidenceList.length > 0 ? (
          <ul className="space-y-1 text-[var(--text-secondary)] list-disc list-inside">
            {evidenceList.map((ev, idx) => (
              <li key={idx} className="leading-relaxed">
                &ldquo;{ev}&rdquo;
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[var(--text-muted)] italic">
            No verifiable verbatim excerpt extracted from this answer.
          </p>
        )}
      </div>

      {/* Suggested Next Question */}
      {assessment.suggestedNextQuestion && (
        <div className="p-3 rounded-md bg-[var(--accent-subtle)] border border-[var(--accent-border)] text-xs">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--accent-primary)] block mb-1 flex items-center gap-1">
            <HiOutlineQuestionMarkCircle className="w-3.5 h-3.5" />
            Suggested Next / Follow-up Question
          </span>
          <p className="text-[var(--text-primary)] leading-relaxed font-medium">
            {assessment.suggestedNextQuestion}
          </p>
        </div>
      )}
    </div>
  );
}
