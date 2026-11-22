-- ========================================================================
-- Migration: 018_harden_evaluation_audit_immutability.sql
-- Description: Hardens evaluation_audit_logs table with audit event identifiers,
--              resolution versioning, frozen reviewer identity snapshots,
--              score delta tracking, removal of CASCADE foreign key, and
--              database-level immutability triggers (append-only enforcement).
-- Phase 6.5.1: Immutable Audit Trail & Integrity Hardening
-- ========================================================================

-- 1. Drop CASCADE foreign key to prevent audit trail destruction on user deletion
ALTER TABLE evaluation_audit_logs DROP FOREIGN KEY fk_audit_reviewer;

-- 2. Make reviewer_id nullable to preserve historical audit logs if user is deleted
ALTER TABLE evaluation_audit_logs MODIFY COLUMN reviewer_id VARCHAR(36) NULL;

-- 3. Add audit event ID, resolution versioning, score deltas, and reviewer identity snapshots
ALTER TABLE evaluation_audit_logs
    ADD COLUMN audit_event_id VARCHAR(36) NOT NULL AFTER id,
    ADD COLUMN resolution_version INT NOT NULL DEFAULT 1 AFTER question_number,
    ADD COLUMN previous_score DECIMAL(3,1) NULL AFTER action,
    ADD COLUMN score_delta DECIMAL(3,1) NULL AFTER adjusted_score,
    ADD COLUMN reviewer_email VARCHAR(255) NOT NULL AFTER reviewer_id,
    ADD COLUMN reviewer_name VARCHAR(150) NULL AFTER reviewer_email,
    ADD COLUMN reviewer_role VARCHAR(50) NOT NULL DEFAULT 'ADMIN' AFTER reviewer_name,
    ADD COLUMN reviewer_ip VARCHAR(45) NULL AFTER reviewer_role,
    ADD UNIQUE INDEX uq_audit_event_id (audit_event_id),
    ADD INDEX idx_audit_interview_version (interview_id, resolution_version),
    ADD INDEX idx_audit_reviewer_email (reviewer_email);

-- 4. Backfill any existing historical rows with unique event IDs and reviewer emails
UPDATE evaluation_audit_logs
SET audit_event_id = UUID(),
    reviewer_email = COALESCE(
        (SELECT email FROM users WHERE users.id = evaluation_audit_logs.reviewer_id),
        'admin@mavi.internal'
    )
WHERE audit_event_id = '' OR audit_event_id IS NULL;

-- 5. Immutability Trigger: Strictly block UPDATE statements on evaluation_audit_logs
DROP TRIGGER IF EXISTS trg_eval_audit_prevent_update;
CREATE TRIGGER trg_eval_audit_prevent_update
BEFORE UPDATE ON evaluation_audit_logs
FOR EACH ROW
BEGIN
    SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'AUDIT_INTEGRITY_VIOLATION: evaluation_audit_logs is append-only and existing records cannot be modified.';
END;

-- 6. Immutability Trigger: Strictly block DELETE statements unless special session flag is set
DROP TRIGGER IF EXISTS trg_eval_audit_prevent_delete;
CREATE TRIGGER trg_eval_audit_prevent_delete
BEFORE DELETE ON evaluation_audit_logs
FOR EACH ROW
BEGIN
    IF @ALLOW_EVALUATION_AUDIT_DELETION IS NULL OR @ALLOW_EVALUATION_AUDIT_DELETION != 1 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'AUDIT_INTEGRITY_VIOLATION: evaluation_audit_logs is append-only and records cannot be deleted.';
    END IF;
END;
