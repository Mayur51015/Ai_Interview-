import { X, Check } from 'lucide-react';

/**
 * EditorSettingsModal Component
 * Allows user to customize font size, tab spacing, minimap, word wrap, and line numbers.
 */
export default function EditorSettingsModal({ isOpen, onClose, settings, onUpdateSettings }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs select-none">
      <div className="w-full max-w-md bg-[#1C1D22] border border-[#2F313A] rounded-xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#2B2D36] flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">Editor Preferences</h3>
          <button
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#2A2C35] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-5 space-y-4 text-xs text-slate-300">
          {/* Font Size */}
          <div className="flex items-center justify-between">
            <div>
              <div className="font-semibold text-white">Font Size</div>
              <div className="text-[11px] text-slate-400">Editor text scaling in pixels</div>
            </div>
            <select
              value={settings.fontSize || 14}
              onChange={(e) => onUpdateSettings({ fontSize: Number(e.target.value) })}
              className="bg-[#121316] border border-[#33353E] rounded px-3 py-1.5 text-white focus:outline-none focus:border-sky-500 font-mono"
            >
              {[12, 13, 14, 15, 16, 18, 20].map((size) => (
                <option key={size} value={size}>
                  {size}px
                </option>
              ))}
            </select>
          </div>

          {/* Tab Size */}
          <div className="flex items-center justify-between">
            <div>
              <div className="font-semibold text-white">Tab Indentation</div>
              <div className="text-[11px] text-slate-400">Number of spaces per indentation level</div>
            </div>
            <select
              value={settings.tabSize || 4}
              onChange={(e) => onUpdateSettings({ tabSize: Number(e.target.value) })}
              className="bg-[#121316] border border-[#33353E] rounded px-3 py-1.5 text-white focus:outline-none focus:border-sky-500 font-mono"
            >
              <option value={2}>2 spaces</option>
              <option value={4}>4 spaces</option>
            </select>
          </div>

          {/* Minimap Toggle */}
          <div className="flex items-center justify-between pt-2 border-t border-[#2B2D36]">
            <div>
              <div className="font-semibold text-white">Code Minimap</div>
              <div className="text-[11px] text-slate-400">Show overview scrollbar on the right</div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(settings.minimap)}
              onChange={(e) => onUpdateSettings({ minimap: e.target.checked })}
              className="w-4 h-4 rounded bg-[#121316] border-[#33353E] text-sky-500 focus:ring-0 cursor-pointer"
            />
          </div>

          {/* Word Wrap Toggle */}
          <div className="flex items-center justify-between">
            <div>
              <div className="font-semibold text-white">Word Wrap</div>
              <div className="text-[11px] text-slate-400">Wrap long lines instead of horizontal scroll</div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(settings.wordWrap)}
              onChange={(e) => onUpdateSettings({ wordWrap: e.target.checked })}
              className="w-4 h-4 rounded bg-[#121316] border-[#33353E] text-sky-500 focus:ring-0 cursor-pointer"
            />
          </div>

          {/* Line Numbers Toggle */}
          <div className="flex items-center justify-between">
            <div>
              <div className="font-semibold text-white">Line Numbers</div>
              <div className="text-[11px] text-slate-400">Display margin line count</div>
            </div>
            <input
              type="checkbox"
              checked={settings.lineNumbers !== false}
              onChange={(e) => onUpdateSettings({ lineNumbers: e.target.checked })}
              className="w-4 h-4 rounded bg-[#121316] border-[#33353E] text-sky-500 focus:ring-0 cursor-pointer"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-[#17181D] border-t border-[#2B2D36] flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
