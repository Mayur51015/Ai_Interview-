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
    <section id="tracks" className="scroll-mt-20 py-20 lg:py-24 bg-white border-b border-surface-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Reveal>
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
            <div className="max-w-2xl">
              <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-[#F5F7FA] text-[#1E3A5F] border border-surface-200 mb-4">
                Dual-Track Intelligence
              </span>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#172033] tracking-tight">
                Questions & Evaluation That Adapt to Your Track and Experience
              </h2>
              <p className="mt-3.5 text-base text-[#475569] leading-relaxed">
                Switch between Technical and Non-Technical career tracks—or adjust experience tier—to preview how MaVi calibrates interview prompts, follow-ups, and rubric weights.
              </p>
            </div>

            {/* Track Switcher */}
            <div
              role="tablist"
              aria-label="Career track selector"
              className="inline-flex p-1 rounded-xl bg-[#F5F7FA] border border-surface-200 self-start lg:self-auto"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTrack === 'TECHNICAL'}
                onClick={() => setActiveTrack('TECHNICAL')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold transition-all duration-150 ${
                  activeTrack === 'TECHNICAL'
                    ? 'bg-[#1E3A5F] text-white shadow-xs'
                    : 'text-[#475569] hover:text-[#172033]'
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
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold transition-all duration-150 ${
                  activeTrack === 'NON_TECHNICAL'
                    ? 'bg-[#1E3A5F] text-white shadow-xs'
                    : 'text-[#475569] hover:text-[#172033]'
                }`}
              >
                <Briefcase className="w-4 h-4" />
                <span>Non-Technical Track</span>
              </button>
            </div>
          </div>
        </Reveal>

        {/* Two Track Overview Cards + Live Adaptation Panel */}
        <Reveal delay={0.05}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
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
                    className={`text-left rounded-2xl border p-5 sm:p-6 transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 ${
                      isSelected
                        ? 'bg-[#F8FAFC] border-[#2563EB] ring-1 ring-[#2563EB]/20 shadow-sm'
                        : 'bg-white border-surface-200 hover:border-surface-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                            isSelected
                              ? 'bg-[#2563EB] text-white border-[#2563EB]'
                              : 'bg-[#F5F7FA] text-[#1E3A5F] border-surface-200'
                          }`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="font-display text-base sm:text-lg font-bold text-[#172033]">
                            {track.title}
                          </h3>
                          <p className="text-xs text-[#64748B]">{track.subtitle}</p>
                        </div>
                      </div>
                      {isSelected && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-blue-50 text-[#2563EB] border border-blue-200 shrink-0">
                          Active Preview
                        </span>
                      )}
                    </div>

                    <p className="mt-3.5 text-sm text-[#475569] leading-relaxed">
                      {track.summary}
                    </p>

                    <div className="mt-4 pt-3.5 border-t border-surface-200/80 flex flex-wrap gap-1.5">
                      {track.roles.map((role) => (
                        <span
                          key={role}
                          className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-white text-[#475569] border border-surface-200"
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
            <div className="lg:col-span-7 rounded-2xl border border-surface-200 bg-[#F5F7FA] p-5 sm:p-7 flex flex-col justify-between">
              <div className="space-y-5">
                {/* Experience Selector */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-surface-200">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#1E3A5F]">
                    <SlidersHorizontal className="w-4 h-4 text-[#2563EB]" />
                    <span>Calibration by Experience Tier</span>
                  </div>

                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Experience level selector">
                    {EXPERIENCE_LEVELS.map((lvl) => (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => setActiveExperience(lvl.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                          activeExperience === lvl.id
                            ? 'bg-white text-[#2563EB] border-[#2563EB] shadow-2xs'
                            : 'bg-white/70 text-[#475569] border-surface-200 hover:bg-white hover:text-[#172033]'
                        }`}
                      >
                        {lvl.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Metadata Badges */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl bg-white border border-surface-200 p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Example Target Role
                    </p>
                    <p className="mt-1 text-sm font-bold text-[#172033]">
                      {tierConfig.targetRoleExample}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white border border-surface-200 p-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Calibration Focus
                    </p>
                    <p className="mt-1 text-sm font-bold text-[#1E3A5F]">
                      {tierConfig.difficultyLabel}
                    </p>
                  </div>
                </div>

                {/* Sample Adapted Question Box */}
                <div className="rounded-xl bg-white border border-surface-200 p-4 sm:p-5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB]">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Adapted Interview Prompt</span>
                    </span>
                    <span className="text-[11px] font-medium text-[#64748B]">
                      {tierConfig.focusLabel}
                    </span>
                  </div>
                  <p className="text-sm sm:text-[15px] font-medium text-[#172033] leading-relaxed">
                    “{tierConfig.sampleQuestion}”
                  </p>
                  <p className="text-xs text-[#64748B] pt-1 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Adaptive follow-up engine: {tierConfig.followUpStrategy}</span>
                  </p>
                </div>

                {/* Dimensioned Rubric Matrix */}
                <div className="rounded-xl bg-white border border-surface-200 p-4 sm:p-5">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Scale className="w-4 h-4 text-[#1E3A5F]" />
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[#172033]">
                        {tierConfig.rubricName}
                      </h4>
                    </div>
                    <span className="text-[11px] font-mono text-[#64748B]">
                      Total Weight: 100%
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {tierConfig.criteria.map((c) => (
                      <div
                        key={c.name}
                        className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#F8FAFC] border border-surface-200/80 text-xs"
                      >
                        <span className="font-medium text-[#172033]">{c.name}</span>
                        <span className="font-mono font-bold text-[#2563EB]">{c.weight}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Included Modalities Strip */}
              <div className="mt-4 pt-4 border-t border-surface-200 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-[#64748B] mr-1">
                  Supported sessions:
                </span>
                {trackConfig.modalities.map((mod) => (
                  <span
                    key={mod}
                    className="px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-white text-[#1E3A5F] border border-surface-200"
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
