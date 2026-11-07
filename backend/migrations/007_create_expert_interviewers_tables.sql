-- ========================================================================
-- Migration: 007_create_expert_interviewers_tables.sql
-- Description: MaVi Expert Interviewers (Free Human Interviewer Marketplace)
--              Includes interviewer profiles, skills, experience, availability,
--              free bookings, evaluations, reviews, and admin verification logs.
-- ========================================================================

-- 1. Insert Granular Permissions for Expert Interviewers
INSERT IGNORE INTO permissions (name, description) VALUES
('interviewer.profile.manage', 'Create and update expert interviewer profile, skills, and experience'),
('interviewer.availability.manage', 'Configure weekly recurring and specific date availability slots'),
('interviewer.booking.respond', 'Accept, reject, or reschedule free interview bookings'),
('interviewer.evaluation.submit', 'Submit post-interview evaluation scorecards and feedback'),
('candidate.interviewer.browse', 'Discover and filter verified expert interviewers'),
('candidate.interviewer.book', 'Submit free interview booking requests to verified interviewers'),
('candidate.interviewer.review', 'Submit rating and review after a completed interview session'),
('admin.interviewers.verify', 'Verify, approve, reject, or suspend expert interviewer profiles');

-- Map to Candidate / Fresher
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.name IN ('Candidate', 'Fresher', 'Premium Candidate')
AND p.name IN (
    'candidate.interviewer.browse',
    'candidate.interviewer.book',
    'candidate.interviewer.review',
    'interviewer.profile.manage',
    'interviewer.availability.manage',
    'interviewer.booking.respond',
    'interviewer.evaluation.submit'
);

-- Map to Recruiter / Interviewer
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.name IN ('Recruiter', 'Interviewer')
AND p.name IN (
    'interviewer.profile.manage',
    'interviewer.availability.manage',
    'interviewer.booking.respond',
    'interviewer.evaluation.submit',
    'candidate.interviewer.browse'
);

-- Map to Admin and Super Admin
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r, permissions p
WHERE r.name IN ('Admin', 'Super Admin');

