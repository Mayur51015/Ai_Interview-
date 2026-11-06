-- ========================================================================
-- Migration: 005_create_evaluation_tables.sql
-- Description: Creates interview_evaluations (recruiter rubric for candidate)
--              and recruiter_reviews (fresher feedback for recruiter)
--              with permissions and analytics indexation.
-- ========================================================================

-- 1. Permissions for Evaluation and Reviews
INSERT IGNORE INTO permissions (name, description) VALUES
('interview.evaluation.create', 'Submit candidate evaluation rubric and scores'),
('interview.evaluation.read', 'View interview evaluation report and feedback'),
('interview.review.create', 'Submit recruiter rating and review'),
('interview.review.read', 'View recruiter ratings and feedback');

-- Map to Recruiter
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.name IN ('Recruiter', 'Interviewer')
AND p.name IN ('interview.evaluation.create', 'interview.evaluation.read', 'interview.review.read');

-- Map to Fresher
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.name IN ('Fresher', 'Candidate')
AND p.name IN ('interview.evaluation.read', 'interview.review.create');

-- Map to Admin
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.name IN ('Admin', 'Super Admin');

-- 2. Create interview_evaluations table (Recruiter -> Fresher Rubric)
CREATE TABLE IF NOT EXISTS interview_evaluations (
    id VARCHAR(36) PRIMARY KEY,
    request_id VARCHAR(36) NOT NULL,
    recruiter_id VARCHAR(36) NOT NULL,
    fresher_id VARCHAR(36) NOT NULL,
    technical_score DECIMAL(3,1) NOT NULL,
    communication_score DECIMAL(3,1) NOT NULL,
    problem_solving_score DECIMAL(3,1) NOT NULL,
    overall_score DECIMAL(3,1) NOT NULL,
    recommendation ENUM('strong_hire', 'hire', 'leaning_hire', 'no_hire') NOT NULL DEFAULT 'hire',
    strengths JSON NULL,
    growth_areas JSON NULL,
    actionable_feedback TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_eval_request FOREIGN KEY (request_id) REFERENCES interview_requests(id) ON DELETE CASCADE,
    CONSTRAINT fk_eval_recruiter FOREIGN KEY (recruiter_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_eval_fresher FOREIGN KEY (fresher_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE KEY uk_eval_request (request_id),
    INDEX idx_eval_fresher (fresher_id),
    INDEX idx_eval_recruiter (recruiter_id),
    INDEX idx_eval_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Create recruiter_reviews table (Fresher -> Recruiter Rating)
CREATE TABLE IF NOT EXISTS recruiter_reviews (
    id VARCHAR(36) PRIMARY KEY,
    request_id VARCHAR(36) NOT NULL,
    fresher_id VARCHAR(36) NOT NULL,
    recruiter_id VARCHAR(36) NOT NULL,
    rating INT NOT NULL CHECK (rating >= 1 AND rating <= 5),
    punctuality_rating INT NOT NULL DEFAULT 5 CHECK (punctuality_rating >= 1 AND punctuality_rating <= 5),
    helpfulness_rating INT NOT NULL DEFAULT 5 CHECK (helpfulness_rating >= 1 AND helpfulness_rating <= 5),
    feedback_quality_rating INT NOT NULL DEFAULT 5 CHECK (feedback_quality_rating >= 1 AND feedback_quality_rating <= 5),
    review_text TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_rev_request FOREIGN KEY (request_id) REFERENCES interview_requests(id) ON DELETE CASCADE,
    CONSTRAINT fk_rev_fresher FOREIGN KEY (fresher_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_rev_recruiter FOREIGN KEY (recruiter_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE KEY uk_rev_request (request_id),
    INDEX idx_rev_recruiter (recruiter_id),
    INDEX idx_rev_fresher (fresher_id),
    INDEX idx_rev_rating (rating)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

