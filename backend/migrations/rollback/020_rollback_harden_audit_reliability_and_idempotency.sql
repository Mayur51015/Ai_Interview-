-- ========================================================================
-- Rollback Migration: 020_rollback_harden_audit_reliability_and_idempotency.sql
-- Description: Reverts Migration 020 changes: drops idempotency unique constraint
--              and columns, drops audit_archival_credentials table, and restores
--              the migration 019 trigger.
-- ========================================================================

-- 1. Drop trigger
DROP TRIGGER IF EXISTS trg_eval_audit_prevent_delete;
DROP TRIGGER IF EXISTS trg_audit_credentials_prevent_update;
DROP TRIGGER IF EXISTS trg_audit_credentials_prevent_delete;

-- 2. Drop unique constraint and added columns
ALTER TABLE evaluation_audit_logs
    DROP INDEX uq_audit_idempotency_key,
    DROP COLUMN idempotency_key,
    DROP COLUMN effective_score;

-- 3. Drop audit_archival_credentials table
DROP TABLE IF EXISTS audit_archival_credentials;

-- 4. Restore Migration 019 delete trigger
CREATE TRIGGER trg_eval_audit_prevent_delete
BEFORE DELETE ON evaluation_audit_logs
FOR EACH ROW
BEGIN
    IF @ALLOW_EVALUATION_AUDIT_DELETION IS NULL 
       OR @ALLOW_EVALUATION_AUDIT_DELETION != 1 
       OR @EVALUATION_AUDIT_ARCHIVE_TOKEN IS NULL 
       OR @EVALUATION_AUDIT_ARCHIVE_TOKEN != 'MAVI_AUTHORIZED_ARCHIVAL_AND_TEST_TEARDOWN_TOKEN_2026' THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'AUDIT_INTEGRITY_VIOLATION: Direct deletion prohibited without authorized archival credentials.';
    END IF;
END;
