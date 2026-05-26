export const INTERVIEW_CATEGORIES = [
  'JavaScript', 'Python', 'Java', 'React', 'Node.js',
  'Data Structures', 'Algorithms', 'System Design', 'Database', 'SQL',
  'HTML/CSS', 'TypeScript', 'REST APIs', 'Git', 'DevOps',
  'Cloud Computing', 'Machine Learning', 'General HR', 'Behavioral',
];

export const DIFFICULTY_LEVELS = [
  { value: 'beginner', label: 'Beginner', color: 'text-emerald-400', bg: 'bg-emerald-500/15' },
  { value: 'intermediate', label: 'Intermediate', color: 'text-amber-400', bg: 'bg-amber-500/15' },
  { value: 'advanced', label: 'Advanced', color: 'text-red-400', bg: 'bg-red-500/15' },
];

export const POST_TYPES = [
  { value: 'discussion', label: 'Discussion', icon: '💬' },
  { value: 'question', label: 'Question', icon: '❓' },
  { value: 'experience', label: 'Experience', icon: '📝' },
  { value: 'tip', label: 'Tip', icon: '💡' },
];

export function getScoreColor(score) {
  if (score >= 8) return 'text-emerald-400';
  if (score >= 6) return 'text-primary-400';
  if (score >= 4) return 'text-amber-400';
  return 'text-red-400';
}

export function getScoreLabel(score) {
  if (score >= 8) return 'Excellent';
  if (score >= 6) return 'Good';
  if (score >= 4) return 'Average';
  return 'Needs Improvement';
}

export function formatDuration(seconds) {
  if (!seconds) return '0m';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function formatDate(dateStr) {
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric'
  });
}

export function timeAgo(dateStr) {
  const seconds = Math.floor((new Date() - new Date(dateStr)) / 1000);
  const intervals = [
    { label: 'y', seconds: 31536000 },
    { label: 'mo', seconds: 2592000 },
    { label: 'd', seconds: 86400 },
    { label: 'h', seconds: 3600 },
    { label: 'm', seconds: 60 },
  ];
  for (const { label, seconds: s } of intervals) {
    const count = Math.floor(seconds / s);
    if (count >= 1) return `${count}${label} ago`;
  }
  return 'just now';
}
