import {
  SiPython,
  SiCplusplus,
  SiJavascript,
  SiTypescript,
  SiGo,
  SiHtml5,
  SiCss,
  SiPostgresql,
  SiR,
} from 'react-icons/si';
import { FaJava } from 'react-icons/fa6';
import { TbLetterC, TbBrandCSharp } from 'react-icons/tb';

export const LANGUAGES = [
  {
    id: 'python',
    name: 'Python',
    displayName: 'Python 3',
    version: '3.12 (CPython)',
    filename: 'main.py',
    monacoLang: 'python',
    extension: 'py',
    category: 'General Purpose / AI / SWE',
    icon: SiPython,
    color: '#38BDF8',
    iconColor: '#38BDF8',
    executionStrategy: 'remote-sandbox',
    isExecutable: true,
    starterCode: `"""
Meta SWE Practice Interview: The Word Puzzle Solver
Provides a production dictionary and heuristic solver implementation.
"""

from typing import Set, List
from enum import Enum

class Match(Enum):
    YES = "YES"     # Correct letter in correct spot
    MOVE = "MOVE"   # Letter in secret word, wrong spot
    NO = "NO"       # Letter not in secret word

class WordPuzzle:
    def __init__(self, secret: str = "admit", max_guesses: int = 6):
        self.secret = secret.lower()
        self.max_guesses = max_guesses
        self.guess_count = 0
        self.is_solved = False

    def guess(self, word: str) -> List[Match]:
        self.guess_count += 1
        word = word.lower()
        if word == self.secret:
            self.is_solved = True
        
        result = []
        for i, char in enumerate(word):
            if i < len(self.secret) and char == self.secret[i]:
                result.append(Match.YES)
            elif char in self.secret:
                result.append(Match.MOVE)
            else:
                result.append(Match.NO)
        return result

def main():
    print("Initializing Meta SWE Practice Interview: The Word Puzzle...")
    puzzle = WordPuzzle(secret="admit", max_guesses=6)
    
    test_guesses = ["apple", "adept", "admit"]
    print(f"Secret target length: {len(puzzle.secret)}")
    
    for g in test_guesses:
        feedback = puzzle.guess(g)
        matches = [m.value for m in feedback]
        print(f"Guess '{g}': {matches}")
        if puzzle.is_solved:
            print(f"\\nSUCCESS: Solved in {puzzle.guess_count} guesses!")
            break

if __name__ == "__main__":
    main()
`,
  },
  {
    id: 'cpp',
    name: 'C++',
    displayName: 'C++ 20',
    version: 'GCC 14 (C++20)',
    filename: 'main.cpp',
    monacoLang: 'cpp',
    extension: 'cpp',
    category: 'Systems / Competitive Programming',
    icon: SiCplusplus,
    color: '#00599C',
    iconColor: '#60A5FA',
    executionStrategy: 'remote-sandbox',
    isExecutable: true,
    starterCode: `#include <iostream>
#include <vector>
#include <string>
#include <unordered_map>
#include <algorithm>

class Solution {
public:
    std::vector<int> twoSum(const std::vector<int>& nums, int target) {
        std::unordered_map<int, int> seen;
        for (int i = 0; i < nums.size(); ++i) {
            int complement = target - nums[i];
            if (seen.find(complement) != seen.end()) {
                return {seen[complement], i};
            }
            seen[nums[i]] = i;
        }
        return {};
    }
};

int main() {
    std::cout << "Running C++20 Algorithm Benchmark..." << std::endl;
    Solution solver;
    std::vector<int> nums = {2, 7, 11, 15};
    int target = 9;

    auto result = solver.twoSum(nums, target);
    if (!result.empty()) {
        std::cout << "Target " << target << " found at indices: [" 
                  << result[0] << ", " << result[1] << "]" << std::endl;
    } else {
        std::cout << "No two sum solution found." << std::endl;
    }
    return 0;
}
`,
  },
  {
    id: 'c',
    name: 'C',
    displayName: 'C (C17)',
    version: 'GCC 14 (C17 Standard)',
    filename: 'main.c',
    monacoLang: 'c',
    extension: 'c',
    category: 'Systems / Low-Level',
    icon: TbLetterC,
    color: '#A8B9CC',
    iconColor: '#93C5FD',
    executionStrategy: 'remote-sandbox',
    isExecutable: true,
    starterCode: `#include <stdio.h>
#include <stdlib.h>
#include <string.h>

void reverseString(char* s) {
    int left = 0;
    int right = strlen(s) - 1;
    while (left < right) {
        char temp = s[left];
        s[left++] = s[right];
        s[right--] = temp;
    }
}

int main() {
    printf("MaVi AI Interview C Runtime (GCC 14 C17)\\n");
    char message[] = "Enterprise AI Coding Sandbox";
    printf("Original:  %s\\n", message);
    reverseString(message);
    printf("Reversed:  %s\\n", message);
    return 0;
}
`,
  },
  {
    id: 'java',
    name: 'Java',
    displayName: 'Java 21',
    version: 'OpenJDK 21 (LTS)',
    filename: 'Main.java',
    monacoLang: 'java',
    extension: 'java',
    category: 'Enterprise / Backend',
    icon: FaJava,
    color: '#EA2D2E',
    iconColor: '#F87171',
    executionStrategy: 'remote-sandbox',
    isExecutable: true,
    starterCode: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        System.out.println("MaVi AI Interview Java 21 Execution Sandbox");
        
        List<String> candidates = Arrays.asList("Alex Rivera", "Sophia Zhang", "Marcus Vance");
        System.out.println("Active Candidate Assessment Pipeline:");
        
        candidates.stream()
            .map(String::toUpperCase)
            .forEach(name -> System.out.println("  ✓ Candidate Verified: " + name));

        System.out.println("\\nJVM Memory Free: " + Runtime.getRuntime().freeMemory() / 1024 + " KB");
    }
}
`,
  },
  {
    id: 'javascript',
    name: 'JavaScript',
    displayName: 'JavaScript (Node 20)',
    version: 'Node.js v20.18 LTS',
    filename: 'index.js',
    monacoLang: 'javascript',
    extension: 'js',
    category: 'Full Stack / Web',
    icon: SiJavascript,
    color: '#F7DF1E',
    iconColor: '#FACC15',
    executionStrategy: 'remote-sandbox',
    isExecutable: true,
    starterCode: `/**
 * JavaScript Algorithm & Event Loop Simulation
 */
