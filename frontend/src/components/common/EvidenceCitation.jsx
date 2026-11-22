import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  Info,
  Quote,
} from 'lucide-react';

/**
 * Extracts normalized textual quote from either string or structured evidence object.
 */
export function getEvidenceText(ev) {
  if (!ev) return '';
  if (typeof ev === 'string') return ev;
  if (typeof ev === 'object' && ev !== null) {
    return ev.excerpt || ev.quote || ev.text || ev.evidence || '';
  }
  return String(ev);
}

/**
 * Extracts metadata (status, validation category, explanation, confidence) from evidence item.
 */
export function getEvidenceMeta(ev) {
  if (!ev || typeof ev !== 'object') {
    return {
      text: typeof ev === 'string' ? ev : '',
      status: null,
      explanation: null,
      verbatim: false,
      confidence: null,
      validation: null,
    };
  }

  const text = ev.excerpt || ev.quote || ev.text || ev.evidence || '';
  const status = ev.status || (ev.verbatimMatch ? 'VERIFIED' : null);
  const explanation = ev.relevanceExplanation || ev.explanation || null;
  const verbatim = Boolean(ev.verbatimMatch);
  const confidence =
    typeof ev.confidence === 'number' && !isNaN(ev.confidence)
      ? Math.round(ev.confidence * 100)
      : null;
  const validation = ev.relevanceValidation || null;

  return { text, status, explanation, verbatim, confidence, validation };
}

/**
 * Renders verified citation and supporting evidence with full support for:
 * - Structured evidence objects ({ excerpt, criterionId, relevanceExplanation, verbatimMatch, relevanceValidation, confidence, status })
 * - Legacy plain text strings ("Candidate quote...")
 * - Null, undefined, empty objects, and edge cases
 */
export default function EvidenceCitation({
  evidence,
  compact = false,
  showExplanation = true,
  className = '',
}) {
  if (!evidence) return null;

  const { text, status, explanation, verbatim, confidence, validation } = getEvidenceMeta(evidence);

  if (!text || !text.trim()) return null;

  // Visual status pill configuration
  const isVerified = status === 'VERIFIED' || validation === 'DEMONSTRATES_COMPETENCY' || verbatim;
  const isPartial = status === 'PARTIALLY_VERIFIED' || validation === 'PARTIAL_DEMONSTRATION' || validation === 'SUPERFICIAL_KEYWORD_DUMP';
  const isRejected = status === 'REJECTED' || validation === 'HALLUCINATED_CITATION' || validation === 'SEMATICALLY_IRRELEVANT' || validation === 'TRIVIAL_FILLER';

  const badgeConfig = isVerified
    ? {
        label: 'Verified Citation',
        icon: CheckCircle2,
        bg: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/40',
      }
    : isPartial
    ? {
        label: 'Partially Verified',
        icon: Clock,
        bg: 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/40',
      }
    : isRejected
    ? {
        label: 'Unverified Citation',
        icon: AlertTriangle,
        bg: 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/40',
      }
    : null;

  if (compact) {
    return (
      <div className={`space-y-1 ${className}`}>
        <div className="flex items-center justify-between gap-1.5 flex-wrap">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] dark:text-surface-400">
            Verified Citation
          </span>
          {badgeConfig && (
            <span
              className={`inline-flex items-center gap-1 text-[9px] font-semibold px-1.5 py-0.5 rounded border ${badgeConfig.bg}`}
              title={explanation || badgeConfig.label}
            >
              <badgeConfig.icon className="w-2.5 h-2.5" />
              <span>{badgeConfig.label}</span>
              {confidence !== null && <span>({confidence}%)</span>}
            </span>
          )}
        </div>
        <p className="text-[11px] italic text-[#334155] dark:text-surface-300 line-clamp-3 leading-relaxed">
          &ldquo;{text}&rdquo;
        </p>
        {showExplanation && explanation && explanation !== text && (
          <p className="text-[10px] text-[#64748B] dark:text-surface-400 leading-normal line-clamp-2">
            {explanation}
          </p>
        )}
      </div>
    );
  }

  return (
    <div
      className={`bg-surface-50 dark:bg-surface-800/60 border-l-4 ${
        isVerified
          ? 'border-l-emerald-500 dark:border-l-emerald-400'
          : isPartial
          ? 'border-l-amber-500 dark:border-l-amber-400'
          : 'border-l-primary-500 dark:border-l-primary-400'
      } border-y border-r border-surface-200 dark:border-surface-700/50 rounded-r-xl p-3.5 shadow-2xs space-y-2 ${className}`}
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#172033] dark:text-surface-200">
          <Quote className="w-3.5 h-3.5 text-primary-500 shrink-0" />
          <span>Verbatim Candidate Citation</span>
        </div>
        {badgeConfig && (
          <span
            className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${badgeConfig.bg}`}
          >
            <badgeConfig.icon className="w-3 h-3" />
            <span>{badgeConfig.label}</span>
            {confidence !== null && <span className="opacity-80">({confidence}%)</span>}
          </span>
        )}
      </div>

      <p className="text-xs sm:text-sm text-[#334155] dark:text-surface-200 italic font-serif leading-relaxed">
        &ldquo;{text}&rdquo;
      </p>

      {showExplanation && explanation && explanation !== text && (
        <div className="pt-1.5 border-t border-surface-200/60 dark:border-surface-700/40 text-[11px] text-[#64748B] dark:text-surface-400 flex items-start gap-1.5">
          <Info className="w-3.5 h-3.5 text-[#64748B] dark:text-surface-400 shrink-0 mt-0.5" />
          <span className="leading-normal">{explanation}</span>
        </div>
      )}
    </div>
  );
}
