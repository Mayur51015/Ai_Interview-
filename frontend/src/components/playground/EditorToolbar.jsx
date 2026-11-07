import { useState } from 'react';
import {
  Play,
  Square,
  Sparkles,
  RotateCcw,
  Settings,
  ChevronDown,
  ExternalLink,
  Code2,
  Sliders,
  Eye,
} from 'lucide-react';

/**
 * EditorToolbar Component
 * Matches the reference screenshot's top bar:
 * - Green Run button with dropdown runnable selector
 * - Active filename pill
 * - Language version badge
 * - Visualize, Reset, Settings, and Viewport controls
 */
export default function EditorToolbar({
  selectedLanguage,
  activeFilename,
  onRun,
  onStop,
  onReset,
  onVisualize,
  onOpenSettings,
  isRunning = false,
  availableRunnables = [],
  onSelectRunnable,
  activeRightTab,
  setActiveRightTab,
}) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const Icon = selectedLanguage.icon;

  const isHtmlCss = selectedLanguage.id === 'html' || selectedLanguage.id === 'css';

  return (
    <div className="h-11 bg-[#1A1B1F] border-b border-[#2A2B30] px-3 flex items-center justify-between shrink-0 select-none z-10 text-slate-200">
      {/* Left Toolbar Controls */}
      <div className="flex items-center gap-2.5">
        {/* 1. Green Run / Stop Button with Dropdown (Direct Match to Reference) */}
        <div className="flex items-center">
          {isRunning ? (
            <button
              onClick={onStop}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-l-md text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-xs transition-colors"
              title="Stop execution"
            >
              <Square className="w-3.5 h-3.5 fill-current animate-pulse" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              onClick={onRun}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-l-md text-xs font-bold bg-[#16A34A] hover:bg-[#15803D] active:scale-95 text-white shadow-xs transition-all"
              title="Execute code (Ctrl+Enter / Cmd+Enter)"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{isHtmlCss ? 'Preview Live' : `Run (${activeFilename})`}</span>
            </button>
          )}

          {/* Target Dropdown Arrow */}
          <div className="relative">
            <button
              onClick={() => setDropdownOpen((prev) => !prev)}
              className="px-2 py-1.5 rounded-r-md text-xs bg-[#15803D] hover:bg-[#166534] text-white border-l border-emerald-700 transition-colors"
              title="Select runnable target"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>

            {dropdownOpen && (
              <div
                className="absolute left-0 mt-1 w-48 bg-[#23252B] border border-[#3A3C44] rounded-md shadow-2xl z-50 py-1"
                onMouseLeave={() => setDropdownOpen(false)}
              >
                <div className="px-3 py-1 text-[10px] uppercase font-semibold text-slate-400 border-b border-[#31333A]">
                  Select Target File
                </div>
                {(availableRunnables.length > 0 ? availableRunnables : [activeFilename]).map((fn) => (
                  <button
                    key={fn}
                    onClick={() => {
                      if (onSelectRunnable) onSelectRunnable(fn);
                      setDropdownOpen(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between ${
                      activeFilename === fn
                        ? 'bg-[#2E313A] text-white font-medium'
                        : 'text-slate-300 hover:bg-[#2C2E36]'
                    }`}
                  >
                    <span className="font-mono truncate">{fn}</span>
                    {activeFilename === fn && (
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 2. Visualize Button */}
        <button
          onClick={onVisualize}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold border transition-all ${
            activeRightTab === 'visualizer' || (isHtmlCss && activeRightTab === 'preview')
              ? 'bg-purple-950/70 text-purple-300 border-purple-600 shadow-xs'
              : 'bg-[#24262C] hover:bg-[#2C2F36] text-purple-300 border-[#383A42]'
          }`}
          title="Visualize Execution Trace & Data Structures"
        >
          <Sparkles className="w-3.5 h-3.5 text-purple-400" />
          <span>{isHtmlCss ? 'Visual DOM' : 'Visualize'}</span>
        </button>

        {/* 3. Reset Code Button */}
        <button
          onClick={onReset}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs text-slate-300 hover:text-white bg-[#24262C] hover:bg-[#2C2F36] border border-[#383A42] transition-colors"
          title="Reset to default starter code"
        >
          <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
          <span className="hidden sm:inline">Reset</span>
        </button>

        {/* 4. Active File Pill */}
        <span className="hidden md:flex items-center gap-1.5 text-xs font-mono text-slate-300 bg-[#24262C] px-2.5 py-1 rounded border border-[#33353D]">
          <Icon className="w-3.5 h-3.5" style={{ color: selectedLanguage.iconColor }} />
          <span>{activeFilename}</span>
        </span>
      </div>

      {/* Right Toolbar Controls */}
      <div className="flex items-center gap-2.5 text-xs">
        {/* Language & Runtime Badge */}
        <div className="hidden sm:flex items-center gap-1.5 text-slate-300 bg-[#24262C] px-2.5 py-1 rounded border border-[#33353D]">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span className="font-medium text-white">{selectedLanguage.displayName}</span>
          <span className="text-[10px] text-slate-400">({selectedLanguage.version})</span>
        </div>

        {/* Environment Status Badge */}
        <span className="hidden lg:inline text-[11px] text-slate-400 font-mono">
          {isHtmlCss
            ? 'Browser Sandbox'
            : selectedLanguage.isExecutable
            ? 'Isolated Container'
            : 'Preview Runtime'}
        </span>

        {/* Settings Gear */}
        <button
          onClick={onOpenSettings}
          className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-[#2C2F36] transition-colors"
          title="Editor Preferences (Font size, Minimap, Tab size)"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
