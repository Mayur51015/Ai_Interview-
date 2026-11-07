import { useState } from 'react';
import {
  Terminal,
  HelpCircle,
  Layers,
  Info,
  Sparkles,
  Trash2,
  Copy,
  Check,
  CheckCircle2,
  AlertCircle,
  Clock,
  Cpu,
  Eye,
} from 'lucide-react';
import InstructionsPanel from './InstructionsPanel';
import VisualizerPanel from './VisualizerPanel';
import HtmlPreview from './HtmlPreview';

/**
 * OutputPanel Component
 * Right panel with tabs for Instructions, Program Output, Input, Details, and Visualizer.
 * Matches the reference layout: Instructions | Program Output | AI Assist / Visualizer.
 */
export default function OutputPanel({
  activeTab,
  setActiveTab,
  output,
  error,
  status,
  elapsedMs,
  memoryUsage,
  engine,
  testResults = [],
  stdin,
  setStdin,
  onClearOutput,
  language,
  sourceCode,
  sampleProblem,
  onSelectProblem,
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    const textToCopy = error ? `${output}\n\n[Error Output]:\n${error}` : output;
    if (textToCopy) {
      navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const isHtmlCss = language.id === 'html' || language.id === 'css';

  return (
    <div className="flex-1 flex flex-col h-full bg-[#16171B] border-l border-[#26272B] overflow-hidden select-none">
      {/* 1. Panel Header Tabs (Direct match to reference screenshot) */}
      <div className="h-9 bg-[#1A1B20] border-b border-[#26272B] px-2 flex items-center justify-between shrink-0 select-none">
        <div className="flex items-center gap-1 overflow-x-auto custom-scrollbar">
          {/* Instructions Tab */}
          <button
            onClick={() => setActiveTab('instructions')}
            className={`h-7 px-3 rounded-t-md flex items-center gap-1.5 text-xs transition-colors border-t-2 ${
              activeTab === 'instructions'
                ? 'bg-[#16171B] text-white border-sky-400 font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#22242A] border-transparent'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5 text-sky-400" />
            <span>Instructions</span>
            <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
          </button>

          {/* Program Output Tab */}
          <button
            onClick={() => setActiveTab('output')}
            className={`h-7 px-3 rounded-t-md flex items-center gap-1.5 text-xs transition-colors border-t-2 ${
              activeTab === 'output'
                ? 'bg-[#16171B] text-white border-emerald-400 font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#22242A] border-transparent'
            }`}
          >
            <Terminal className="w-3.5 h-3.5 text-emerald-400" />
            <span>Program Output</span>
            {error && <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />}
          </button>

          {/* Stdin Input Tab */}
          <button
            onClick={() => setActiveTab('input')}
            className={`h-7 px-3 rounded-t-md flex items-center gap-1.5 text-xs transition-colors border-t-2 ${
              activeTab === 'input'
                ? 'bg-[#16171B] text-white border-amber-400 font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#22242A] border-transparent'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-amber-400" />
            <span>Input (stdin)</span>
            {stdin?.trim() && <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />}
          </button>

          {/* Visualizer / DOM Preview Tab */}
          <button
            onClick={() => setActiveTab('visualizer')}
            className={`h-7 px-3 rounded-t-md flex items-center gap-1.5 text-xs transition-colors border-t-2 ${
              activeTab === 'visualizer'
                ? 'bg-[#16171B] text-white border-purple-400 font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#22242A] border-transparent'
            }`}
          >
            {isHtmlCss ? (
              <Eye className="w-3.5 h-3.5 text-orange-400" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-purple-400" />
            )}
            <span>{isHtmlCss ? 'HTML Preview' : 'Visualizer'}</span>
          </button>

          {/* Execution Details Tab */}
          <button
            onClick={() => setActiveTab('details')}
            className={`h-7 px-2.5 rounded-t-md flex items-center gap-1.5 text-xs transition-colors border-t-2 ${
              activeTab === 'details'
                ? 'bg-[#16171B] text-white border-indigo-400 font-semibold'
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#22242A] border-transparent'
            }`}
            title="Execution Details"
          >
            <Info className="w-3.5 h-3.5 text-indigo-400" />
            <span className="hidden sm:inline">Details</span>
          </button>
        </div>

        {/* Action Buttons for Output */}
        {activeTab === 'output' && (
          <div className="flex items-center gap-1">
            <button
              onClick={handleCopy}
              className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#252830] transition-colors"
              title="Copy Output"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={onClearOutput}
              className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-[#252830] transition-colors"
              title="Clear Output"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* 2. Panel Content Body */}
      <div className="flex-1 overflow-y-auto bg-[#131418] p-4 text-slate-200 custom-scrollbar">
        {/* Tab A: Instructions / Problem Statement */}
        {activeTab === 'instructions' && (
          <InstructionsPanel
            problem={sampleProblem}
            onSelectProblem={onSelectProblem}
            language={language}
          />
        )}

        {/* Tab B: Program Output & Console */}
        {activeTab === 'output' && (
          <div className="space-y-4 font-mono text-xs">
            {/* Header Execution Metrics Bar */}
            {(elapsedMs !== undefined || status) && (
              <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#191A20] border border-[#26272B] text-[11px] text-slate-400">
                <div className="flex items-center gap-3">
                  {status === 'success' && (
                    <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Status: 0 (Accepted)
                    </span>
                  )}
                  {status === 'error' && (
                    <span className="flex items-center gap-1.5 text-rose-400 font-medium">
                      <AlertCircle className="w-3.5 h-3.5" />
                      Status: Error
                    </span>
                  )}
                  {elapsedMs !== undefined && (
                    <span className="flex items-center gap-1 text-slate-300">
                      <Clock className="w-3 h-3 text-slate-400" />
                      {(elapsedMs / 1000).toFixed(3)}s
                    </span>
                  )}
                  {memoryUsage && (
                    <span className="flex items-center gap-1 text-slate-300">
                      <Cpu className="w-3 h-3 text-slate-400" />
                      {memoryUsage}
                    </span>
                  )}
                </div>
                {engine && (
                  <span className="text-[10px] text-slate-400 truncate max-w-[150px]">
                    {engine}
                  </span>
                )}
              </div>
            )}

            {/* Standard Output Console View */}
            {output ? (
              <div className="space-y-2">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                  Standard Output:
                </div>
                <pre className="p-3.5 bg-[#0D0E11] border border-[#22242A] rounded-lg text-emerald-300 whitespace-pre-wrap break-all leading-relaxed font-mono">
                  {output}
                </pre>
              </div>
            ) : null}

            {/* Error Output Console View */}
            {error ? (
              <div className="space-y-2">
                <div className="text-[10px] uppercase tracking-wider text-rose-400 font-semibold flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5" />
                  Compilation / Runtime Error:
                </div>
                <pre className="p-3.5 bg-rose-950/20 border border-rose-900/40 rounded-lg text-rose-300 whitespace-pre-wrap break-all leading-relaxed font-mono">
                  {error}
                </pre>
              </div>
            ) : null}

            {/* Test Case Results if present */}
            {testResults.length > 0 && (
              <div className="space-y-2 pt-2">
                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                  Test Cases ({testResults.filter((t) => t.passed).length}/{testResults.length} Passed):
                </div>
                <div className="space-y-1.5">
                  {testResults.map((t, idx) => (
                    <div
                      key={idx}
                      className={`p-2.5 rounded border text-xs flex items-center justify-between ${
                        t.passed
                          ? 'bg-emerald-950/20 border-emerald-900/40 text-emerald-300'
                          : 'bg-rose-950/20 border-rose-900/40 text-rose-300'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        {t.passed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
                        )}
                        <span>Test Case #{idx + 1}</span>
                      </div>
                      <span className="font-mono text-[11px] text-slate-400">
                        {t.elapsedMs ? `${t.elapsedMs}ms` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Empty State */}
            {!output && !error && (
              <div className="h-64 flex flex-col items-center justify-center text-center text-slate-400 space-y-2">
                <Terminal className="w-8 h-8 text-slate-400" />
                <p className="text-sm font-medium text-slate-400">No output generated yet</p>
                <p className="text-xs text-slate-400 max-w-xs">
                  Press the green <span className="text-emerald-400 font-semibold">Run</span> button or press{' '}
                  <kbd className="px-1.5 py-0.5 bg-[#252830] border border-[#3A3C44] rounded text-[10px] text-slate-300">
                    Ctrl + Enter
                  </kbd>{' '}
                  to compile and execute your code.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Tab C: Standard Input (stdin) */}
        {activeTab === 'input' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                Standard Input (stdin):
              </label>
              <button
                onClick={() => setStdin('')}
                className="text-xs text-slate-400 hover:text-slate-200 transition-colors"
              >
                Clear Input
              </button>
            </div>
            <p className="text-xs text-slate-400">
              Provide input values that your program will read via <code className="text-sky-300 font-mono">input()</code>,{' '}
              <code className="text-sky-300 font-mono">scanf()</code>, or <code className="text-sky-300 font-mono">Scanner</code>.
            </p>
            <textarea
              value={stdin}
              onChange={(e) => setStdin(e.target.value)}
              placeholder="Enter stdin lines here... (e.g. 5&#10;10 20 30)"
              rows={8}
              className="w-full bg-[#0D0E11] border border-[#26272B] rounded-lg p-3 text-xs font-mono text-slate-200 focus:outline-none focus:border-sky-500 transition-colors resize-y custom-scrollbar"
            />
          </div>
        )}

        {/* Tab D: Visualizer / Live DOM Preview */}
        {activeTab === 'visualizer' && (
          isHtmlCss ? (
            <HtmlPreview code={sourceCode} />
          ) : (
            <VisualizerPanel
              code={sourceCode}
              language={language}
              output={output}
            />
          )
        )}

        {/* Tab E: Execution Details */}
        {activeTab === 'details' && (
          <div className="space-y-4 text-xs">
            <div className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
              Sandbox Execution Environment:
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-[#191A20] border border-[#26272B] rounded-lg">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Engine Strategy</div>
                <div className="text-white font-mono mt-1">{engine || 'Remote Judge0 / Isolated Container'}</div>
              </div>
              <div className="p-3 bg-[#191A20] border border-[#26272B] rounded-lg">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">CPU Time Limit</div>
                <div className="text-white font-mono mt-1">5.000s max wall time</div>
              </div>
              <div className="p-3 bg-[#191A20] border border-[#26272B] rounded-lg">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Memory Ceiling</div>
                <div className="text-white font-mono mt-1">128 MB RAM (cgroup limit)</div>
              </div>
              <div className="p-3 bg-[#191A20] border border-[#26272B] rounded-lg">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Output Ceiling</div>
                <div className="text-white font-mono mt-1">64 KB max stdout/stderr</div>
              </div>
            </div>

            <div className="p-3 bg-[#191A20] border border-[#26272B] rounded-lg space-y-1.5 text-slate-300">
              <div className="font-semibold text-white flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                Security & Isolation Guarantees
              </div>
              <p className="text-[11px] leading-relaxed text-slate-400">
                Untrusted code is strictly executed inside isolated ephemeral sandbox containers with non-root UID 65534, dropped capabilities (<code>CAP_DROP=ALL</code>), and network isolation. Host machine filesystem and sockets are unreachable.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
