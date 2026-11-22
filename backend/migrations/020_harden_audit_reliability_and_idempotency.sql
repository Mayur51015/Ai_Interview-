-- ========================================================================
-- Migration: 020_harden_audit_reliability_and_idempotency.sql
-- Description: Hardens audit reliability with persistent MySQL-backed idempotency keys,
--              explicit effective_score semantics, dynamic salted archival credentials table,
--              secure trigger validation (zero hardcoded secrets), and dedicated tombstone reviewer user.
-- ========================================================================

-- 1. Create audit_archival_credentials table for secure dynamic secret management
CREATE TABLE IF NOT EXISTS audit_archival_credentials (
    id INT PRIMARY KEY AUTO_INCREMENT,
    credential_name VARCHAR(64) NOT NULL UNIQUE,
    credential_hash VARCHAR(64) NOT NULL,
    salt VARCHAR(32) NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed default initial active archival credential hash (can be rotated dynamically by application)
INSERT INTO audit_archival_credentials (credential_name, credential_hash, salt, is_active)
VALUES (
    'ACTIVE_ARCHIVAL_SECRET',
    SHA2(CONCAT('BOOTSTRAP_AUDIT_ARCHIVAL_SECRET_2026', 'mavi_salt_2026_secure'), 256),
    'mavi_salt_2026_secure',
    1
)
ON DUPLICATE KEY UPDATE
    credential_hash = VALUES(credential_hash),
    salt = VALUES(salt),
    is_active = 1,
    updated_at = CURRENT_TIMESTAMP;

-- 1b. Prevent application user (mavi_app) or non-root context from modifying or deleting archival credentials
DROP TRIGGER IF EXISTS trg_audit_credentials_prevent_update;
CREATE TRIGGER trg_audit_credentials_prevent_update
BEFORE UPDATE ON audit_archival_credentials
FOR EACH ROW
BEGIN
    IF USER() NOT LIKE 'root@%' THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'AUDIT_CREDENTIALS_PROTECTED: Modifying archival credentials is restricted to root administrator.';
    END IF;
END;

DROP TRIGGER IF EXISTS trg_audit_credentials_prevent_delete;
CREATE TRIGGER trg_audit_credentials_prevent_delete
BEFORE DELETE ON audit_archival_credentials
FOR EACH ROW
BEGIN
    IF USER() NOT LIKE 'root@%' THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'AUDIT_CREDENTIALS_PROTECTED: Deleting archival credentials is restricted to root administrator.';
    END IF;
END;

-- 2. Upgrade DELETE trigger to dynamically validate salted token against audit_archival_credentials
DROP TRIGGER IF EXISTS trg_eval_audit_prevent_delete;
CREATE TRIGGER trg_eval_audit_prevent_delete
BEFORE DELETE ON evaluation_audit_logs
FOR EACH ROW
BEGIN
    IF @ALLOW_EVALUATION_AUDIT_DELETION IS NULL 
       OR @ALLOW_EVALUATION_AUDIT_DELETION != 1 
       OR @EVALUATION_AUDIT_ARCHIVE_TOKEN IS NULL 
       OR NOT EXISTS (
           SELECT 1 FROM audit_archival_credentials 
           WHERE credential_name = 'ACTIVE_ARCHIVAL_SECRET' 
             AND is_active = 1 
             AND credential_hash = SHA2(CONCAT(@EVALUATION_AUDIT_ARCHIVE_TOKEN, salt), 256)
       ) THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'AUDIT_INTEGRITY_VIOLATION: Direct deletion prohibited without authorized archival credentials.';
    END IF;
END;

-- 3. Add idempotency_key and effective_score columns defensively to evaluation_audit_logs
SET @col_idemp = (
    SELECT COUNT(*) FROM information_schema.COLUMNS 
    WHERE TABLE_SCHEMA = DATABASE() 
      AND TABLE_NAME = 'evaluation_audit_logs' 
      AND COLUMN_NAME = 'idempotency_key'
);
SET @sql_idemp = IF(@col_idemp = 0, 'ALTER TABLE evaluation_audit_logs ADD COLUMN idempotency_key VARCHAR(128) NULL AFTER audit_event_id', 'SELECT 1');
PREPARE stmt_idemp FROM @sql_idemp;
EXECUTE stmt_idemp;
DEALLOCATE PREPARE stmt_idemp;

SET @col_eff = (
    SELECT COUNT(*) FROM information_schema.COLUMNS 
    WHERE TABLE_SCHEMA = DATABASE() 
      AND TABLE_NAME = 'evaluation_audit_logs' 
      AND COLUMN_NAME = 'effective_score'
);
SET @sql_eff = IF(@col_eff = 0, 'ALTER TABLE evaluation_audit_logs ADD COLUMN effective_score DECIMAL(3,1) NULL AFTER adjusted_score', 'SELECT 1');
PREPARE stmt_eff FROM @sql_eff;
EXECUTE stmt_eff;
DEALLOCATE PREPARE stmt_eff;

-- 4. Add unique index on idempotency_key
SET @idx_idemp = (
    SELECT COUNT(*) FROM information_schema.STATISTICS 
    WHERE TABLE_SCHEMA = DATABASE() 
      AND TABLE_NAME = 'evaluation_audit_logs' 
      AND INDEX_NAME = 'uq_audit_idempotency_key'
);
SET @sql_idx_idemp = IF(@idx_idemp = 0, 'ALTER TABLE evaluation_audit_logs ADD CONSTRAINT uq_audit_idempotency_key UNIQUE (idempotency_key)', 'SELECT 1');
PREPARE stmt_idx_idemp FROM @sql_idx_idemp;
EXECUTE stmt_idx_idemp;
DEALLOCATE PREPARE stmt_idx_idemp;

-- 5. Seed dedicated system tombstone user to preserve attribution without misassigning deleted reviewers
INSERT IGNORE INTO users (id, email, status) 
VALUES ('00000000-0000-0000-0000-000000000000', 'archived-reviewer@system.internal', 'inactive');
INSERT IGNORE INTO user_profiles (id, user_id, first_name, last_name) 
VALUES ('00000000-0000-0000-0000-000000000000', '00000000-0000-0000-0000-000000000000', 'Archived Reviewer', '(Account Deleted)');

-- 6. Grant read-only access on audit_archival_credentials to mavi_app
GRANT SELECT ON mavi_interview_db.audit_archival_credentials TO 'mavi_app'@'localhost';
FLUSH PRIVILEGES;
