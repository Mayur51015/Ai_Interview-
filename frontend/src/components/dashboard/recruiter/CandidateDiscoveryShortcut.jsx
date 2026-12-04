import { Link } from 'react-router-dom';
import { Users, Search, ArrowRight, Sparkles } from 'lucide-react';

/**
 * CandidateDiscoveryShortcut Component
 * Clean callout promoting the dedicated Candidate Discovery & Pipeline page.
 * Keeps the Recruiter Dashboard uncluttered while providing direct 1-click access
 * to search, filtering, and candidate dossiers.
 */
export default function CandidateDiscoveryShortcut({ totalCandidates = 0 }) {
  return (
    <div className="glass-card-strong p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-[var(--glass-surface-strong)] border border-[var(--glass-border)] text-[var(--text-primary)]">
            <Sparkles className="w-3 h-3 text-[var(--text-primary)]" />
            Dedicated Candidate Directory
          </div>
          <h2 className="text-lg font-bold text-[var(--text-primary)] tracking-tight">
            Discover & Evaluate Candidates
          </h2>
          <p className="text-xs text-[var(--text-secondary)] max-w-xl leading-relaxed">
            Access the full candidate pipeline with real-time stage tracking, competency scorecards, search by technical role, and deep candidate dossiers.
          </p>
        </div>

        <Link
          to="/recruiter/candidates"
          className="btn-primary px-5 py-2.5 text-xs shrink-0"
        >
          <Search className="w-4 h-4" />
          <span>Open Candidate Discovery</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="pt-3 border-t border-[var(--glass-border)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
        <span className="flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-[var(--text-primary)]" />
          <span>{totalCandidates > 0 ? `${totalCandidates} Registered candidate profiles in platform directory` : 'Registered candidate profiles in platform directory'}</span>
        </span>
        <span className="text-[11px] text-[var(--text-muted)] hidden sm:inline">Filter by Stage • Inspect AI Rubrics • Direct Scheduling</span>
      </div>
    </div>
  );
}
