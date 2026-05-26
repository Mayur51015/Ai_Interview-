import { useMemo, useState } from 'react';
import MonacoEditor from '@monaco-editor/react';
import { codeAPI } from '../api';
import LoadingSpinner from '../components/common/LoadingSpinner';
import toast from 'react-hot-toast';
import { HiOutlinePlay, HiOutlineClipboardList, HiOutlineSparkles, HiOutlineTerminal } from 'react-icons/hi';

const SAMPLE_PROBLEMS = [
  {
    id: 'reverse-string',
    title: 'Reverse a String',
    description: 'Write a function that takes an input string and returns the reversed string.',
    tests: [
      { input: 'hello', expectedOutput: 'olleh', hidden: false },
      { input: 'Mavi', expectedOutput: 'ivaM', hidden: false },
      { input: 'OpenAI', expectedOutput: 'IAnepO', hidden: true },
      { input: 'frontend', expectedOutput: 'dnetnorf', hidden: true },
    ],
    templates: {
      javascript: `function reverseString(input) {
  return input.split('').reverse().join('');
}

const input = require('fs').readFileSync(0, 'utf-8').trim();
console.log(reverseString(input));`,
      python: `def reverse_string(input_str):
    return input_str[::-1]

import sys
text = sys.stdin.read().strip()
print(reverse_string(text))`,
      java: `import java.util.Scanner;

public class Main {
  public static String reverseString(String input) {
    return new StringBuilder(input).reverse().toString();
  }

  public static void main(String[] args) {
    Scanner scanner = new Scanner(System.in);
    String input = scanner.nextLine();
    System.out.println(reverseString(input));
  }
}
`,
      cpp: `#include <bits/stdc++.h>
using namespace std;
int main() {
  string input;
  getline(cin, input);
  reverse(input.begin(), input.end());
  cout << input;
  return 0;
}
`,
    },
  },
];

const LANGUAGE_LABELS = {
  javascript: 'JavaScript',
  python: 'Python',
  java: 'Java',
  cpp: 'C++',
};

