import { useState } from 'react';
import {
  Code2,
  HelpCircle,
  Sparkles,
  Settings,
  Layers,
  ChevronLeft,
  ChevronRight,
  Terminal,
} from 'lucide-react';
import { LANGUAGES } from './languageConfig';

/**
 * LanguageSidebar Component
 * Fixed vertical sidebar with tool icons, language switcher, and execution status indicator.
 * Strictly adheres to the reference IDE theme.
 */
export default function LanguageSidebar({
  selectedLanguage,
  onSelectLanguage,
  activeRightTab,
  setActiveRightTab,
  onOpenSettings,
  executionStatus = 'ready',
}) {
  const [railExpanded, setRailExpanded] = useState(false);

  return (
    <div className="flex h-full select-none shrink-0 z-20">
      {/* 1. Primary Fixed Icon Rail (48px) */}
      <div className="w-12 bg-[#121316] border-r border-[#26272B] flex flex-col items-center py-3 justify-between shrink-0 text-slate-400">
        {/* Top Tools */}
        <div className="flex flex-col items-center gap-3">
          {/* Language Selector Rail Toggle */}
          <button
            onClick={() => setRailExpanded((prev) => !prev)}
            className={`p-2 rounded-lg transition-colors relative group ${
              railExpanded ? 'text-white bg-[#22242A]' : 'hover:text-white hover:bg-[#1E2024]'
            }`}
            title="Programming Languages (All 12)"
          >
            <Code2 className="w-4 h-4" />
            <span className="sr-only">Toggle Languages</span>
            {/* Tooltip */}
            <div className="absolute left-14 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center z-50 pointer-events-none">
              <span className="bg-[#1E2024] text-white text-xs px-2 py-1 rounded shadow-lg whitespace-nowrap border border-[#33353D]">
                Select Language ({selectedLanguage.displayName})
              </span>
            </div>
          </button>

          {/* Question / Instructions Toggle */}
          <button
            onClick={() => setActiveRightTab('instructions')}
            className={`p-2 rounded-lg transition-colors relative group ${
              activeRightTab === 'instructions'
                ? 'text-sky-400 bg-[#22242A]'
                : 'hover:text-white hover:bg-[#1E2024]'
            }`}
            title="Interview Question & Tasks"
          >
            <HelpCircle className="w-4 h-4" />
            <span className="sr-only">Instructions</span>
            <div className="absolute left-14 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center z-50 pointer-events-none">
              <span className="bg-[#1E2024] text-white text-xs px-2 py-1 rounded shadow-lg whitespace-nowrap border border-[#33353D]">
                Interview Tasks & Instructions
              </span>
            </div>
          </button>

          {/* Output / Console Toggle */}
          <button
            onClick={() => setActiveRightTab('output')}
            className={`p-2 rounded-lg transition-colors relative group ${
              activeRightTab === 'output'
                ? 'text-emerald-400 bg-[#22242A]'
                : 'hover:text-white hover:bg-[#1E2024]'
            }`}
            title="Program Output & Console"
          >
            <Terminal className="w-4 h-4" />
            <span className="sr-only">Output</span>
            <div className="absolute left-14 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center z-50 pointer-events-none">
              <span className="bg-[#1E2024] text-white text-xs px-2 py-1 rounded shadow-lg whitespace-nowrap border border-[#33353D]">
                Execution Output & Console
              </span>
            </div>
          </button>

          {/* Code Visualizer Toggle */}
          <button
            onClick={() => setActiveRightTab('visualizer')}
            className={`p-2 rounded-lg transition-colors relative group ${
              activeRightTab === 'visualizer'
                ? 'text-purple-400 bg-[#22242A]'
                : 'hover:text-white hover:bg-[#1E2024]'
            }`}
            title="Algorithm & AST Visualizer"
          >
            <Sparkles className="w-4 h-4" />
            <span className="sr-only">Visualizer</span>
            <div className="absolute left-14 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center z-50 pointer-events-none">
              <span className="bg-[#1E2024] text-white text-xs px-2 py-1 rounded shadow-lg whitespace-nowrap border border-[#33353D]">
                Interactive Visualizer & Execution Trace
              </span>
            </div>
          </button>

          {/* Stdin Input Toggle */}
          <button
            onClick={() => setActiveRightTab('input')}
            className={`p-2 rounded-lg transition-colors relative group ${
              activeRightTab === 'input'
                ? 'text-amber-400 bg-[#22242A]'
                : 'hover:text-white hover:bg-[#1E2024]'
            }`}
            title="Standard Input (stdin)"
          >
            <Layers className="w-4 h-4" />
            <span className="sr-only">Standard Input</span>
            <div className="absolute left-14 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center z-50 pointer-events-none">
              <span className="bg-[#1E2024] text-white text-xs px-2 py-1 rounded shadow-lg whitespace-nowrap border border-[#33353D]">
                Standard Input (stdin)
              </span>
            </div>
          </button>
        </div>

        {/* Bottom Tools & Status Indicator */}
        <div className="flex flex-col items-center gap-3">
          {/* Settings Trigger */}
          <button
            onClick={onOpenSettings}
            className="p-2 rounded-lg hover:text-white hover:bg-[#1E2024] transition-colors relative group"
            title="Editor Settings"
          >
            <Settings className="w-4 h-4" />
            <div className="absolute left-14 top-1/2 -translate-y-1/2 hidden group-hover:flex items-center z-50 pointer-events-none">
              <span className="bg-[#1E2024] text-white text-xs px-2 py-1 rounded shadow-lg whitespace-nowrap border border-[#33353D]">
                Editor Settings
              </span>
            </div>
          </button>

          {/* Execution Status Dot */}
          <div
            className="flex items-center justify-center p-1.5"
            title={`Status: ${executionStatus === 'running' ? 'Executing' : 'Ready'}`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                executionStatus === 'running'
                  ? 'bg-amber-400 animate-ping'
                  : executionStatus === 'error'
                  ? 'bg-rose-500'
                  : 'bg-emerald-400'
              }`}
            />
          </div>
        </div>
      </div>

      {/* 2. Secondary Language Selection Rail (Expandable / Scrollable) */}
      {railExpanded && (
        <div className="w-56 bg-[#18191D] border-r border-[#26272B] flex flex-col h-full shadow-2xl animate-in fade-in slide-in-from-left-2 duration-150">
          {/* Rail Header */}
          <div className="px-3.5 py-2.5 border-b border-[#26272B] flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
              Languages ({LANGUAGES.length})
            </span>
            <button
              onClick={() => setRailExpanded(false)}
              className="text-slate-400 hover:text-white p-1 rounded hover:bg-[#25272D]"
              title="Collapse"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Scrollable Language List */}
          <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5 custom-scrollbar">
            {LANGUAGES.map((lang) => {
              const Icon = lang.icon;
              const isSelected = selectedLanguage.id === lang.id;
              return (
                <button
                  key={lang.id}
                  onClick={() => {
                    onSelectLanguage(lang);
                    setRailExpanded(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-md text-xs transition-all text-left group ${
                    isSelected
                      ? 'bg-[#252830] text-white font-medium shadow-xs border-l-2 border-sky-400'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-[#202227]'
                  }`}
                >
                  <div
                    className="w-5 h-5 flex items-center justify-center rounded shrink-0"
                    style={{ color: lang.iconColor }}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="truncate font-medium">{lang.displayName}</div>
                    <div className="text-[10px] text-slate-400 truncate">{lang.version}</div>
                  </div>
                  {isSelected && (
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Rail Footer */}
          <div className="p-2 border-t border-[#26272B] bg-[#141518] text-[10px] text-slate-400 text-center">
            Isolated Sandbox Environment
          </div>
        </div>
      )}
    </div>
  );
}
