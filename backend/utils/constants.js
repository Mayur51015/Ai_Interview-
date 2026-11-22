/**
 * Application-wide constants.
 * Centralizes magic strings and configuration values.
 */

// Interview difficulty levels
const DIFFICULTY_LEVELS = {
  BEGINNER: 'beginner',
  INTERMEDIATE: 'intermediate',
  ADVANCED: 'advanced',
};

// Interview status lifecycle
const INTERVIEW_STATUS = {
  PENDING: 'pending',
  IN_PROGRESS: 'in_progress',
  ALL_QUESTIONS_ANSWERED: 'all_questions_answered',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  FAILED: 'failed',
};

// Interview categories / domains
const INTERVIEW_CATEGORIES = [
  'JavaScript',
  'Python',
  'Java',
  'React',
  'Node.js',
  'Data Structures',
  'Algorithms',
  'System Design',
  'Database',
  'SQL',
  'HTML/CSS',
  'TypeScript',
  'REST APIs',
  'Git',
  'DevOps',
  'Cloud Computing',
  'Machine Learning',
  'General HR',
  'Behavioral',
];

// User roles
const USER_ROLES = {
  USER: 'user',
  ADMIN: 'admin',
  MODERATOR: 'moderator',
};

// Post types for community
const POST_TYPES = {
  DISCUSSION: 'discussion',
  QUESTION: 'question',
  EXPERIENCE: 'experience',
  TIP: 'tip',
};

// Pagination defaults
const PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 10,
  MAX_LIMIT: 50,
};

// Score boundaries
const SCORE = {
  MIN: 0,
  MAX: 10,
};

module.exports = {
  DIFFICULTY_LEVELS,
  INTERVIEW_STATUS,
  INTERVIEW_CATEGORIES,
  USER_ROLES,
  POST_TYPES,
  PAGINATION,
  SCORE,
};
