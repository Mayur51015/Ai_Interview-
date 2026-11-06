-- Migration 002: Seed Roles, Permissions, and RBAC mappings

-- 1. Insert Roles
INSERT INTO roles (name, description) VALUES
('Candidate', 'Standard candidate with access to mock interviews, basic coding playground, and community'),
('Premium Candidate', 'Enhanced candidate with access to deep AI analysis, live sessions, and resume analysis'),
('Interviewer', 'Technical interviewer capable of conducting live technical rooms and rating sessions'),
('Moderator', 'Community moderator with permissions to review and moderate user content'),
('Admin', 'Platform administrator with user management and metric inspection capabilities'),
('Super Admin', 'Full system authority over platform configuration, roles, and administrative functions')
ON DUPLICATE KEY UPDATE description = VALUES(description);

-- 2. Insert Permissions
INSERT INTO permissions (name, description) VALUES
('profile.read', 'View own or public candidate profiles'),
('profile.update', 'Update own profile and career preferences'),
('interview.create', 'Create and participate in mock AI interviews'),
('interview.read.own', 'View own past interview sessions and scorecards'),
('interview.read.assigned', 'View assigned live candidate interviews'),
('interview.premium_ai', 'Access advanced Gemini 1.5 Pro deep interview analysis'),
('resume.upload', 'Upload resumes and view skill gap breakdown'),
('analytics.read.own', 'Access personal performance analytics and progress trends'),
('community.post', 'Publish discussions, questions, and replies in community'),
('community.moderate', 'Moderate community posts and comments'),
('users.manage', 'View and manage user accounts and role assignments'),
('platform.manage', 'Access system audit logs and manage platform settings')
ON DUPLICATE KEY UPDATE description = VALUES(description);

-- 3. Map Role Permissions
-- Helper procedure to grant permission safely
-- Candidate permissions
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.name = 'Candidate' AND p.name IN (
  'profile.read',
  'profile.update',
  'interview.create',
  'interview.read.own',
  'resume.upload',
  'analytics.read.own',
  'community.post'
);

-- Premium Candidate permissions
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.name = 'Premium Candidate' AND p.name IN (
  'profile.read',
  'profile.update',
  'interview.create',
  'interview.read.own',
  'interview.premium_ai',
  'resume.upload',
  'analytics.read.own',
  'community.post'
);

-- Interviewer permissions
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.name = 'Interviewer' AND p.name IN (
  'profile.read',
  'profile.update',
  'interview.create',
  'interview.read.own',
  'interview.read.assigned',
  'interview.premium_ai',
  'resume.upload',
  'analytics.read.own',
  'community.post'
);

-- Moderator permissions
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.name = 'Moderator' AND p.name IN (
  'profile.read',
  'profile.update',
  'community.post',
  'community.moderate'
);

-- Admin permissions
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.name = 'Admin' AND p.name IN (
  'profile.read',
  'profile.update',
  'interview.create',
  'interview.read.own',
  'interview.read.assigned',
  'interview.premium_ai',
  'resume.upload',
  'analytics.read.own',
  'community.post',
  'community.moderate',
  'users.manage'
);

-- Super Admin permissions (All permissions)
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.name = 'Super Admin';

