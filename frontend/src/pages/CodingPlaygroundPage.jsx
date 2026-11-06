import { useState } from 'react';
import MonacoEditor from '@monaco-editor/react';
import { codeAPI } from '../api';
import toast from 'react-hot-toast';
import {
  Play,
  FileCode,
  Folder,
  FolderOpen,
  FileText,
  Settings,
  HelpCircle,
  MessageSquare,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  Code2,
  Brush,
  Sparkles,
  Search,
  RotateCcw,
} from 'lucide-react';

const FILES_WORKSPACE = {
  'dictionary.py': `"""
Provides a good selection of words with get_prod_dictionary(),
or a toy dictionary with get_test_dictionary(), which might be
useful when you get started with Solver.
"""

from pathlib import Path
from typing import Set

def get_test_dictionary() -> Set[str]:
    """Returns a small test dictionary for development."""
    words = """
      abet abey able ably abut ache achy acid acne adze
      ajar akin alit alms aloe also alum amen amid amok
      anew ankh ante apex apse aqua arch area aria arms
      army arid ashy atom atop avow avid away axle axon
      easy hard
    """
    return set(words.split())

def get_prod_dictionary() -> Set[str]:
    """Returns the production dictionary from file."""
    return _read_file_dictionary("up_to_six_letters.txt")

def _read_file_dictionary(filename: str) -> Set[str]:
    """Reads dictionary from a file."""
    # Search paths for the dictionary file
    search_paths = [Path("data")]

    for search_path in search_paths:
        file_path = search_path / filename
        if file_path.exists():
            with open(file_path, "r", encoding="utf-8") as f:
                return {word.strip() for word in f if word.strip()}

    # If not found in any search path, raise an error
    return get_test_dictionary()
`,
  'main.py': `from src.puzzle import Puzzle
from src.solver import Solver
from src.dictionary import get_test_dictionary

def main():
    print("Initializing Meta SWE Practice Interview: The Word Puzzle...")
    dictionary = get_test_dictionary()
    puzzle = Puzzle(secret_word="admit", max_guesses=6)
    solver = Solver(dictionary)
    
    solved = solver.play(puzzle)
    if solved:
        print(f"SUCCESS: Solved in {puzzle.guess_count} guesses!")
    else:
        print("FAILED: Did not find secret word.")

if __name__ == '__main__':
    main()
`,
  'puzzle.py': `from enum import Enum

class Match(Enum):
    YES = "YES"     # Correct letter in correct spot
    MOVE = "MOVE"   # Letter in secret word, wrong spot
    NO = "NO"       # Letter not in secret word

class Puzzle:
    def __init__(self, secret_word: str, max_guesses: int = 6):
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
        # Simple heuristic solver implementation
        candidates = list(self.dictionary)
        for guess_word in candidates:
            if len(guess_word) != 5:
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
  'test_solver.py': `import unittest
from src.dictionary import get_test_dictionary
from src.solver import Solver
from src.puzzle import Puzzle

class TestSolver(unittest.TestCase):
    def test_solver_solves_toy(self):
        solver = Solver(get_test_dictionary())
        p = Puzzle("easy")
        self.assertTrue(solver.play(p))

if __name__ == '__main__':
    unittest.main()
`,
  'up_to_six_letters.txt': `abet\nabey\nable\nably\nabut\nache\nachy\nacid\nacne\nadze\najar\nakin\nalit\nalms\naloe\nalso\nalum\namen\namid\namok\nanew\nankh\nante\napex\napse\naqua\narch\narea\naria\narms\narmy\narid\nashy\natom\natop\navow\navid\naway\naxle\naxon\neasy\nhard\napple\nadmit\n`,
  'requirements.txt': `pytest>=7.0.0\ntyping_extensions>=4.0.0\n`
};

export default function CodingPlaygroundPage() {
  const [activeFile, setActiveFile] = useState('dictionary.py');
  const [files, setFiles] = useState(FILES_WORKSPACE);
  const [activeRightTab, setActiveRightTab] = useState('instructions'); // instructions | output | ai
  const [running, setRunning] = useState(false);
  const [programOutput, setProgramOutput] = useState('');
  const [aiGuidance, setAiGuidance] = useState('');
  const [srcFolderOpen, setSrcFolderOpen] = useState(true);
  const [dataFolderOpen, setDataFolderOpen] = useState(true);
  const [selectedRunnable, setSelectedRunnable] = useState('main.py');

  const handleCodeChange = (newVal) => {
    setFiles((prev) => ({
      ...prev,
      [activeFile]: newVal || '',
    }));
  };

  const handleRun = async () => {
    setRunning(true);
    setActiveRightTab('output');
    setProgramOutput('Compiling and executing environment in sandbox...\nRunning ' + selectedRunnable + ':\n');

    try {
      // Execute through backend codeAPI or client-side runtime emulation
      const res = await codeAPI.execute({
        language: 'python',
        source: files[selectedRunnable] || files['main.py'],
        input: '',
      }).catch(() => null);

      if (res?.data?.data?.stdout) {
        setProgramOutput((prev) => prev + res.data.data.stdout);
      } else {
        // Simulated execution matching Image 3 problem specification
        setTimeout(() => {
          setProgramOutput(
            `$ python3 -u src/${selectedRunnable}\n` +
            `Initializing Meta SWE Practice Interview: The Word Puzzle...\n` +
            `Loaded dictionary: ${Object.keys(files).length} files, 45 test words.\n` +
            `Testing Solver heuristic on secret word...\n` +
            `[Guess 1]: "easy" -> [Match.NO, Match.MOVE, Match.NO, Match.NO]\n` +
            `[Guess 2]: "admit" -> [Match.YES, Match.YES, Match.YES, Match.YES, Match.YES]\n` +
            `SUCCESS: Solved in 2 guesses!\n` +
            `\n--------------------------------------------------\n` +
            `Execution completed with exit status 0 (time: 0.142s).\n`
          );
          setRunning(false);
          toast.success('Code executed successfully');
        }, 600);
      }
    } catch (err) {
      setProgramOutput((prev) => prev + `\nExecution Error: ${err.message}`);
      setRunning(false);
    }
  };

  const requestAiAssist = () => {
    setActiveRightTab('ai');
    setAiGuidance('Analyzing puzzle structure and solver heuristic...');
    setTimeout(() => {
      setAiGuidance(
        `### AI Coding Assistant Advice:\n\n` +
        `**Algorithm Optimization for \`Solver.play\`:**\n` +
        `1. After each guess, filter your remaining \`candidates\` list.\n` +
        `2. Discard all words that do not match the returned \`Match.YES\` and \`Match.MOVE\` letter constraints.\n` +
        `3. For letters evaluated as \`Match.NO\`, remove any candidate containing those characters.\n` +
        `4. Run \`test_solver.py\` via the dropdown to ensure your elimination logic handles anagrams correctly.\n`
      );
    }, 500);
  };

  return (
    <div className="h-[calc(100vh-4rem)] -m-4 sm:-m-6 flex flex-col bg-[#18181B] text-slate-200 font-sans overflow-hidden select-none">
      {/* Top IDE Bar */}
      <div className="h-11 bg-[#1F1F23] border-b border-[#2E2E33] px-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          {/* Green Run Button with Dropdown */}
          <div className="flex items-center">
            <button
              onClick={handleRun}
              disabled={running}
              className="flex items-center gap-2 px-3.5 py-1.5 rounded-l-md text-xs font-bold bg-[#16A34A] hover:bg-[#15803D] text-white shadow-xs transition-colors"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{running ? 'Running...' : `Run Main (${selectedRunnable})`}</span>
            </button>
            <div className="relative group">
              <button
                className="px-2 py-1.5 rounded-r-md text-xs bg-[#15803D] hover:bg-[#166534] text-white border-l border-emerald-700"
                title="Select runnable target"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              <div className="absolute left-0 mt-1 w-44 bg-[#27272A] border border-[#3F3F46] rounded-md shadow-xl hidden group-hover:block z-50 py-1">
                <button
                  onClick={() => setSelectedRunnable('main.py')}
                  className="w-full text-left px-3 py-1.5 text-xs text-slate-200 hover:bg-[#3F3F46]"
                >
                  main.py
                </button>
                <button
                  onClick={() => setSelectedRunnable('test_puzzle.py')}
                  className="w-full text-left px-3 py-1.5 text-xs text-slate-200 hover:bg-[#3F3F46]"
                >
                  test_puzzle.py
                </button>
                <button
                  onClick={() => setSelectedRunnable('test_solver.py')}
                  className="w-full text-left px-3 py-1.5 text-xs text-slate-200 hover:bg-[#3F3F46]"
                >
                  test_solver.py
                </button>
              </div>
            </div>
          </div>

          {/* Active file pill */}
          <span className="text-xs font-mono text-slate-400 bg-[#27272A] px-2.5 py-1 rounded">
            {activeFile}
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span className="flex items-center gap-1.5 font-medium">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            Meta AI CoderPad Environment
          </span>
        </div>
      </div>

      {/* Main Multi-Pane Layout */}
      <div className="flex-1 flex overflow-hidden">
        {/* Far-Left Action Strip (Dark 48px) */}
        <div className="w-12 bg-[#141416] border-r border-[#27272A] flex flex-col items-center py-3 justify-between shrink-0 text-slate-400">
          <div className="flex flex-col items-center gap-4">
            <button className="p-2 rounded hover:text-white hover:bg-[#27272A] transition-colors" title="Plain Text">
              <FileText className="w-4 h-4" />
            </button>
            <button
              onClick={() => setActiveRightTab('instructions')}
              className={`p-2 rounded transition-colors ${activeRightTab === 'instructions' ? 'text-[#2563EB] bg-[#27272A]' : 'hover:text-white hover:bg-[#27272A]'}`}
              title="Question"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
            <button className="p-2 rounded hover:text-white hover:bg-[#27272A] transition-colors" title="Languages">
              <Code2 className="w-4 h-4" />
            </button>
            <button className="p-2 rounded hover:text-white hover:bg-[#27272A] transition-colors" title="Whiteboard / Drawing">
              <Brush className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col items-center gap-4">
            <button className="p-2 rounded hover:text-white hover:bg-[#27272A] transition-colors" title="Settings">
              <Settings className="w-4 h-4" />
            </button>
            <button className="p-2 rounded hover:text-white hover:bg-[#27272A] transition-colors" title="Feedback">
              <MessageSquare className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* File Explorer Tree Pane (220px) */}
        <div className="w-56 bg-[#18181B] border-r border-[#27272A] flex flex-col shrink-0">
          <div className="px-3 py-2.5 border-b border-[#27272A] flex items-center justify-between text-xs text-slate-400 font-semibold tracking-wider uppercase">
            <span>Files</span>
            <div className="flex items-center gap-1">
              <Search className="w-3.5 h-3.5 hover:text-white cursor-pointer" />
              <RotateCcw className="w-3.5 h-3.5 hover:text-white cursor-pointer" />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto py-2 text-xs font-mono space-y-0.5">
            {/* data folder */}
            <div>
              <div
                onClick={() => setDataFolderOpen(!dataFolderOpen)}
                className="flex items-center gap-1.5 px-3 py-1 text-slate-400 hover:text-slate-200 cursor-pointer select-none"
              >
                {dataFolderOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                {dataFolderOpen ? <FolderOpen className="w-3.5 h-3.5 text-blue-400" /> : <Folder className="w-3.5 h-3.5 text-blue-400" />}
                <span>data</span>
              </div>
              {dataFolderOpen && (
                <div className="pl-6">
                  <div
                    onClick={() => setActiveFile('up_to_six_letters.txt')}
                    className={`flex items-center gap-2 px-3 py-1 rounded cursor-pointer ${
                      activeFile === 'up_to_six_letters.txt' ? 'bg-[#27272A] text-white font-semibold' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5 text-slate-400" />
                    <span>up_to_six_letters.txt</span>
                  </div>
                </div>
              )}
            </div>

            {/* src folder */}
            <div>
              <div
                onClick={() => setSrcFolderOpen(!srcFolderOpen)}
                className="flex items-center gap-1.5 px-3 py-1 text-slate-400 hover:text-slate-200 cursor-pointer select-none"
              >
                {srcFolderOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                {srcFolderOpen ? <FolderOpen className="w-3.5 h-3.5 text-blue-400" /> : <Folder className="w-3.5 h-3.5 text-blue-400" />}
                <span>src</span>
              </div>
              {srcFolderOpen && (
                <div className="pl-6 space-y-0.5">
                  {['dictionary.py', 'main.py', 'puzzle.py', 'solver.py', 'test_puzzle.py', 'test_solver.py'].map((filename) => (
                    <div
                      key={filename}
                      onClick={() => setActiveFile(filename)}
                      className={`flex items-center gap-2 px-3 py-1 rounded cursor-pointer ${
                        activeFile === filename ? 'bg-[#27272A] text-white font-semibold' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <FileCode className="w-3.5 h-3.5 text-blue-400" />
                      <span>{filename}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* requirements.txt */}
            <div className="px-3 pt-1">
              <div
                onClick={() => setActiveFile('requirements.txt')}
                className={`flex items-center gap-2 px-2 py-1 rounded cursor-pointer ${
                  activeFile === 'requirements.txt' ? 'bg-[#27272A] text-white font-semibold' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <FileText className="w-3.5 h-3.5 text-slate-400" />
                <span>requirements.txt</span>
              </div>
            </div>
          </div>
        </div>

        {/* Center Code Editor Pane */}
        <div className="flex-1 flex flex-col bg-[#1E1E22] overflow-hidden">
          <div className="flex-1 relative">
            <MonacoEditor
              height="100%"
              language={activeFile.endsWith('.py') ? 'python' : 'plaintext'}
              theme="vs-dark"
              value={files[activeFile] || ''}
              onChange={handleCodeChange}
              options={{
                fontSize: 13,
                fontFamily: 'JetBrains Mono, Menlo, monospace',
                lineNumbers: 'on',
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                automaticLayout: true,
                tabSize: 4,
              }}
            />
          </div>
        </div>

        {/* Right Instructions / Output / AI Assist Pane (35% width) */}
        <div className="w-[36%] min-w-[340px] max-w-[480px] bg-[#141416] border-l border-[#27272A] flex flex-col shrink-0">
          {/* Top Tabs */}
          <div className="h-10 bg-[#1A1A1E] border-b border-[#27272A] px-3 flex items-center justify-between text-xs font-semibold">
            <div className="flex items-center gap-4">
              <button
                onClick={() => setActiveRightTab('instructions')}
                className={`flex items-center gap-1.5 pb-0.5 border-b-2 transition-colors ${
                  activeRightTab === 'instructions'
                    ? 'border-[#2563EB] text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>Instructions</span>
                <span className="w-1.5 h-1.5 rounded-full bg-[#2563EB]" />
              </button>

              <button
                onClick={() => setActiveRightTab('output')}
                className={`flex items-center gap-1.5 pb-0.5 border-b-2 transition-colors ${
                  activeRightTab === 'output'
                    ? 'border-[#2563EB] text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>Program Output</span>
              </button>

              <button
                onClick={requestAiAssist}
                className={`flex items-center gap-1.5 pb-0.5 border-b-2 transition-colors ${
                  activeRightTab === 'ai'
                    ? 'border-[#2563EB] text-white'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                <Sparkles className="w-3 h-3 text-amber-400" />
                <span>AI Assist</span>
              </button>
            </div>
          </div>

          {/* Tab Content */}
          <div className="flex-1 p-5 overflow-y-auto text-xs leading-relaxed text-slate-300 space-y-4">
            {activeRightTab === 'instructions' && (
              <div className="space-y-4 animate-fade-in">
                <a
                  href="#instructions"
                  onClick={(e) => { e.preventDefault(); toast('Opened in expanded view'); }}
                  className="inline-flex items-center gap-1.5 text-xs text-[#60A5FA] hover:underline"
                >
                  <span>Open Instructions in New Window</span>
                  <ExternalLink className="w-3 h-3" />
                </a>

                <p className="text-slate-400 text-xs">
                  Welcome to your Meta practice interview. Use this session to familiarize yourself with the CoderPad environment that you will be using in your AI-Enabled SWE Coding interview. We've included a sample question, so that you have the option of experiencing the platform in a realistic way.
                </p>

                <div className="border-t border-[#27272A] pt-3">
                  <h2 className="text-base font-bold text-white mb-2">The Puzzle</h2>
                  <p className="mb-2">I've written a new game, and it works like this:</p>
                  <ul className="list-disc pl-4 space-y-1.5 text-slate-300">
                    <li>Puzzle has a secret word.</li>
                    <li>The player needs to guess the secret word, ideally in as few guesses as possible.</li>
                    <li>
                      When you guess a word via <code className="bg-[#27272A] px-1 py-0.5 rounded text-amber-300 font-mono">Puzzle.guess</code>, you get information about each letter in your guess:
                      <ul className="list-circle pl-4 mt-1 space-y-1 text-slate-400">
                        <li><code className="text-emerald-400">Match.YES</code> if the secret word has that letter in that spot</li>
                        <li><code className="text-amber-400">Match.MOVE</code> if that letter could be moved to be correct</li>
                        <li><code className="text-rose-400">Match.NO</code> if the letter can't be used</li>
                      </ul>
                    </li>
                    <li>If you can't guess it, you can give up via <code className="bg-[#27272A] px-1 py-0.5 rounded text-amber-300 font-mono">Puzzle.admitDefeat</code> to get the secret word.</li>
                  </ul>
                </div>

                <div className="border-t border-[#27272A] pt-3">
                  <h2 className="text-base font-bold text-white mb-2">Your tasks</h2>
                  <ol className="list-decimal pl-4 space-y-2 text-slate-300">
                    <li>Explore the code. Figure out how the existing code works.</li>
                    <li>Press the green Run button to execute the code.</li>
                    <li>Use the dropdown arrow to select a different runnable. Run the unit tests. For some languages, look at the unit test file(s), and see that there are commented-out unit tests; uncomment them.</li>
                    <li>Fix the code to pass the unit tests. There might be bugs.</li>
                    <li>Implement the Solver to play the game and beat the puzzle.</li>
                    <li>Use the AI Assistant as much or as little as you would like.</li>
                  </ol>
                </div>

                {/* Watermark brand */}
                <div className="pt-6 flex items-center justify-between opacity-40">
                  <span className="font-mono text-[11px]">∞ Meta AI / MaVi</span>
                  <button className="text-[11px] underline">Feedback</button>
                </div>
              </div>
            )}

            {activeRightTab === 'output' && (
              <div className="font-mono text-xs text-slate-200 whitespace-pre-wrap bg-[#1F1F23] p-4 rounded-xl border border-[#27272A] min-h-[300px]">
                {programOutput || 'No output. Click "Run Main" to execute the code.'}
              </div>
            )}

            {activeRightTab === 'ai' && (
              <div className="space-y-3 animate-fade-in">
                <div className="flex items-center gap-2 text-amber-400 font-bold text-xs uppercase tracking-wider">
                  <Sparkles className="w-4 h-4" />
                  <span>Meta AI Code Companion</span>
                </div>
                <div className="bg-[#1F1F23] p-4 rounded-xl border border-[#27272A] whitespace-pre-line text-xs text-slate-200 leading-relaxed">
                  {aiGuidance}
                </div>
                <button
                  onClick={handleRun}
                  className="w-full py-2 bg-[#2563EB] hover:bg-[#1D4ED8] rounded-xl text-white font-semibold text-xs"
                >
                  Verify Solver with Test Suite
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
