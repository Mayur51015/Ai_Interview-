import { useState } from 'react';
import { ExternalLink, CheckSquare, BookOpen, ChevronDown, Sparkles } from 'lucide-react';
import { SAMPLE_PROBLEMS } from './languageConfig';

/**
 * InstructionsPanel Component
 * Renders problem description, tasks, and constraints matching the reference screenshot.
 */
export default function InstructionsPanel({ problem, onSelectProblem, language }) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const currentProblem = problem || SAMPLE_PROBLEMS[0];

  return (
    <div className="space-y-5 text-slate-200 select-text">
      {/* 1. Header with Problem Switcher */}
      <div className="flex items-center justify-between pb-3 border-b border-[#26272B]">
        <div className="relative">
          <button
            onClick={() => setDropdownOpen((prev) => !prev)}
            className="flex items-center gap-2 text-sm font-bold text-white hover:text-sky-300 transition-colors"
          >
            <span>{currentProblem.title}</span>
            <ChevronDown className="w-4 h-4 text-slate-400" />
          </button>

          {dropdownOpen && (
            <div
              className="absolute left-0 mt-2 w-72 bg-[#22242B] border border-[#3A3C44] rounded-lg shadow-2xl z-50 py-1.5"
              onMouseLeave={() => setDropdownOpen(false)}
            >
              <div className="px-3 py-1 text-[10px] font-semibold text-slate-400 uppercase tracking-wider border-b border-[#2F3138]">
                Select Practice Problem
              </div>
              {SAMPLE_PROBLEMS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    if (onSelectProblem) onSelectProblem(p);
                    setDropdownOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 text-xs flex flex-col gap-0.5 ${
                    currentProblem.id === p.id
                      ? 'bg-[#2A2D37] text-white font-medium'
                      : 'text-slate-300 hover:bg-[#282B33]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{p.title}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                        p.difficulty === 'Easy'
                          ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-800'
                          : p.difficulty === 'Medium'
                          ? 'bg-amber-950/60 text-amber-300 border border-amber-800'
                          : 'bg-rose-950/60 text-rose-300 border border-rose-800'
                      }`}
                    >
                      {p.difficulty}
                    </span>
                  </div>
                  <span className="text-[10px] text-slate-400">{p.category}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <span className="flex items-center gap-1.5 text-xs text-sky-400 hover:text-sky-300 cursor-pointer">
          <BookOpen className="w-3.5 h-3.5" />
          <span>Meta CoderPad</span>
        </span>
      </div>

      {/* 2. Welcome Banner (Direct Match to Screenshot) */}
      <div className="p-3.5 bg-[#1A1C22] border border-[#2D3039] rounded-xl text-xs leading-relaxed text-slate-300 space-y-2">
        <p>
          Welcome to your <strong className="text-white">Meta practice interview</strong>. Use this session to
          familiarize yourself with the CoderPad environment that you will be using in your AI-Enabled SWE Coding
          interview. We've included a sample question, so that you have the option of experiencing the platform in a
          realistic way.
        </p>
      </div>

      {/* 3. The Puzzle & Description */}
      <div className="space-y-3">
        <h3 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
          <span>{currentProblem.title}</span>
        </h3>
        <div className="text-xs leading-relaxed text-slate-300 whitespace-pre-line space-y-2">
          {currentProblem.description}
        </div>
      </div>

      {/* 4. Your Tasks (Direct Match to Reference Checklist) */}
      {currentProblem.tasks && (
        <div className="space-y-2.5 pt-2 border-t border-[#26272B]">
          <h4 className="text-sm font-bold text-white flex items-center gap-2">
            <CheckSquare className="w-4 h-4 text-emerald-400" />
            <span>Your Tasks</span>
          </h4>
          <ol className="space-y-2 text-xs text-slate-300 list-decimal list-inside pl-1">
            {currentProblem.tasks.map((task, idx) => (
              <li key={idx} className="leading-relaxed">
                <span>{task}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* 5. AI Assistant Tip */}
      <div className="p-3 bg-purple-950/20 border border-purple-900/40 rounded-lg text-xs text-purple-300 flex items-start gap-2.5">
        <Sparkles className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <strong className="text-purple-200">Interactive Visualizer:</strong> Use the{' '}
          <strong className="text-white">Visualize</strong> button in the top toolbar to trace algorithms, inspect memory
          states, or preview live HTML/CSS output.
        </div>
      </div>
    </div>
  );
}
