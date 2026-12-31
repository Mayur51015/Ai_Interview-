import { useState, useEffect } from 'react';
import { Sparkles, AlertTriangle, ShieldAlert } from 'lucide-react';
import { skillAPI } from '../../api';

export default function CandidateSkillDossier({ candidateId, initialRole = 'Full Stack Developer' }) {
  const [loading, setLoading] = useState(true);
  const [dossier, setDossier] = useState(null);
  const [error, setError] = useState(null);
  const selectedRole = initialRole;

  useEffect(() => {
    if (!candidateId) return;

    let isMounted = true;
    const loadDossier = async () => {
      await Promise.resolve();
      if (!isMounted) return;
      setLoading(true);
      setError(null);

      try {
        const res = await skillAPI.getCandidateProfile(candidateId, { targetRole: selectedRole });
        if (isMounted && res.data?.success) {
          setDossier(res.data.data);
        }
      } catch (err) {
        if (isMounted) {
          console.warn('Could not load candidate skill dossier:', err);
          setError('Skill intelligence dossier not yet generated for this candidate.');
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadDossier();

    return () => {
      isMounted = false;
    };
  }, [candidateId, selectedRole]);

  if (loading) {
    return (
      <div className="p-4 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-color)] space-y-3 animate-pulse">
        <div className="w-36 h-4 bg-[var(--surface-hover)] rounded" />
        <div className="h-16 bg-[var(--surface-hover)] rounded-md" />
      </div>
    );
  }

  if (error || !dossier) {
    return (
      <div className="p-3.5 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-color)] text-xs text-[var(--text-secondary)]">
        <p className="font-semibold text-[var(--text-primary)]">Competency Dossier Pending</p>
        <p className="mt-0.5 text-[11px]">
          Candidate has not yet synced sufficient evidence for an automated ML competency assessment.
        </p>
      </div>
    );
  }

  const { profile, gaps } = dossier;
  const alignmentScore = gaps?.roleAlignmentScore || 0;
  const demonstrated = (profile?.competencies || []).filter((c) => c.classification === 'DEMONSTRATED');
  const criticalGaps = (gaps?.evaluatedRequirements || []).filter((r) => r.status === 'CRITICAL_GAP');

  return (
    <div className="space-y-3 p-3.5 rounded-xl glass-surface-strong border border-[var(--glass-border-strong)]">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-[var(--text-primary)]" />
          <h4 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider">
            Evidence-Based ML Competency Dossier
          </h4>
        </div>
        <div className="flex items-center gap-1 text-xs">
          <span className="text-[11px] text-[var(--text-muted)]">Alignment:</span>
          <span className="font-mono font-bold text-[var(--text-primary)]">{alignmentScore}%</span>
        </div>
      </div>

      {/* Role Gap & Confidence Stats */}
      <div className="grid grid-cols-2 gap-2 text-center text-xs">
        <div className="p-2 rounded-lg glass-surface border border-[var(--glass-border)] shadow-2xs">
          <p className="text-[10px] text-[var(--text-muted)]">Demonstrated Skills</p>
          <p className="text-sm font-bold text-emerald-600 dark:text-emerald-400 font-mono mt-0.5">
            {profile?.demonstratedCount ?? demonstrated.length}
          </p>
        </div>
        <div className="p-2 rounded-lg glass-surface border border-[var(--glass-border)] shadow-2xs">
          <p className="text-[10px] text-[var(--text-muted)]">Critical Gaps</p>
          <p className="text-sm font-bold text-rose-600 dark:text-rose-400 font-mono mt-0.5">
            {gaps?.gapBreakdown?.criticalGapsCount ?? criticalGaps.length}
          </p>
        </div>
      </div>

      {/* Demonstrated Competencies Pills */}
      {demonstrated.length > 0 && (
        <div className="space-y-1">
          <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
            Verified Competencies:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {demonstrated.slice(0, 6).map((s) => (
              <span
                key={s.skillId}
                className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60"
              >
                {s.canonicalName} ({Math.round(s.compositeScore * 100)}%)
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Areas to Probe in Interview */}
      {criticalGaps.length > 0 && (
        <div className="space-y-1 pt-1">
          <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-400 flex items-center gap-1">
            <AlertTriangle className="w-3 h-3" />
            <span>Recommended Interview Focus Areas:</span>
          </p>
          <div className="flex flex-wrap gap-1.5">
            {criticalGaps.slice(0, 4).map((g) => (
              <span
                key={g.skillId}
                className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60"
              >
                {g.canonicalName} (Req: {Math.round(g.requiredProficiency * 100)}%)
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Mandatory Recruiter Notice */}
      <div className="p-2 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/40 text-[10px] text-amber-900 dark:text-amber-300 flex items-start gap-1.5 leading-snug">
        <ShieldAlert className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
        <span>
          Diagnostic advisory only. Never use as an automated hiring decision.
        </span>
      </div>
    </div>
  );
}