function fibonacci(n, memo = {}) {
  if (n in memo) return memo[n];
  if (n <= 1) return n;
  memo[n] = fibonacci(n - 1, memo) + fibonacci(n - 2, memo);
  return memo[n];
}

console.log("MaVi AI Interview Node.js Execution Engine");
console.log("Calculating Fibonacci sequence up to N = 10:");

for (let i = 0; i <= 10; i++) {
  console.log(\`  F(\${i}) = \${fibonacci(i)}\`);
}

console.log("\\nExecution completed with status 0.");
`,
  },
  {
    id: 'typescript',
    name: 'TypeScript',
    displayName: 'TypeScript 5',
    version: 'TypeScript v5.5 (Node 20)',
    filename: 'index.ts',
    monacoLang: 'typescript',
    extension: 'ts',
    category: 'Full Stack / Enterprise',
    icon: SiTypescript,
    color: '#3178C6',
    iconColor: '#60A5FA',
    executionStrategy: 'remote-sandbox',
    isExecutable: true,
    starterCode: `interface CandidateProfile {
  id: string;
  name: string;
  role: string;
  score: number;
}

class AssessmentManager {
  private candidates: CandidateProfile[] = [];

  addCandidate(candidate: CandidateProfile): void {
    this.candidates.push(candidate);
  }

  getTopCandidates(minScore: number): CandidateProfile[] {
    return this.candidates.filter(c => c.score >= minScore);
  }
}

const manager = new AssessmentManager();
manager.addCandidate({ id: 'C1', name: 'Alina Stewart', role: 'Full Stack Engineer', score: 94 });
manager.addCandidate({ id: 'C2', name: 'Jordan Smith', role: 'DevOps Engineer', score: 88 });

console.log("Top Qualified Candidates (Score >= 90):");
console.log(JSON.stringify(manager.getTopCandidates(90), null, 2));
`,
  },
  {
    id: 'sql',
    name: 'SQL',
    displayName: 'SQL',
    version: 'SQLite 3 / MySQL Compatible',
    filename: 'query.sql',
    monacoLang: 'sql',
    extension: 'sql',
    category: 'Database / Analytics',
    icon: SiPostgresql,
    color: '#336791',
    iconColor: '#38BDF8',
    executionStrategy: 'remote-sandbox',
    isExecutable: true,
    starterCode: `-- MaVi AI Interview Analytics Query
-- Retrieve top candidates with completed mock interviews and average score

CREATE TABLE IF NOT EXISTS mock_candidates (
    id INT PRIMARY KEY,
    name VARCHAR(100),
    role VARCHAR(100),
    score INT,
    status VARCHAR(50)
);

INSERT INTO mock_candidates VALUES
(1, 'Alex Rivera', 'Full Stack Developer', 92, 'completed'),
(2, 'Sarah Chen', 'Backend Engineer', 96, 'completed'),
(3, 'Marcus Vance', 'Frontend Developer', 84, 'in_progress'),
(4, 'Elena Rostova', 'Data Scientist', 95, 'completed');

SELECT 
    role, 
    COUNT(*) as total_candidates,
    ROUND(AVG(score), 1) as avg_score,
    MAX(score) as highest_score
FROM mock_candidates
WHERE status = 'completed'
GROUP BY role
ORDER BY avg_score DESC;
`,
  },
  {
    id: 'html',
    name: 'HTML5',
    displayName: 'HTML5',
    version: 'HTML5 Living Standard',
    filename: 'index.html',
    monacoLang: 'html',
    extension: 'html',
    category: 'Frontend / Markup',
    icon: SiHtml5,
    color: '#E34F26',
    iconColor: '#FB923C',
    executionStrategy: 'browser-preview',
    isExecutable: true,
    starterCode: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>MaVi Interactive Assessment</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #0f172a;
      color: #f8fafc;
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 100vh;
      margin: 0;
      padding: 20px;
    }
    .card {
      background: #1e293b;
      border: 1px solid #334155;
      border-radius: 16px;
      padding: 28px;
      max-width: 420px;
      width: 100%;
      box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.5);
    }
    .badge {
      display: inline-block;
      background: #0ea5e9;
      color: white;
      font-size: 11px;
      font-weight: 700;
      padding: 4px 10px;
      border-radius: 9999px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin-bottom: 12px;
    }
    h2 { margin: 0 0 10px 0; font-size: 20px; color: #38bdf8; }
    p { color: #94a3b8; font-size: 14px; line-height: 1.6; margin: 0 0 20px 0; }
    .btn {
      display: block;
      width: 100%;
      text-align: center;
      background: #2563eb;
      color: white;
      text-decoration: none;
      padding: 12px;
      border-radius: 8px;
      font-weight: 600;
      border: none;
      cursor: pointer;
      transition: background 0.2s;
    }
    .btn:hover { background: #1d4ed8; }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">Live Preview Sandbox</span>
    <h2>MaVi Interactive Card</h2>
    <p>This code runs in real-time inside your browser's sandboxed iframe container with full CSS3 and JS support.</p>
    <button class="btn" onclick="alert('Interactive DOM Event Fired!')">Test Interactive Event</button>
  </div>
</body>
</html>
`,
  },
  {
    id: 'css',
    name: 'CSS3',
    displayName: 'CSS3',
    version: 'CSS3 Modern Layouts',
    filename: 'styles.css',
    monacoLang: 'css',
    extension: 'css',
    category: 'Frontend / Styling',
    icon: SiCss,
    color: '#1572B6',
    iconColor: '#38BDF8',
    executionStrategy: 'browser-preview',
    isExecutable: true,
    starterCode: `/* Modern Glassmorphic Dashboard Styles */
:root {
  --primary-color: #2563eb;
  --bg-gradient: linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%);
  --card-bg: rgba(30, 41, 59, 0.7);
  --border-color: rgba(255, 255, 255, 0.1);
}

.ide-workspace {
  background: var(--bg-gradient);
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 20px;
  padding: 24px;
}

.glass-panel {
  background: var(--card-bg);
  backdrop-filter: blur(12px);
  border: 1px solid var(--border-color);
  border-radius: 12px;
  padding: 20px;
  color: #f1f5f9;
  transition: transform 0.2s, box-shadow 0.2s;
}

.glass-panel:hover {
  transform: translateY(-2px);
  box-shadow: 0 12px 24px -10px rgba(0, 0, 0, 0.5);
}
`,
  },
  {
    id: 'go',
    name: 'Go',
    displayName: 'Go',
    version: 'Go 1.23',
    filename: 'main.go',
    monacoLang: 'go',
    extension: 'go',
    category: 'Cloud / Concurrent Systems',
    icon: SiGo,
    color: '#00ADD8',
    iconColor: '#38BDF8',
    executionStrategy: 'remote-sandbox',
    isExecutable: true,
    starterCode: `package main

import (
	"fmt"
	"sync"
	"time"
)

func worker(id int, wg *sync.WaitGroup) {
	defer wg.Done()
	fmt.Printf("Worker %d starting assessment validation\\n", id)
	time.Sleep(100 * time.Millisecond)
	fmt.Printf("Worker %d completed verification\\n", id)
}

func main() {
	fmt.Println("MaVi AI Interview Go Concurrent Worker Engine")
	var wg sync.WaitGroup

	for i := 1; i <= 3; i++ {
		wg.Add(1)
		go worker(i, &wg)
	}

	wg.Wait()
	fmt.Println("All goroutines exited successfully.")
}
`,
  },
  {
    id: 'csharp',
    name: 'C#',
    displayName: 'C# (.NET 8)',
    version: '.NET 8.0 SDK (Mono / Roslyn)',
    filename: 'Program.cs',
    monacoLang: 'csharp',
    extension: 'cs',
    category: 'Enterprise / Desktop / Game Dev',
    icon: TbBrandCSharp,
    color: '#239120',
    iconColor: '#4ADE80',
    executionStrategy: 'remote-sandbox',
    isExecutable: true,
    starterCode: `using System;
using System.Collections.Generic;
using System.Linq;

namespace MaviPlatform
{
    public class Candidate
    {
        public string Name { get; set; } = string.Empty;
        public string Role { get; set; } = string.Empty;
        public int Score { get; set; }
    }

    public class Program
    {
        public static void Main()
        {
            Console.WriteLine("MaVi AI Interview C# .NET 8 Runtime");

            var roster = new List<Candidate>
            {
                new Candidate { Name = "Elena Rivera", Role = "Cloud Architect", Score = 95 },
                new Candidate { Name = "David Kim", Role = "Security Engineer", Score = 89 },
                new Candidate { Name = "Aria Montgomery", Role = "Full Stack Lead", Score = 98 }
            };

            var topPerformers = roster.Where(c => c.Score >= 90).OrderByDescending(c => c.Score);

            Console.WriteLine("Top Performers (Score >= 90):");
            foreach (var cand in topPerformers)
            {
                Console.WriteLine($"  - {cand.Name} ({cand.Role}): {cand.Score}%");
            }
        }
    }
}
`,
  },
  {
    id: 'r',
    name: 'R',
    displayName: 'R',
    version: 'R 4.4.1 (CRAN)',
    filename: 'script.r',
    monacoLang: 'r',
    extension: 'r',
    category: 'Data Science / Statistics',
    icon: SiR,
    color: '#276DC3',
    iconColor: '#60A5FA',
    executionStrategy: 'remote-sandbox',
    isExecutable: true,
    starterCode: `# MaVi AI Interview - Statistical Computing in R
scores <- c(88, 92, 79, 95, 84, 91, 98, 76, 89, 93)

cat("MaVi Assessment Score Analytics:\\n")
cat("Sample Size: ", length(scores), "\\n")
cat("Mean Score:  ", round(mean(scores), 2), "\\n")
cat("Median:      ", median(scores), "\\n")
cat("Std Dev:     ", round(sd(scores), 2), "\\n")
cat("Pass Rate (>=85): ", sum(scores >= 85) / length(scores) * 100, "%\\n")
`,
  },
];

export const SAMPLE_PROBLEMS = [
  {
    id: 'word-puzzle',
    title: 'The Word Puzzle (Meta SWE Practice)',
    difficulty: 'Medium',
    category: 'Heuristic Search / Elimination',
    languageId: 'python',
    filename: 'main.py',
    description: `Welcome to your Meta practice interview. Use this session to familiarize yourself with the CoderPad environment that you will be using in your AI-Enabled SWE Coding interview. We've included a sample question, so that you have the option of experiencing the platform in a realistic way.

### The Puzzle
I've written a new game, and it works like this:
* Puzzle has a secret word.
* The player needs to guess the secret word, ideally in as few guesses as possible.
* When you guess a word via \`Puzzle.guess\`, you get information about each letter in your guess:
  * \`Match.YES\`: if the secret word has that letter in that exact spot.
  * \`Match.MOVE\`: if that letter is in the secret word, but in a different position.
  * \`Match.NO\`: if that letter cannot be used.
* If you can't guess it, you can give up via \`Puzzle.admitDefeat\` to get the secret word.`,
    tasks: [
      'Explore the code. Figure out how the existing code works.',
      'Press the green Run button to execute the code.',
      'Use the dropdown arrow to select a different runnable. Run the unit tests.',
      'Fix the code to pass the unit tests. There might be bugs.',
      'Implement the Solver to play the game and beat the puzzle.',
      'Use the AI Assistant as much or as little as you would like.',
    ],
  },
  {
    id: 'two-sum',
    title: 'Two Sum (Optimal Hash Map)',
    difficulty: 'Easy',
    category: 'Hash Tables / Arrays',
    languageId: 'cpp',
    filename: 'main.cpp',
    description: `Given an array of integers \`nums\` and an integer \`target\`, return indices of the two numbers such that they add up to \`target\`.

You may assume that each input would have exactly one solution, and you may not use the same element twice. You can return the answer in any order.`,
    tasks: [
      'Implement an O(N) time complexity solution using a hash map.',
      'Handle negative integers and duplicate values safely.',
      'Verify memory constraints do not exceed O(N).',
    ],
  },
  {
    id: 'valid-palindrome',
    title: 'Valid Palindrome (Two Pointers)',
    difficulty: 'Easy',
    category: 'Strings / Two Pointers',
    languageId: 'c',
    filename: 'main.c',
    description: `A phrase is a palindrome if, after converting all uppercase letters into lowercase letters and removing all non-alphanumeric characters, it reads the same forward and backward. Alphanumeric characters include letters and numbers.`,
    tasks: [
      'In-place string comparison with two pointers.',
      'Ignore case differences and non-alphanumeric symbols.',
      'Achieve O(1) auxiliary space complexity.',
    ],
  },
  {
    id: 'lru-cache',
    title: 'LRU Cache Design',
    difficulty: 'Hard',
    category: 'System Design / Data Structures',
    languageId: 'java',
    filename: 'Main.java',
    description: `Design a data structure that follows the constraints of a Least Recently Used (LRU) cache. Implement the \`LRUCache\` class with \`get(key)\` and \`put(key, value)\` operating in O(1) average time complexity.`,
    tasks: [
      'Use a doubly linked list coupled with an internal HashMap.',
      'Evict the least recently accessed item when capacity is exceeded.',
      'Update item recency upon both get and put operations.',
    ],
  },
  {
    id: 'sql-interview-metrics',
    title: 'Candidate Interview Conversion Funnel',
    difficulty: 'Medium',
    category: 'SQL Analytics / Window Functions',
    languageId: 'sql',
    filename: 'query.sql',
    description: `Calculate recruiter interview pass rates, average technical scores, and total completed assessments grouped by role, filtering out incomplete submissions.`,
    tasks: [
      'Aggregate completion rates across engineering roles.',
      'Calculate average assessment scores rounded to 1 decimal place.',
      'Filter out non-completed interview records.',
    ],
  },
];