-- 2. Create interviewer_profiles table
CREATE TABLE IF NOT EXISTS interviewer_profiles (
    id VARCHAR(36) PRIMARY KEY,
    user_id VARCHAR(36) NOT NULL UNIQUE,
    headline VARCHAR(150) NOT NULL,
    company_name VARCHAR(150) NULL,
    designation VARCHAR(150) NOT NULL,
    experience_years INT NOT NULL DEFAULT 1,
    bio TEXT NOT NULL,
    areas_of_expertise JSON NULL,
    interview_categories JSON NULL,
    preferred_languages JSON NULL,
    linkedin_url VARCHAR(255) NULL,
    github_url VARCHAR(255) NULL,
    portfolio_url VARCHAR(255) NULL,
    availability_status ENUM('available', 'busy', 'offline') NOT NULL DEFAULT 'available',
    verification_status ENUM('pending', 'verified', 'rejected', 'suspended') NOT NULL DEFAULT 'pending',
    rejection_reason TEXT NULL,
    verified_at TIMESTAMP NULL,
    verified_by VARCHAR(36) NULL,
    rating DECIMAL(3,2) NOT NULL DEFAULT 5.00,
    total_reviews INT NOT NULL DEFAULT 0,
    total_interviews INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_interviewer_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_interviewer_verified_by FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_interviewer_status (verification_status),
    INDEX idx_interviewer_avail (availability_status),
    INDEX idx_interviewer_rating (rating),
    INDEX idx_interviewer_exp (experience_years)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Create interviewer_skills table
CREATE TABLE IF NOT EXISTS interviewer_skills (
    id INT AUTO_INCREMENT PRIMARY KEY,
    interviewer_id VARCHAR(36) NOT NULL,
    skill_name VARCHAR(100) NOT NULL,
    category ENUM('programming_language', 'framework', 'technology', 'tool', 'domain') NOT NULL DEFAULT 'technology',
    proficiency ENUM('beginner', 'intermediate', 'advanced', 'expert') NOT NULL DEFAULT 'expert',
    years_of_experience INT DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_interviewer_skills_prof FOREIGN KEY (interviewer_id) REFERENCES interviewer_profiles(id) ON DELETE CASCADE,
    UNIQUE KEY uk_interviewer_skill (interviewer_id, skill_name),
    INDEX idx_interviewer_skills_name (skill_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Create interviewer_experience table
CREATE TABLE IF NOT EXISTS interviewer_experience (
    id VARCHAR(36) PRIMARY KEY,
    interviewer_id VARCHAR(36) NOT NULL,
    title VARCHAR(150) NOT NULL,
    company VARCHAR(150) NOT NULL,
    location VARCHAR(150) NULL,
    start_date DATE NOT NULL,
    end_date DATE NULL,
    is_current BOOLEAN NOT NULL DEFAULT FALSE,
    description TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_interviewer_exp_prof FOREIGN KEY (interviewer_id) REFERENCES interviewer_profiles(id) ON DELETE CASCADE,
    INDEX idx_interviewer_exp_lookup (interviewer_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Create interviewer_availability table
CREATE TABLE IF NOT EXISTS interviewer_availability (
    id VARCHAR(36) PRIMARY KEY,
    interviewer_id VARCHAR(36) NOT NULL,
    day_of_week TINYINT NULL, -- 0 (Sunday) to 6 (Saturday) for recurring weekly schedule
    specific_date DATE NULL,  -- YYYY-MM-DD for date-specific slots or exceptions
    start_time TIME NOT NULL, -- HH:MM:SS
    end_time TIME NOT NULL,   -- HH:MM:SS
    slot_duration_minutes INT NOT NULL DEFAULT 45,
    timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
    is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_interviewer_avail_prof FOREIGN KEY (interviewer_id) REFERENCES interviewer_profiles(id) ON DELETE CASCADE,
    INDEX idx_avail_interviewer (interviewer_id),
    INDEX idx_avail_date (specific_date),
    INDEX idx_avail_dow (day_of_week)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Create interviewer_bookings table (Free Booking Workflow)
CREATE TABLE IF NOT EXISTS interviewer_bookings (
    id VARCHAR(36) PRIMARY KEY,
    candidate_id VARCHAR(36) NOT NULL,
    interviewer_id VARCHAR(36) NOT NULL,
    room_id VARCHAR(64) NOT NULL UNIQUE,
    interview_type VARCHAR(100) NOT NULL,
    skills_topic JSON NULL,
    scheduled_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    duration_minutes INT NOT NULL DEFAULT 45,
    scheduled_at TIMESTAMP NOT NULL,
    preparation_notes TEXT NULL,
    rejection_reason TEXT NULL,
    reschedule_proposed_date DATE NULL,
    reschedule_proposed_start_time TIME NULL,
    reschedule_proposed_end_time TIME NULL,
    reschedule_notes TEXT NULL,
    status ENUM('pending', 'accepted', 'rejected', 'reschedule_requested', 'cancelled', 'in_progress', 'completed', 'no_show') NOT NULL DEFAULT 'pending',
    cancelled_by VARCHAR(36) NULL,
    cancellation_reason TEXT NULL,
    started_at TIMESTAMP NULL,
    completed_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_booking_candidate FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_booking_interviewer FOREIGN KEY (interviewer_id) REFERENCES interviewer_profiles(id) ON DELETE CASCADE,
    CONSTRAINT fk_booking_cancelled_by FOREIGN KEY (cancelled_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_booking_candidate (candidate_id),
    INDEX idx_booking_interviewer (interviewer_id),
    INDEX idx_booking_scheduled (scheduled_at),
    INDEX idx_booking_status (status),
    INDEX idx_booking_room (room_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Create interviewer_evaluations table (Post-Interview Scorecard & Feedback)
CREATE TABLE IF NOT EXISTS interviewer_evaluations (
    id VARCHAR(36) PRIMARY KEY,
    booking_id VARCHAR(36) NOT NULL UNIQUE,
    interviewer_id VARCHAR(36) NOT NULL,
    candidate_id VARCHAR(36) NOT NULL,
    overall_score DECIMAL(3,1) NOT NULL,
    technical_score DECIMAL(3,1) NOT NULL,
    problem_solving_score DECIMAL(3,1) NOT NULL,
    communication_score DECIMAL(3,1) NOT NULL,
    confidence_score DECIMAL(3,1) NOT NULL,
    strengths JSON NULL,
    growth_areas JSON NULL,
    detailed_feedback TEXT NOT NULL,
    recommended_topics JSON NULL,
    recommendation ENUM('strong_hire', 'hire', 'leaning_hire', 'no_hire') NOT NULL DEFAULT 'hire',
    is_locked BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_interviewer_eval_booking FOREIGN KEY (booking_id) REFERENCES interviewer_bookings(id) ON DELETE CASCADE,
    CONSTRAINT fk_interviewer_eval_interviewer FOREIGN KEY (interviewer_id) REFERENCES interviewer_profiles(id) ON DELETE CASCADE,
    CONSTRAINT fk_interviewer_eval_candidate FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_interviewer_eval_cand (candidate_id),
    INDEX idx_interviewer_eval_int (interviewer_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Create interviewer_reviews table (Candidate Rating & Review for Interviewer)
CREATE TABLE IF NOT EXISTS interviewer_reviews (
    id VARCHAR(36) PRIMARY KEY,
    booking_id VARCHAR(36) NOT NULL UNIQUE,
    candidate_id VARCHAR(36) NOT NULL,
    interviewer_id VARCHAR(36) NOT NULL,
    rating INT NOT NULL CHECK (rating >= 1 AND rating <= 5),
    technical_depth_rating INT NOT NULL DEFAULT 5 CHECK (technical_depth_rating >= 1 AND technical_depth_rating <= 5),
    punctuality_rating INT NOT NULL DEFAULT 5 CHECK (punctuality_rating >= 1 AND punctuality_rating <= 5),
    helpfulness_rating INT NOT NULL DEFAULT 5 CHECK (helpfulness_rating >= 1 AND helpfulness_rating <= 5),
    review_text TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_interviewer_rev_booking FOREIGN KEY (booking_id) REFERENCES interviewer_bookings(id) ON DELETE CASCADE,
    CONSTRAINT fk_interviewer_rev_cand FOREIGN KEY (candidate_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_interviewer_rev_int FOREIGN KEY (interviewer_id) REFERENCES interviewer_profiles(id) ON DELETE CASCADE,
    INDEX idx_interviewer_rev_lookup (interviewer_id),
    INDEX idx_interviewer_rev_cand (candidate_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Create interviewer_verification_logs table (Admin Audit Trail)
CREATE TABLE IF NOT EXISTS interviewer_verification_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    interviewer_id VARCHAR(36) NOT NULL,
    admin_id VARCHAR(36) NOT NULL,
    action ENUM('approved', 'rejected', 'suspended', 'reinstated') NOT NULL,
    notes TEXT NULL,
    previous_status VARCHAR(50) NOT NULL,
    new_status VARCHAR(50) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_interviewer_vlog_int FOREIGN KEY (interviewer_id) REFERENCES interviewer_profiles(id) ON DELETE CASCADE,
    CONSTRAINT fk_interviewer_vlog_admin FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_interviewer_vlog_int (interviewer_id),
    INDEX idx_interviewer_vlog_admin (admin_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
