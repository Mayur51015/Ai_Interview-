-- ========================================================================
-- Migration: 017_create_evaluation_audit_logs.sql
-- Description: Creates evaluation_audit_logs table for human reviewer audit
--              panel, dispute resolution, and adversarial override tracking.
-- Phase 6.5: Human Reviewer Audit Panel
-- ========================================================================

CREATE TABLE IF NOT EXISTS evaluation_audit_logs (
    id VARCHAR(36) PRIMARY KEY,
    interview_id VARCHAR(64) NOT NULL,
    question_number INT NULL,
    reviewer_id VARCHAR(36) NOT NULL,
    action ENUM('CONFIRM_ADVERSARIAL', 'OVERRIDE_SCORE', 'DISMISS_FLAG', 'RE_EVALUATE') NOT NULL,
    original_score DECIMAL(3,1) NULL,
    adjusted_score DECIMAL(3,1) NULL,
    reason_code VARCHAR(64) NOT NULL,
    reviewer_notes TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_audit_reviewer FOREIGN KEY (reviewer_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_audit_interview (interview_id),
    INDEX idx_audit_reviewer (reviewer_id),
    INDEX idx_audit_action (action),
    INDEX idx_audit_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
