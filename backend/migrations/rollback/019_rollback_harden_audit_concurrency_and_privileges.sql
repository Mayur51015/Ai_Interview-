-- ========================================================================
-- Rollback Migration: 019_rollback_harden_audit_concurrency_and_privileges.sql
-- Description: Reverts Migration 019 changes from evaluation_audit_logs table.
-- ========================================================================

-- 1. Idempotently restore non-unique index on (interview_id, resolution_version)
SET @has_uq_idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'evaluation_audit_logs' AND INDEX_NAME = 'uq_audit_interview_version');
SET @drop_uq_sql = IF(@has_uq_idx > 0, 'ALTER TABLE evaluation_audit_logs DROP INDEX uq_audit_interview_version', 'SELECT 1');
PREPARE stmt_drop FROM @drop_uq_sql;
EXECUTE stmt_drop;
DEALLOCATE PREPARE stmt_drop;

SET @has_old_idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'evaluation_audit_logs' AND INDEX_NAME = 'idx_audit_interview_version');
SET @add_old_sql = IF(@has_old_idx = 0, 'ALTER TABLE evaluation_audit_logs ADD INDEX idx_audit_interview_version (interview_id, resolution_version)', 'SELECT 1');
PREPARE stmt_add FROM @add_old_sql;
EXECUTE stmt_add;
DEALLOCATE PREPARE stmt_add;

-- 2. Restore Migration 018 trigger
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

-- 3. Clean up production application user
REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'mavi_app'@'localhost';
DROP USER IF EXISTS 'mavi_app'@'localhost';
FLUSH PRIVILEGES;
