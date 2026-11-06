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
    <div className="bg-gradient-to-br from-blue-50/80 via-white to-slate-50 dark:from-blue-950/20 dark:via-surface-900 dark:to-surface-900 border border-blue-200/60 dark:border-blue-900/40 rounded-2xl p-6 shadow-2xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-blue-100 text-[#1E3A5F] dark:bg-blue-900/50 dark:text-blue-300">
            <Sparkles className="w-3 h-3 text-[#2563EB]" />
            Dedicated Candidate Directory
          </div>
          <h2 className="text-lg font-bold text-[#172033] dark:text-white tracking-tight">
            Discover & Evaluate Candidates
          </h2>
          <p className="text-xs text-[#64748B] dark:text-surface-400 max-w-xl leading-relaxed">
            Access the full candidate pipeline with real-time stage tracking, competency scorecards, search by technical role, and deep candidate dossiers.
          </p>
        </div>

        <Link
          to="/recruiter/candidates"
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-xs transition-colors shrink-0"
        >
          <Search className="w-4 h-4" />
          <span>Open Candidate Discovery</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="pt-3 border-t border-blue-100/60 dark:border-blue-950/60 flex items-center justify-between text-xs text-[#64748B] dark:text-surface-400">
        <span className="flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-[#2563EB]" />
          <span>{totalCandidates > 0 ? `${totalCandidates} Registered candidate profiles in platform directory` : 'Registered candidate profiles in platform directory'}</span>
        </span>
        <span className="text-[11px] text-[#94A3B8] hidden sm:inline">Filter by Stage • Inspect AI Rubrics • Direct Scheduling</span>
      </div>
    </div>
  );
}
