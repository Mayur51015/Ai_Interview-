const mysqlService = require('../services/mysql.service');
const logger = require('../utils/logger');

async function initSecurityTables() {
  try {
    await mysqlService.query(`
      CREATE TABLE IF NOT EXISTS security_audit_logs (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        admin_id VARCHAR(36) NOT NULL,
        admin_email VARCHAR(255) NOT NULL,
        operation_type VARCHAR(100) NOT NULL,
        target_user_id VARCHAR(36) NULL,
        target_user_email VARCHAR(255) NULL,
        backup_reference VARCHAR(100) NULL,
        affected_records JSON NULL,
        completed_stages JSON NULL,
        failed_stages JSON NULL,
        status VARCHAR(50) NOT NULL,
        ip_address VARCHAR(45) NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_security_audit_admin (admin_id),
        INDEX idx_security_audit_action (operation_type),
        INDEX idx_security_audit_created (created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await mysqlService.query(`
      CREATE TABLE IF NOT EXISTS system_locks (
        lock_key VARCHAR(50) PRIMARY KEY,
        is_locked TINYINT(1) DEFAULT 0,
        locked_by VARCHAR(36) NULL,
        locked_at DATETIME NULL,
        reason VARCHAR(255) NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    await mysqlService.query(`
      INSERT IGNORE INTO system_locks (lock_key, is_locked, reason)
      VALUES ('PLATFORM_RESET_LOCK', 0, 'Idle');
    `);

    console.log('✅ security_audit_logs and system_locks tables initialized successfully.');
    process.exit(0);
  } catch (error) {
    console.error('❌ Failed to initialize security tables:', error);
    process.exit(1);
  }
}

initSecurityTables();

