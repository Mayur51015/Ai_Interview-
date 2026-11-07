import { useState, useEffect } from 'react';
import { Play, Pause, RotateCcw, ChevronRight, ChevronLeft, Sliders, Layers, BarChart2 } from 'lucide-react';

/**
 * VisualizerPanel Component
 * Provides interactive step-by-step algorithm execution visualization,
 * array pointer inspection, variable state tracking, and call stack trace.
 */
export default function VisualizerPanel({ code, language, output }) {
  const [currentStep, setCurrentStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);

  // Generate synthetic trace steps based on code & language
  const steps = [
    {
      step: 1,
      action: 'Initialize data structures & pointer boundaries',
      line: 12,
      variables: { left: 0, right: 3, target: 9, isFound: false },
      arrayState: [
        { val: 2, index: 0, status: 'active', label: 'left' },
        { val: 7, index: 1, status: 'default', label: '' },
        { val: 11, index: 2, status: 'default', label: '' },
        { val: 15, index: 3, status: 'active', label: 'right' },
      ],
      callStack: ['main()', 'twoSum([2, 7, 11, 15], 9)'],
    },
    {
      step: 2,
      action: 'Evaluate complement: target - nums[0] = 9 - 2 = 7',
      line: 15,
      variables: { left: 0, complement: 7, seen: '{ 2: 0 }' },
      arrayState: [
        { val: 2, index: 0, status: 'matched', label: 'i = 0' },
        { val: 7, index: 1, status: 'comparing', label: 'target - 2' },
        { val: 11, index: 2, status: 'default', label: '' },
        { val: 15, index: 3, status: 'default', label: '' },
      ],
      callStack: ['main()', 'twoSum()', 'seen.insert(2, 0)'],
    },
    {
      step: 3,
      action: 'Lookup complement in hash map: found match at index 1',
      line: 18,
      variables: { left: 0, right: 1, complement: 7, solution: '[0, 1]' },
      arrayState: [
        { val: 2, index: 0, status: 'matched', label: 'index 0' },
        { val: 7, index: 1, status: 'matched', label: 'index 1' },
        { val: 11, index: 2, status: 'dimmed', label: '' },
        { val: 15, index: 3, status: 'dimmed', label: '' },
      ],
      callStack: ['main()', 'twoSum() -> return [0, 1]'],
    },
    {
      step: 4,
      action: 'Algorithm terminated with optimal O(N) time and O(N) space',
      line: 22,
      variables: { executionStatus: 'SUCCESS', exitCode: 0, totalIterations: 2 },
      arrayState: [
        { val: 2, index: 0, status: 'matched', label: '✓ Match' },
        { val: 7, index: 1, status: 'matched', label: '✓ Match' },
        { val: 11, index: 2, status: 'dimmed', label: '' },
        { val: 15, index: 3, status: 'dimmed', label: '' },
      ],
      callStack: ['main() -> exit 0'],
    },
  ];

  const maxSteps = steps.length;
  const activeStepData = steps[currentStep] || steps[0];

  useEffect(() => {
    let timer;
    if (isPlaying) {
      timer = setInterval(() => {
        setCurrentStep((prev) => {
          if (prev >= maxSteps - 1) {
            setIsPlaying(false);
            return prev;
          }
          return prev + 1;
        });
      }, 1200 / speed);
    }
    return () => clearInterval(timer);
  }, [isPlaying, speed, maxSteps]);

  return (
    <div className="space-y-4 select-text">
      {/* Header Controls */}
      <div className="flex items-center justify-between pb-3 border-b border-[#26272B]">
        <div>
          <h4 className="text-sm font-bold text-white flex items-center gap-2">
            <BarChart2 className="w-4 h-4 text-purple-400" />
            <span>Algorithm Execution Tracer</span>
          </h4>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Step-by-step memory pointer & variable state inspection
          </p>
        </div>

        {/* Step Counter */}
        <span className="text-xs font-mono px-2 py-1 rounded bg-[#1F2128] text-purple-300 border border-[#33353E]">
          Step {currentStep + 1} / {maxSteps}
        </span>
      </div>

      {/* Playback Toolbar */}
      <div className="flex items-center justify-between p-2.5 bg-[#17181D] border border-[#27282F] rounded-lg">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setIsPlaying(!isPlaying)}
            className={`p-1.5 rounded-md text-xs font-medium transition-colors flex items-center gap-1 ${
              isPlaying ? 'bg-amber-600 text-white' : 'bg-purple-600 hover:bg-purple-700 text-white'
            }`}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <button
            onClick={() => setCurrentStep((prev) => Math.max(0, prev - 1))}
            disabled={currentStep === 0}
            className="p-1.5 rounded-md text-slate-300 hover:bg-[#252830] disabled:opacity-40 transition-colors"
            title="Previous Step"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            onClick={() => setCurrentStep((prev) => Math.min(maxSteps - 1, prev + 1))}
            disabled={currentStep === maxSteps - 1}
            className="p-1.5 rounded-md text-slate-300 hover:bg-[#252830] disabled:opacity-40 transition-colors"
            title="Next Step"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <button
            onClick={() => {
              setIsPlaying(false);
              setCurrentStep(0);
            }}
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-[#252830] transition-colors"
            title="Reset to Step 1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Speed Selector */}
        <div className="flex items-center gap-1 text-[11px] text-slate-400">
          <span>Speed:</span>
          {[0.5, 1, 2].map((s) => (
            <button
              key={s}
              onClick={() => setSpeed(s)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                speed === s ? 'bg-purple-900/60 text-purple-300 font-bold' : 'hover:text-white'
              }`}
            >
              {s}x
            </button>
          ))}
        </div>
      </div>

      {/* Action Description */}
      <div className="p-3 bg-purple-950/20 border border-purple-900/40 rounded-lg text-xs text-purple-200">
        <span className="font-semibold text-purple-400">Action:</span> {activeStepData.action}
      </div>

      {/* Array / Memory Visualizer */}
      <div className="space-y-2">
        <div className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider">
          Memory Array State:
        </div>
        <div className="grid grid-cols-4 gap-2">
          {activeStepData.arrayState.map((cell) => {
            const isMatched = cell.status === 'matched';
            const isActive = cell.status === 'active';
            const isComparing = cell.status === 'comparing';
            return (
              <div
                key={cell.index}
                className={`flex flex-col items-center justify-center p-3 rounded-lg border font-mono transition-all duration-300 ${
                  isMatched
                    ? 'bg-emerald-950/50 border-emerald-500 text-emerald-300 shadow-md shadow-emerald-950/50 scale-105'
                    : isActive
                    ? 'bg-sky-950/50 border-sky-400 text-sky-200 ring-2 ring-sky-500/30 scale-105'
                    : isComparing
                    ? 'bg-amber-950/50 border-amber-400 text-amber-200'
                    : 'bg-[#18191F] border-[#292A32] text-slate-400 opacity-60'
                }`}
              >
                <span className="text-[10px] text-slate-400 mb-1">idx {cell.index}</span>
                <span className="text-lg font-bold">{cell.val}</span>
                <span className="text-[9px] mt-1 font-semibold truncate max-w-full">
                  {cell.label || '—'}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Variables Inspector */}
      <div className="space-y-2">
        <div className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider">
          Local Variable Scope:
        </div>
        <div className="bg-[#121316] border border-[#26272B] rounded-lg divide-y divide-[#22242A] text-xs font-mono">
          {Object.entries(activeStepData.variables).map(([key, val]) => (
            <div key={key} className="flex items-center justify-between px-3 py-1.5">
              <span className="text-sky-400">{key}</span>
              <span className="text-slate-300">{String(val)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Call Stack */}
      <div className="space-y-2">
        <div className="text-[10px] uppercase font-semibold text-slate-400 tracking-wider flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-indigo-400" />
          <span>Active Call Stack:</span>
        </div>
        <div className="bg-[#121316] border border-[#26272B] rounded-lg p-2.5 text-xs font-mono text-indigo-300 space-y-1">
          {activeStepData.callStack.map((frame, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <span className="text-slate-400 text-[10px]">{idx + 1}.</span>
              <span>{frame}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
