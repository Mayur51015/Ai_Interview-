import { useState } from 'react';
import {
  Briefcase,
  Code2,
  SlidersHorizontal,
  Sparkles,
  Scale,
  CheckCircle2,
} from 'lucide-react';
import Reveal from './Reveal';
import { CAREER_TRACK_CONFIGS, EXPERIENCE_LEVELS } from './landingData';

/**
 * Career Tracks Section (#tracks)
 * Demonstrates dynamically how MaVi adapts questions, competencies,
 * and evaluation rubric weights to Career Track and Experience Tier.
 */
export default function CareerTracksSection() {
  const [activeTrack, setActiveTrack] = useState('TECHNICAL');
  const [activeExperience, setActiveExperience] = useState('EXPERIENCED');

  const trackConfig = CAREER_TRACK_CONFIGS[activeTrack];
  const tierConfig = trackConfig.tiers[activeExperience];

  return (
    <section id="tracks" className="scroll-mt-16 py-16 lg:py-20 bg-[var(--surface-card)] border-b border-[var(--border-color)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-8">
            <div className="max-w-2xl">
              <span className="badge-primary mb-3">
                Dual-Track Intelligence
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
                Questions &amp; Evaluation That Adapt to Your Track and Experience
              </h2>
              <p className="mt-2.5 text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
                Switch between Technical and Non-Technical career tracks—or adjust experience tier—to preview how MaVi calibrates interview prompts, follow-ups, and rubric weights.
              </p>
            </div>

            {/* Track Switcher */}
            <div
              role="tablist"
              aria-label="Career track selector"
              className="inline-flex p-1 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-color)] self-start lg:self-auto"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTrack === 'TECHNICAL'}
                onClick={() => setActiveTrack('TECHNICAL')}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors ${
                  activeTrack === 'TECHNICAL'
                    ? 'bg-[var(--btn-primary-bg)] text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Code2 className="w-4 h-4" />
                <span>Technical Track</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTrack === 'NON_TECHNICAL'}
                onClick={() => setActiveTrack('NON_TECHNICAL')}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold transition-colors ${
                  activeTrack === 'NON_TECHNICAL'
                    ? 'bg-[var(--btn-primary-bg)] text-white'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Briefcase className="w-4 h-4" />
                <span>Non-Technical Track</span>
              </button>
            </div>
          </div>
        </Reveal>

        {/* Two Track Overview Cards + Live Adaptation Panel */}
        <Reveal delay={0.04}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left Track Cards Column */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              {Object.values(CAREER_TRACK_CONFIGS).map((track) => {
                const isSelected = track.id === activeTrack;
                const Icon = track.id === 'TECHNICAL' ? Code2 : Briefcase;

                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => setActiveTrack(track.id)}
                    className={`text-left rounded-lg border p-5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/40 ${
                      isSelected
                        ? 'bg-[var(--surface-card)] border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)] shadow-erp'
                        : 'bg-[var(--surface-subtle)] border-[var(--border-color)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center border ${
                            isSelected
                              ? 'bg-[var(--btn-primary-bg)] text-white border-transparent'
                              : 'bg-[var(--surface-card)] text-[var(--text-primary)] border-[var(--border-color)]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="erp-card-title">
                            {track.title}
                          </h3>
                          <p className="text-xs text-[var(--text-muted)]">{track.subtitle}</p>
                        </div>
                      </div>
                      {isSelected && (
                        <span className="badge-primary shrink-0">
                          Active Preview
                        </span>
                      )}
                    </div>

                    <p className="mt-3 text-[13px] text-[var(--text-secondary)] leading-relaxed">
                      {track.summary}
                    </p>

                    <div className="mt-3.5 pt-3 border-t border-[var(--border-color)] flex flex-wrap gap-1.5">
                      {track.roles.map((role) => (
                        <span
                          key={role}
                          className="px-2 py-0.5 rounded text-[11px] font-medium bg-[var(--surface-card)] text-[var(--text-secondary)] border border-[var(--border-color)]"
                        >
                          {role}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right Interactive Calibration Preview Panel */}
            <div className="lg:col-span-7 erp-card p-5 sm:p-6 flex flex-col justify-between shadow-erp">
              <div className="space-y-4">
                {/* Experience Selector */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-[var(--border-color)]">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                    <SlidersHorizontal className="w-4 h-4 text-[var(--accent-primary)]" />
                    <span>Calibration by Experience Tier</span>
                  </div>

                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Experience level selector">
                    {EXPERIENCE_LEVELS.map((lvl) => (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => setActiveExperience(lvl.id)}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors ${
                          activeExperience === lvl.id
                            ? 'bg-[var(--btn-primary-bg)] text-white border-transparent'
                            : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] border-[var(--border-color)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {lvl.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Metadata Badges */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Example Target Role
                    </p>
                    <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                      {tierConfig.targetRoleExample}
                    </p>
                  </div>
                  <div className="rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Calibration Focus
                    </p>
                    <p className="mt-1 text-sm font-semibold text-[var(--text-primary)]">
                      {tierConfig.difficultyLabel}
                    </p>
                  </div>
                </div>

                {/* Sample Adapted Question Box */}
                <div className="rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                      <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                      <span>Adapted Interview Prompt</span>
                    </span>
                    <span className="text-[11px] font-medium text-[var(--text-muted)]">
                      {tierConfig.focusLabel}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-[var(--text-primary)] leading-relaxed">
                    “{tierConfig.sampleQuestion}”
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] pt-1 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>Adaptive follow-up engine: {tierConfig.followUpStrategy}</span>
                  </p>
                </div>

                {/* Dimensioned Rubric Matrix */}
                <div className="rounded-md bg-[var(--surface-subtle)] border border-[var(--border-color)] p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Scale className="w-4 h-4 text-[var(--accent-primary)]" />
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-primary)]">
                        {tierConfig.rubricName}
                      </h4>
                    </div>
                    <span className="text-[11px] font-mono text-[var(--text-muted)]">
                      Total Weight: 100%
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {tierConfig.criteria.map((c) => (
                      <div
                        key={c.name}
                        className="flex items-center justify-between px-3 py-2 rounded-md bg-[var(--surface-card)] border border-[var(--border-color)] text-xs"
                      >
                        <span className="font-medium text-[var(--text-primary)]">{c.name}</span>
                        <span className="font-mono font-semibold text-[var(--accent-primary)]">{c.weight}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Included Modalities Strip */}
              <div className="mt-4 pt-3.5 border-t border-[var(--border-color)] flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-[var(--text-muted)] mr-1">
                  Supported sessions:
                </span>
                {trackConfig.modalities.map((mod) => (
                  <span
                    key={mod}
                    className="px-2.5 py-0.5 rounded text-[11px] font-medium bg-[var(--surface-subtle)] text-[var(--text-primary)] border border-[var(--border-color)]"
                  >
                    {mod}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
