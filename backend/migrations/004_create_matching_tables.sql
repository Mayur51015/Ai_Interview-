-- ========================================================================
-- Migration: 004_create_matching_tables.sql
-- Description: Creates on-demand recruiter matching tables:
--              interview_requests, interview_assignments, matching_logs
--              and adds index & permissions for Live Connect.
-- ========================================================================

-- 1. Permissions for Live Connect & Matching
INSERT IGNORE INTO permissions (name, description) VALUES
('interview.request.create', 'Create an on-demand live mock interview request'),
('interview.request.cancel', 'Cancel a pending live mock interview request'),
('recruiter.assignments.view', 'View incoming live interview requests and offers'),
('recruiter.assignments.respond', 'Accept or decline assigned live interview requests');

-- Map to Fresher
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.name IN ('Fresher', 'Candidate')
AND p.name IN ('interview.request.create', 'interview.request.cancel');

-- Map to Recruiter
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.name IN ('Recruiter', 'Interviewer')
AND p.name IN ('recruiter.assignments.view', 'recruiter.assignments.respond');

-- 2. Create interview_requests table
CREATE TABLE IF NOT EXISTS interview_requests (
    id VARCHAR(36) PRIMARY KEY,
    fresher_id VARCHAR(36) NOT NULL,
    target_role VARCHAR(150) NOT NULL,
    difficulty ENUM('beginner', 'intermediate', 'advanced') NOT NULL DEFAULT 'intermediate',
    skills_required JSON NULL,
    notes TEXT NULL,
    status ENUM('pending', 'matching', 'offered', 'accepted', 'in_progress', 'completed', 'cancelled', 'expired', 'no_match') NOT NULL DEFAULT 'pending',
    assigned_recruiter_id VARCHAR(36) NULL,
    room_id VARCHAR(64) NULL,
    expires_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_req_fresher FOREIGN KEY (fresher_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_req_recruiter FOREIGN KEY (assigned_recruiter_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_req_fresher (fresher_id),
    INDEX idx_req_status (status),
    INDEX idx_req_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Create interview_assignments table (sequential recruiter dispatch)
CREATE TABLE IF NOT EXISTS interview_assignments (
    id VARCHAR(36) PRIMARY KEY,
    request_id VARCHAR(36) NOT NULL,
    recruiter_id VARCHAR(36) NOT NULL,
    status ENUM('offered', 'accepted', 'declined', 'expired', 'cancelled') NOT NULL DEFAULT 'offered',
    rank_score DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    score_breakdown JSON NULL,
    offered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP NOT NULL,
    responded_at TIMESTAMP NULL,
    response_time_seconds INT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_assign_request FOREIGN KEY (request_id) REFERENCES interview_requests(id) ON DELETE CASCADE,
    CONSTRAINT fk_assign_recruiter FOREIGN KEY (recruiter_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_assign_req (request_id),
    INDEX idx_assign_recruiter (recruiter_id),
    INDEX idx_assign_status (status),
    INDEX idx_assign_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Create matching_logs table for audit & telemetry
CREATE TABLE IF NOT EXISTS matching_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    request_id VARCHAR(36) NOT NULL,
    eligible_candidates_count INT NOT NULL DEFAULT 0,
    selected_recruiter_id VARCHAR(36) NULL,
    ranking_payload JSON NULL,
    decision_reason VARCHAR(255) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_match_log_req (request_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

