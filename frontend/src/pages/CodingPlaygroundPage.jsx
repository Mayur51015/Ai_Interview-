import { useState, useEffect, useRef, useCallback } from 'react';
import toast from 'react-hot-toast';
import { codeAPI } from '../api';
import { LANGUAGES, SAMPLE_PROBLEMS } from '../components/playground/languageConfig';
import LanguageSidebar from '../components/playground/LanguageSidebar';
import EditorToolbar from '../components/playground/EditorToolbar';
import CodeEditor from '../components/playground/CodeEditor';
import OutputPanel from '../components/playground/OutputPanel';
import EditorSettingsModal from '../components/playground/EditorSettingsModal';

/**
 * CodingPlaygroundPage
 * Enterprise Online Multi-Language IDE Architecture.
 * Matches the reference dark IDE design with Left Action/Language Sidebar, Center Code Editor,
 * and Right Multi-Tab Output & Instructions Panel.
 */
export default function CodingPlaygroundPage() {
  // 1. Language & File State
  const [selectedLanguage, setSelectedLanguage] = useState(LANGUAGES[0]); // Python 3 default
  const [codePerLanguage, setCodePerLanguage] = useState(() => {
    const initial = {};
    LANGUAGES.forEach((lang) => {
      initial[lang.id] = lang.starterCode;
    });
    return initial;
  });

  // Multi-file workspace for Python (Meta SWE Practice Problem - matching screenshot)
  const [pythonWorkspaceFiles, setPythonWorkspaceFiles] = useState({
    'main.py': LANGUAGES[0].starterCode,
    'puzzle.py': `from enum import Enum

class Match(Enum):
    YES = "YES"     # Correct letter in correct spot
    MOVE = "MOVE"   # Letter in secret word, wrong spot
    NO = "NO"       # Letter not in secret word

class Puzzle:
    def __init__(self, secret_word: str = "admit", max_guesses: int = 6):
        self.secret_word = secret_word.lower()
        self.max_guesses = max_guesses
        self.guess_count = 0
        self.is_solved = False

    def guess(self, word: str):
        self.guess_count += 1
        word = word.lower()
        if word == self.secret_word:
            self.is_solved = True
        
        result = []
        for i, char in enumerate(word):
            if i < len(self.secret_word) and char == self.secret_word[i]:
                result.append(Match.YES)
            elif char in self.secret_word:
                result.append(Match.MOVE)
            else:
                result.append(Match.NO)
        return result

    def admitDefeat(self) -> str:
        return self.secret_word
`,
    'solver.py': `from src.puzzle import Match

class Solver:
    def __init__(self, dictionary):
        self.dictionary = set(dictionary)

    def play(self, puzzle) -> bool:
        # Heuristic elimination solver
        candidates = list(self.dictionary)
        for guess_word in candidates:
            if len(guess_word) != len(puzzle.secret_word):
                continue
            feedback = puzzle.guess(guess_word)
            if all(f == Match.YES for f in feedback):
                return True
        return False
`,
    'test_puzzle.py': `import unittest
from src.puzzle import Puzzle, Match

class TestPuzzle(unittest.TestCase):
    def test_exact_match(self):
        p = Puzzle("apple")
        feedback = p.guess("apple")
        self.assertTrue(all(f == Match.YES for f in feedback))

if __name__ == '__main__':
    unittest.main()
`,
  });

  const [activeFile, setActiveFile] = useState(LANGUAGES[0].filename);
  const [activeRightTab, setActiveRightTab] = useState('instructions'); // 'instructions' | 'output' | 'input' | 'visualizer' | 'details'
  const [sampleProblem, setSampleProblem] = useState(SAMPLE_PROBLEMS[0]);

  // 2. Execution & Output State
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState('');
  const [error, setError] = useState(null);
  const [executionStatus, setExecutionStatus] = useState('ready'); // 'ready' | 'running' | 'success' | 'error'
  const [elapsedMs, setElapsedMs] = useState(undefined);
  const [memoryUsage, setMemoryUsage] = useState(undefined);
  const [executionEngine, setExecutionEngine] = useState(undefined);
  const [testResults, setTestResults] = useState([]);
  const [stdin, setStdin] = useState('');

  // 3. Editor Preferences State
  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem('mavi-editor-settings');
      return saved ? JSON.parse(saved) : { fontSize: 14, tabSize: 4, minimap: true, wordWrap: false, lineNumbers: true };
    } catch {
      return { fontSize: 14, tabSize: 4, minimap: true, wordWrap: false, lineNumbers: true };
    }
  });
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // 4. Splitter State (Editor vs Output Panel Ratio)
  const [splitRatio, setSplitRatio] = useState(55); // percentage for editor
  const isDraggingRef = useRef(false);

  const handleUpdateSettings = (updates) => {
    setSettings((prev) => {
      const next = { ...prev, ...updates };
      try {
        localStorage.setItem('mavi-editor-settings', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  // Active source code resolution
  const currentCode =
    selectedLanguage.id === 'python'
      ? pythonWorkspaceFiles[activeFile] || pythonWorkspaceFiles['main.py'] || selectedLanguage.starterCode
      : codePerLanguage[selectedLanguage.id] || selectedLanguage.starterCode;

  const handleCodeChange = (newVal) => {
    if (selectedLanguage.id === 'python') {
      setPythonWorkspaceFiles((prev) => ({
        ...prev,
        [activeFile]: newVal,
      }));
    } else {
      setCodePerLanguage((prev) => ({
        ...prev,
        [selectedLanguage.id]: newVal,
      }));
    }
  };

  // Switch Language
  const handleSelectLanguage = (lang) => {
    setSelectedLanguage(lang);
    setActiveFile(lang.filename);
    setError(null);
    toast.success(`Switched to ${lang.displayName} (${lang.version})`);
  };

  // Select Practice Problem
  const handleSelectProblem = (prob) => {
    setSampleProblem(prob);
    const targetLang = LANGUAGES.find((l) => l.id === prob.languageId) || LANGUAGES[0];
    setSelectedLanguage(targetLang);
    setActiveFile(prob.filename || targetLang.filename);
    setActiveRightTab('instructions');
    toast.success(`Loaded Problem: ${prob.title}`);
  };

  // Reset Code
  const handleReset = () => {
    if (window.confirm(`Reset ${selectedLanguage.displayName} code back to default starter code?`)) {
      if (selectedLanguage.id === 'python') {
        setPythonWorkspaceFiles((prev) => ({
          ...prev,
          [activeFile]: selectedLanguage.starterCode,
        }));
      } else {
        setCodePerLanguage((prev) => ({
          ...prev,
          [selectedLanguage.id]: selectedLanguage.starterCode,
        }));
      }
      toast.success('Code reset to template');
    }
  };

  // Stop Execution
  const handleStop = () => {
    setRunning(false);
    setExecutionStatus('ready');
    setOutput((prev) => prev + '\n[Execution manually aborted by user]');
    toast.error('Execution stopped');
  };

  // Run Code
  const handleRun = async () => {
    setRunning(true);
    setExecutionStatus('running');
    setActiveRightTab('output');
    setError(null);
    setOutput('Compiling and executing environment in sandbox...\n');

    const isHtmlCss = selectedLanguage.id === 'html' || selectedLanguage.id === 'css';

    // Strategy A: In-browser live preview for HTML & CSS
    if (isHtmlCss) {
      setTimeout(() => {
        setOutput('Browser live sandbox compilation complete.\nDOM rendered successfully in Preview container.');
        setExecutionStatus('success');
        setRunning(false);
        setActiveRightTab('visualizer');
        toast.success('Live preview updated');
      }, 350);
      return;
    }

    // Strategy B: Remote backend execution via Judge0 / Isolated Container
    const startTimestamp = Date.now();
    try {
      const res = await codeAPI.run({
        language: selectedLanguage.id,
        source: currentCode,
        problemTitle: sampleProblem?.title || `${selectedLanguage.displayName} Playground Execution`,
        input: stdin || '',
      });

      const data = res?.data?.data;
      const duration = Date.now() - startTimestamp;
      setElapsedMs(data?.elapsedMs || duration);
      setMemoryUsage(data?.memoryUsage);
      setExecutionEngine(data?.executionEngine);
      setTestResults(data?.testResults || []);

      if (data?.success) {
        setOutput(data.output || '(Execution finished with no stdout)');
        setError(null);
        setExecutionStatus('success');
        toast.success('Execution completed successfully');
      } else {
        setOutput(data?.output || '');
        setError(data?.error || 'Execution finished with non-zero exit status');
        setExecutionStatus('error');
        toast.error('Execution finished with errors');
      }
    } catch (err) {
      const duration = Date.now() - startTimestamp;
      setElapsedMs(duration);
      setExecutionStatus('error');

      if (err.response?.status === 503) {
        setError(
          'Isolated Sandbox Offline (503):\n' +
          'The remote execution sandbox cluster (Judge0 / Docker daemon) is currently offline.\n' +
          'Untrusted code is strictly prevented from executing on the host backend server.'
        );
      } else if (err.response?.status === 429) {
        setError('Rate Limit Exceeded (429):\nToo many code execution requests. Please wait a few moments before trying again.');
      } else if (err.response?.status === 401) {
        setError('Authentication Required (401):\nPlease sign in to execute code in the cloud sandbox.');
      } else {
        setError(`Execution Error: ${err.response?.data?.message || err.message}`);
      }
    } finally {
      setRunning(false);
    }
  };

  // Draggable Splitter Mouse Handlers
  const handleMouseDown = useCallback((e) => {
    isDraggingRef.current = true;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }, []);

  useEffect(() => {
    const handleMouseMove = (e) => {
      if (!isDraggingRef.current) return;
      const containerWidth = window.innerWidth - 48; // minus sidebar
      if (containerWidth <= 0) return;
      const newRatio = ((e.clientX - 48) / containerWidth) * 100;
      if (newRatio >= 25 && newRatio <= 75) {
        setSplitRatio(newRatio);
      }
    };

    const handleMouseUp = () => {
      if (isDraggingRef.current) {
        isDraggingRef.current = false;
        document.body.style.cursor = 'default';
        document.body.style.userSelect = 'auto';
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  return (
    <div className="h-[calc(100vh-4.5rem)] -m-4 sm:-m-6 flex flex-col bg-[#111215] text-slate-200 font-sans overflow-hidden select-none border border-[#27282F] rounded-lg shadow-2xl">
      {/* 1. Top IDE Toolbar */}
      <EditorToolbar
        selectedLanguage={selectedLanguage}
        activeFilename={activeFile}
        onRun={handleRun}
        onStop={handleStop}
        onReset={handleReset}
        onVisualize={() => setActiveRightTab('visualizer')}
        onOpenSettings={() => setIsSettingsOpen(true)}
        isRunning={running}
        availableRunnables={selectedLanguage.id === 'python' ? Object.keys(pythonWorkspaceFiles) : [selectedLanguage.filename]}
        onSelectRunnable={(fn) => setActiveFile(fn)}
        activeRightTab={activeRightTab}
        setActiveRightTab={setActiveRightTab}
      />

      {/* 2. Main Center IDE Layout */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* A. Fixed Left Tool & Language Sidebar */}
        <LanguageSidebar
          selectedLanguage={selectedLanguage}
          onSelectLanguage={handleSelectLanguage}
          activeRightTab={activeRightTab}
          setActiveRightTab={setActiveRightTab}
          onOpenSettings={() => setIsSettingsOpen(true)}
          executionStatus={executionStatus}
        />

        {/* B. Center Code Editor Pane */}
        <div
          style={{ width: `${splitRatio}%` }}
          className="flex flex-col h-full overflow-hidden shrink-0"
        >
          <CodeEditor
            code={currentCode}
            onChange={handleCodeChange}
            language={selectedLanguage}
            filename={activeFile}
            settings={settings}
            onRun={handleRun}
            files={selectedLanguage.id === 'python' ? pythonWorkspaceFiles : { [selectedLanguage.filename]: currentCode }}
            activeFile={activeFile}
            onSelectFile={(fn) => setActiveFile(fn)}
          />
        </div>

        {/* C. Draggable Vertical Divider */}
        <div
          onMouseDown={handleMouseDown}
          className="w-1.5 bg-[#1F2026] hover:bg-sky-500 active:bg-sky-400 cursor-col-resize transition-colors shrink-0 z-10 flex items-center justify-center group"
          title="Drag to resize Editor and Output panels"
        >
          <div className="w-0.5 h-6 bg-slate-400 group-hover:bg-white rounded-full" />
        </div>

        {/* D. Right Output, Instructions & Visualizer Panel */}
        <div
          style={{ width: `${100 - splitRatio}%` }}
          className="flex flex-col h-full overflow-hidden flex-1"
        >
          <OutputPanel
            activeTab={activeRightTab}
            setActiveTab={setActiveRightTab}
            output={output}
            error={error}
            status={executionStatus}
            elapsedMs={elapsedMs}
            memoryUsage={memoryUsage}
            engine={executionEngine}
            testResults={testResults}
            stdin={stdin}
            setStdin={setStdin}
            onClearOutput={() => {
              setOutput('');
              setError(null);
              setTestResults([]);
            }}
            language={selectedLanguage}
            sourceCode={currentCode}
            sampleProblem={sampleProblem}
            onSelectProblem={handleSelectProblem}
          />
        </div>
      </div>

      {/* 3. Editor Preferences Modal */}
      <EditorSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={handleUpdateSettings}
      />
    </div>
  );
}
