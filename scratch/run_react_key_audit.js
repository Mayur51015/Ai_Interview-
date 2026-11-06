const fs = require('fs');
const path = require('path');

function walk(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    const full = path.join(dir, file);
    const stat = fs.statSync(full);
    if (stat && stat.isDirectory()) {
      results = results.concat(walk(full));
    } else if (file.endsWith('.jsx') || file.endsWith('.js')) {
      results.push(full);
    }
  });
  return results;
}

const files = walk(path.resolve('c:/Users/mayur/Desktop/MaviAI-INterview/frontend/src'));
let issues = [];
let allKeys = [];

files.forEach(f => {
  const content = fs.readFileSync(f, 'utf8');
  const lines = content.split('\n');
  lines.forEach((line, idx) => {
    // Check for index based keys like key={idx}, key={index}, key={i}
    if (line.match(/key=\{(?:idx|index|i)\}/) && !f.includes('test')) {
      issues.push(`${f}:${idx+1}: ${line.trim()}`);
    }
    if (line.match(/key=\{undefined\}/) || line.match(/key=\{null\}/)) {
      issues.push(`${f}:${idx+1} (null/undefined key): ${line.trim()}`);
    }
    const keyMatch = line.match(/key=\{([^}]+)\}/);
    if (keyMatch) {
      allKeys.push({ file: path.basename(f), line: idx+1, keyVal: keyMatch[1].trim() });
    }
  });
});

console.log('Total key attributes found:', allKeys.length);
console.log('Index-based or null/undefined key issues found:', issues.length);
issues.forEach(i => console.log('  ', i));
