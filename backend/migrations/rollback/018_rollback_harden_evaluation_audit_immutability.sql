-- ========================================================================
-- Rollback Migration: 018_rollback_harden_evaluation_audit_immutability.sql
-- Description: Reverts Migration 018 changes from evaluation_audit_logs table.
--              Includes defensive orphan resolution for NULL or deleted reviewer_id
--              before re-enforcing NOT NULL and FOREIGN KEY constraint.
-- ========================================================================

-- 1. Drop immutability triggers
DROP TRIGGER IF EXISTS trg_eval_audit_prevent_delete;
DROP TRIGGER IF EXISTS trg_eval_audit_prevent_update;

-- 2. Drop added indexes and columns
ALTER TABLE evaluation_audit_logs
    DROP INDEX idx_audit_reviewer_email,
    DROP INDEX idx_audit_interview_version,
    DROP INDEX uq_audit_event_id,
    DROP COLUMN reviewer_ip,
    DROP COLUMN reviewer_role,
    DROP COLUMN reviewer_name,
    DROP COLUMN reviewer_email,
    DROP COLUMN score_delta,
    DROP COLUMN previous_score,
    DROP COLUMN resolution_version,
    DROP COLUMN audit_event_id;

-- 3. Defensive cleanup for deleted/NULL reviewers before re-enforcing foreign key
-- Ensure a dedicated system tombstone user exists to preserve attribution without misassigning to an active admin
INSERT IGNORE INTO users (id, email, status) 
VALUES ('00000000-0000-0000-0000-000000000000', 'archived-reviewer@system.internal', 'inactive');
INSERT IGNORE INTO user_profiles (id, user_id, first_name, last_name) 
VALUES ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000000', 'Archived Reviewer', '(Account Deleted)');

-- Remap orphaned/NULL reviewers to the archived tombstone placeholder
UPDATE evaluation_audit_logs
SET reviewer_id = '00000000-0000-0000-0000-000000000000'
WHERE reviewer_id IS NULL OR reviewer_id NOT IN (SELECT id FROM users);

-- 4. Restore foreign key constraint and NOT NULL
ALTER TABLE evaluation_audit_logs
    MODIFY COLUMN reviewer_id VARCHAR(36) NOT NULL,
    ADD CONSTRAINT fk_audit_reviewer FOREIGN KEY (reviewer_id) REFERENCES users(id) ON DELETE CASCADE;
