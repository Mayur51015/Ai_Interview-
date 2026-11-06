-- ========================================================================
-- Migration: 003_add_recruiter_schema.sql
-- Description: Add Fresher and Recruiter roles, recruiter profiles, skills,
--              availability state, and role-permission mappings.
-- ========================================================================

-- 1. Ensure 'Fresher' and 'Recruiter' roles exist
INSERT IGNORE INTO roles (id, name, description) VALUES
(7, 'Fresher', 'Fresher job-seeker preparing with AI and on-demand recruiter interviews'),
(8, 'Recruiter', 'Industry recruiter/interviewer conducting on-demand mock interviews');

-- 2. Add granular permissions for Recruiter and Admin management
INSERT IGNORE INTO permissions (name, description) VALUES
('recruiter.profile.read', 'View recruiter profile and verification status'),
('recruiter.profile.update', 'Update recruiter professional profile and skills'),
('recruiter.availability.manage', 'Toggle ONLINE, OFFLINE, and BUSY status'),
('recruiter.requests.receive', 'Receive and accept/reject live interview requests'),
('recruiter.interviews.conduct', 'Conduct authorized live video interviews'),
('recruiter.feedback.submit', 'Submit structured candidate evaluation and feedback'),
('admin.recruiters.read', 'List and inspect pending recruiter applications'),
('admin.recruiters.verify', 'Approve, reject, or suspend recruiter verification'),
('admin.users.manage', 'Suspend or reinstate user accounts'),
('admin.telemetry.read', 'View platform-wide match metrics and AI usage');

-- 3. Map permissions to Fresher role
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.name IN ('Fresher', 'Candidate')
AND p.name IN (
    'profile.read', 'profile.update',
    'interview.create', 'interview.read.own',
    'resume.upload', 'analytics.read.own',
    'community.post'
);

-- 4. Map permissions to Recruiter role
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.name IN ('Recruiter', 'Interviewer')
AND p.name IN (
    'profile.read', 'profile.update',
    'recruiter.profile.read', 'recruiter.profile.update',
    'recruiter.availability.manage', 'recruiter.requests.receive',
    'recruiter.interviews.conduct', 'recruiter.feedback.submit',
    'interview.read.assigned', 'interview.evaluate',
    'community.post'
);

-- 5. Map permissions to Admin and Super Admin
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.name IN ('Admin', 'Super Admin');

-- 6. Create Recruiter Profiles Table
CREATE TABLE IF NOT EXISTS recruiter_profiles (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL UNIQUE,
    company_name VARCHAR(150) NOT NULL,
    job_title VARCHAR(150) NOT NULL,
    experience_years INT NOT NULL DEFAULT 1,
    linkedin_url VARCHAR(255) NOT NULL,
    bio TEXT,
    verification_status ENUM('pending', 'verified', 'rejected', 'suspended') NOT NULL DEFAULT 'pending',
    verification_doc_id VARCHAR(36) NULL,
    rejection_reason TEXT NULL,
    verified_at TIMESTAMP NULL,
    verified_by VARCHAR(36) NULL,
    rating DECIMAL(3,2) NOT NULL DEFAULT 5.00,
    total_interviews INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_recruiter_profile_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_recruiter_verified_by FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_recruiter_status (verification_status),
    INDEX idx_recruiter_rating (rating)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Create Recruiter Skills & Categories Table
CREATE TABLE IF NOT EXISTS recruiter_skills (
    id INT AUTO_INCREMENT PRIMARY KEY,
    recruiter_id VARCHAR(36) NOT NULL,
    skill_name VARCHAR(100) NOT NULL,
    category VARCHAR(100) NOT NULL DEFAULT 'General',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_recruiter_skills_recruiter FOREIGN KEY (recruiter_id) REFERENCES recruiter_profiles(id) ON DELETE CASCADE,
    UNIQUE KEY uk_recruiter_skill (recruiter_id, skill_name),
    INDEX idx_recruiter_skill_name (skill_name),
    INDEX idx_recruiter_category (category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Create Recruiter Availability Table
CREATE TABLE IF NOT EXISTS recruiter_availability (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL UNIQUE,
    status ENUM('ONLINE', 'OFFLINE', 'BUSY') NOT NULL DEFAULT 'OFFLINE',
    last_heartbeat TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    active_session_id VARCHAR(100) NULL,
    max_daily_interviews INT NOT NULL DEFAULT 5,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_recruiter_avail_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_recruiter_avail_status (status),
    INDEX idx_recruiter_heartbeat (last_heartbeat)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