export default function CodingPlaygroundPage() {
  const [language, setLanguage] = useState('javascript');
  const [problem, setProblem] = useState(SAMPLE_PROBLEMS[0]);
  const [source, setSource] = useState(problem.templates.javascript);
  const [customInput, setCustomInput] = useState('');
  const [customOutput, setCustomOutput] = useState('');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('codingHistory') || '[]');
    } catch (error) {
      return [];
    }
  });

  const selectedTemplate = useMemo(() => problem.templates[language], [problem, language]);

  const handleLanguageChange = (lang) => {
    setLanguage(lang);
    setSource(problem.templates[lang]);
  };

  const handleRun = async () => {
    if (!source.trim()) {
      toast.error('Please add source code before running.');
      return;
    }

    setRunning(true);
    setResult(null);

    const tests = [...problem.tests];
    if (customInput.trim() || customOutput.trim()) {
      tests.push({ input: customInput, expectedOutput: customOutput, hidden: false });
    }

    try {
      const response = await codeAPI.run({
        language,
        source,
        problemTitle: problem.title,
        tests,
      });
      const runResult = response.data.data;
      setResult(runResult);

      const nextHistory = [
        {
          id: Date.now(),
          title: problem.title,
          language,
          success: runResult.success,
          timestamp: new Date().toISOString(),
          summary: runResult.testResults || [],
        },
        ...history,
      ].slice(0, 10);
      setHistory(nextHistory);
      localStorage.setItem('codingHistory', JSON.stringify(nextHistory));
    } catch (error) {
      toast.error(error.response?.data?.message || 'Code execution failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="page-container animate-fade-in">
      <div className="mb-8 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-3xl font-display font-bold text-white mb-2">Coding Playground</h1>
          <p className="text-surface-400 max-w-2xl">Practice real coding problems with a secure sandbox, hidden test cases, and execution output.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {Object.entries(LANGUAGE_LABELS).map(([lang, label]) => (
            <button
              key={lang}
              type="button"
              onClick={() => handleLanguageChange(lang)}
              className={`px-4 py-2 rounded-2xl text-sm font-medium transition ${language === lang ? 'bg-primary-500 text-surface-950' : 'bg-surface-800/80 text-surface-300 hover:bg-surface-700'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-[0.9fr_0.7fr] gap-6">
        <main className="space-y-6">
          <section className="glass-card p-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-4">
              <div>
                <p className="text-xs uppercase tracking-[0.24em] text-surface-500 mb-1">Problem</p>
                <h2 className="text-xl font-semibold text-white">{problem.title}</h2>
              </div>
              <button
                type="button"
                onClick={handleRun}
                disabled={running}
                className="btn-primary flex items-center gap-2"
              >
                <HiOutlinePlay className="w-4 h-4" /> {running ? 'Running...' : 'Run Code'}
              </button>
            </div>

            <p className="text-surface-400 leading-relaxed mb-4">{problem.description}</p>
            <MonacoEditor
              height="420px"
              language={language === 'cpp' ? 'cpp' : language}
              theme="vs-dark"
              value={source}
              onChange={(value) => setSource(value || '')}
              options={{ fontSize: 14, minimap: { enabled: false }, wordWrap: 'on', automaticLayout: true }}
            />
          </section>

          <section className="glass-card p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">Test Cases</h3>
              <span className="text-xs uppercase tracking-[0.24em] text-surface-500">Hidden tests run automatically</span>
            </div>
            <div className="grid gap-4">
              {problem.tests.map((test, index) => (
                <div key={index} className="rounded-3xl bg-surface-950 p-4 border border-surface-800">
                  <p className="text-surface-300 text-sm">Input: <span className="text-surface-100 font-medium">{test.input}</span></p>
                  <p className="text-surface-300 text-sm">Expected: <span className="text-surface-100 font-medium">{test.expectedOutput}</span></p>
                  <p className="text-xs text-surface-500 mt-2">{test.hidden ? 'Hidden test case' : 'Visible test case'}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="glass-card p-6">
            <h3 className="text-lg font-semibold text-white mb-4">Custom test case</h3>
            <div className="grid gap-4">
              <textarea
                className="input-field min-h-[120px]"
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                placeholder="Custom input data"
              />
              <textarea
                className="input-field min-h-[120px]"
                value={customOutput}
                onChange={(e) => setCustomOutput(e.target.value)}
                placeholder="Expected output"
              />
              <p className="text-xs text-surface-500">Custom input is optional. Add expected output to verify a custom case.</p>
            </div>
          </section>

          {result && (
            <section className="glass-card p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.24em] text-surface-500">Execution result</p>
                  <h3 className="text-lg font-semibold text-white">Console output</h3>
                </div>
                <div className="text-right text-surface-400 text-sm">
                  <p>Elapsed: {result.elapsedMs}ms</p>
                  <p>Memory: {result.memoryUsage}</p>
                </div>
              </div>
              <div className="bg-surface-900 rounded-3xl p-4 overflow-x-auto text-sm text-surface-200">
                <pre>{result.error || result.output || 'No output produced.'}</pre>
              </div>

              <div className="mt-5 grid gap-4">
                {(result.testResults || []).map((test, index) => (
                  <div key={index} className={`rounded-3xl p-4 border ${test.passed ? 'border-emerald-500/40 bg-emerald-500/10' : 'border-rose-500/30 bg-rose-500/5'}`}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm text-surface-400">Test {index + 1} {test.hidden ? '(Hidden)' : ''}</span>
                      <span className={`text-sm font-semibold ${test.passed ? 'text-emerald-300' : 'text-rose-300'}`}>{test.passed ? 'Passed' : 'Failed'}</span>
                    </div>
                    <p className="text-surface-300 text-sm">Input: {test.input || 'empty'}</p>
                    <p className="text-surface-300 text-sm">Expected: {test.expectedOutput || '—'}</p>
                    <p className="text-surface-300 text-sm">Output: {test.output || '—'}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </main>

        <aside className="space-y-6">
          <section className="glass-card p-6">
            <div className="flex items-center gap-3 mb-4">
              <HiOutlineClipboardList className="text-primary-400 w-6 h-6" />
              <h3 className="text-lg font-semibold text-white">Challenge Details</h3>
            </div>
            <div className="space-y-3 text-sm text-surface-400">
              <p>Languages supported: JavaScript, Python, Java, C++</p>
              <p>Hidden tests ensure real problem validation.</p>
              <p>The sandbox uses isolated execution and strict time/memory guards.</p>
            </div>
          </section>

          <section className="glass-card p-6">
            <div className="flex items-center gap-3 mb-4">
              <HiOutlineTerminal className="w-5 h-5 text-accent-400" />
              <h3 className="text-lg font-semibold text-white">Execution History</h3>
            </div>
            <div className="space-y-3">
              {history.length === 0 ? (
                <p className="text-sm text-surface-500">Run your first submission to populate history.</p>
              ) : (
                history.map((item) => (
                  <div key={item.id} className="rounded-3xl border border-surface-800 p-4 bg-surface-900/80">
                    <p className="text-sm text-surface-100 font-medium">{item.title}</p>
                    <p className="text-xs text-surface-500">{LANGUAGE_LABELS[item.language]} • {new Date(item.timestamp).toLocaleString()}</p>
                    <p className={`text-xs font-semibold ${item.success ? 'text-emerald-300' : 'text-rose-300'}`}>{item.success ? 'Success' : 'Failed'}</p>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="glass-card p-6">
            <div className="flex items-center gap-3 mb-4">
              <HiOutlineSparkles className="w-5 h-5 text-primary-400" />
              <h3 className="text-lg font-semibold text-white">Tips</h3>
            </div>
            <ul className="space-y-2 text-sm text-surface-400">
              <li>Use input / output exactly as shown in the test cases.</li>
              <li>Keep the solution focused on the function and avoid external dependencies.</li>
              <li>Hidden tests are evaluated after your visible inputs pass.</li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
