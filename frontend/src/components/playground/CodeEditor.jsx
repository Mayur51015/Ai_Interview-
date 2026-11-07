import { useRef, useEffect } from 'react';
import MonacoEditor from '@monaco-editor/react';
import { X, Plus, Terminal } from 'lucide-react';

/**
 * CodeEditor Component
 * Wraps Monaco Editor with tab strip, custom theme, and keyboard shortcuts.
 */
export default function CodeEditor({
  code,
  onChange,
  language,
  filename,
  settings,
  onRun,
  files = {},
  activeFile,
  onSelectFile,
}) {
  const editorRef = useRef(null);

  const handleEditorDidMount = (editor, monaco) => {
    editorRef.current = editor;

    // Define custom dark theme matching the reference screenshot
    monaco.editor.defineTheme('mavi-dark-ide', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '6A737D', fontStyle: 'italic' },
        { token: 'keyword', foreground: 'FF7B72', fontStyle: 'bold' },
        { token: 'string', foreground: 'A5D6FF' },
        { token: 'number', foreground: '79C0FF' },
        { token: 'type', foreground: 'FFA657' },
        { token: 'class', foreground: 'FFA657' },
        { token: 'function', foreground: 'D2A8FF' },
      ],
      colors: {
        'editor.background': '#131418',
        'editor.foreground': '#E6EDF3',
        'editorLineNumber.foreground': '#484F58',
        'editorLineNumber.activeForeground': '#C9D1D9',
        'editor.selectionBackground': '#264F78',
        'editor.inactiveSelectionBackground': '#21334D',
        'editorCursor.foreground': '#58A6FF',
        'editorWhitespace.foreground': '#3B4048',
        'editorIndentGuide.background': '#21262D',
        'editorIndentGuide.activeBackground': '#30363D',
      },
    });

    monaco.editor.setTheme('mavi-dark-ide');

    // Register Ctrl+Enter / Cmd+Enter shortcut to run code
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      if (onRun) onRun();
    });
  };

  const fileList = Object.keys(files).length > 0 ? Object.keys(files) : [filename];

  return (
    <div className="flex-1 flex flex-col h-full bg-[#131418] overflow-hidden">
      {/* 1. File Tab Strip (Matching Reference IDE) */}
      <div className="h-9 bg-[#191A1F] border-b border-[#2A2B30] flex items-center px-2 gap-1 overflow-x-auto select-none shrink-0 custom-scrollbar">
        {fileList.map((fn) => {
          const isActive = (activeFile || filename) === fn;
          const Icon = language.icon;
          return (
            <div
              key={fn}
              onClick={() => onSelectFile && onSelectFile(fn)}
              className={`h-7 px-3 rounded-t-md flex items-center gap-2 text-xs font-mono transition-colors cursor-pointer border-t-2 ${
                isActive
                  ? 'bg-[#131418] text-white border-sky-400 font-medium'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-[#202227] border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5" style={{ color: language.iconColor }} />
              <span className="truncate max-w-[130px]">{fn}</span>
            </div>
          );
        })}
      </div>

      {/* 2. Monaco Code Canvas */}
      <div className="flex-1 w-full relative">
        <MonacoEditor
          height="100%"
          language={language.monacoLang || 'python'}
          value={code}
          onChange={(val) => onChange(val || '')}
          onMount={handleEditorDidMount}
          theme="vs-dark"
          options={{
            fontSize: settings.fontSize || 14,
            fontFamily: "'JetBrains Mono', 'Fira Code', Menlo, Monaco, Consolas, monospace",
            fontLigatures: true,
            tabSize: settings.tabSize || 4,
            minimap: { enabled: Boolean(settings.minimap) },
            wordWrap: settings.wordWrap ? 'on' : 'off',
            lineNumbers: settings.lineNumbers !== false ? 'on' : 'off',
            renderWhitespace: 'selection',
            scrollBeyondLastLine: false,
            automaticLayout: true,
            cursorBlinking: 'smooth',
            cursorSmoothCaretAnimation: 'on',
            bracketPairColorization: { enabled: true },
            guides: {
              bracketPairs: true,
              indentation: true,
            },
            padding: { top: 12, bottom: 12 },
            quickSuggestions: {
              other: true,
              comments: false,
              strings: true,
            },
          }}
          loading={
            <div className="h-full w-full flex items-center justify-center bg-[#131418] text-slate-400 text-xs">
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 border-2 border-sky-400 border-t-transparent rounded-full animate-spin" />
                <span>Loading IDE Editor Environment...</span>
              </div>
            </div>
          }
        />
      </div>

      {/* 3. Editor Status Bar */}
      <div className="h-6 bg-[#16171B] border-t border-[#26272B] px-3 flex items-center justify-between text-[11px] text-slate-400 select-none shrink-0 font-mono">
        <div className="flex items-center gap-3">
          <span className="text-slate-300 font-medium">UTF-8</span>
          <span>Tab: {settings.tabSize || 4} spaces</span>
          <span>{language.name}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="hover:text-slate-200 cursor-pointer">Ctrl + Enter to Run</span>
          <span className="text-emerald-400">● Sandbox Ready</span>
        </div>
      </div>
    </div>
  );
}
