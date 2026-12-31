import { Link } from 'react-router-dom';
import { Users, Search, ArrowRight } from 'lucide-react';

/**
 * CandidateDiscoveryShortcut Component
 */
export default function CandidateDiscoveryShortcut({ totalCandidates = 0 }) {
  return (
    <div className="erp-card p-5 space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <span className="badge-primary">
            Candidate Directory
          </span>
          <h2 className="erp-section-title pt-0.5">
            Discover &amp; Evaluate Candidates
          </h2>
          <p className="text-xs text-[var(--text-secondary)] max-w-xl leading-relaxed">
            Access the full candidate pipeline with stage tracking, competency scorecards, role search, and detailed candidate dossiers.
          </p>
        </div>

        <Link
          to="/recruiter/candidates"
          className="btn-primary px-4 py-2 text-xs shrink-0"
        >
          <Search className="w-4 h-4" />
          <span>Open Candidate Pipeline</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="pt-3 border-t border-[var(--border-color)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
        <span className="flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
          <span>{totalCandidates > 0 ? `${totalCandidates} registered candidate profiles in directory` : 'Registered candidate profiles in directory'}</span>
        </span>
        <span className="text-[11px] text-[var(--text-muted)] hidden sm:inline">Filter by Stage · Inspect AI Rubrics · Schedule Interviews</span>
      </div>
    </div>
  );
}
