-- ========================================================================
-- Migration: 019_harden_audit_concurrency_and_privileges.sql
-- Description: Phase 6.5.2 - Hardens evaluation_audit_logs with:
--              1. Unique constraint on (interview_id, resolution_version) to
--                 prevent concurrent version allocation collisions.
--              2. Enhanced immutability DELETE trigger requiring authorized archival token.
--              3. Creates production-equivalent least-privilege user 'mavi_app'
--                 with zero DELETE privileges on evaluation_audit_logs.
-- ========================================================================

-- 1. Idempotently replace non-unique index with strict UNIQUE constraint on (interview_id, resolution_version)
SET @has_old_idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'evaluation_audit_logs' AND INDEX_NAME = 'idx_audit_interview_version');
SET @drop_old_sql = IF(@has_old_idx > 0, 'ALTER TABLE evaluation_audit_logs DROP INDEX idx_audit_interview_version', 'SELECT 1');
PREPARE stmt_drop FROM @drop_old_sql;
EXECUTE stmt_drop;
DEALLOCATE PREPARE stmt_drop;

SET @has_uq_idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'evaluation_audit_logs' AND INDEX_NAME = 'uq_audit_interview_version');
SET @add_uq_sql = IF(@has_uq_idx = 0, 'ALTER TABLE evaluation_audit_logs ADD CONSTRAINT uq_audit_interview_version UNIQUE (interview_id, resolution_version)', 'SELECT 1');
PREPARE stmt_add FROM @add_uq_sql;
EXECUTE stmt_add;
DEALLOCATE PREPARE stmt_add;

-- 2. Upgrade DELETE trigger to require both session bypass flag AND authorized archival token
DROP TRIGGER IF EXISTS trg_eval_audit_prevent_delete;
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

-- 3. Production Least-Privilege Application User Provisioning
CREATE USER IF NOT EXISTS 'mavi_app'@'localhost' IDENTIFIED BY 'MaviAppProdPassword2026!';
GRANT SELECT, INSERT, UPDATE ON mavi_interview_db.* TO 'mavi_app'@'localhost';
GRANT DELETE ON mavi_interview_db.users TO 'mavi_app'@'localhost';
GRANT DELETE ON mavi_interview_db.user_profiles TO 'mavi_app'@'localhost';
GRANT DELETE ON mavi_interview_db.interview_requests TO 'mavi_app'@'localhost';
GRANT DELETE ON mavi_interview_db.interviewer_bookings TO 'mavi_app'@'localhost';
GRANT DELETE ON mavi_interview_db.interviewer_availability TO 'mavi_app'@'localhost';
GRANT DELETE ON mavi_interview_db.live_room_states TO 'mavi_app'@'localhost';
GRANT DELETE ON mavi_interview_db.notifications TO 'mavi_app'@'localhost';
GRANT DELETE ON mavi_interview_db.system_locks TO 'mavi_app'@'localhost';
FLUSH PRIVILEGES;
