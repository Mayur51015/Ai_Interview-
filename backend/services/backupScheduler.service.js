/**
 * MaVi AI Interview — Automated Backup Scheduler & Monitor
 * Workstream 3: Backup & Disaster Recovery Automation
 *
 * Capabilities:
 * - Recurring hourly automated backup triggers.
 * - Runtime health tracking (last success, last failure, consecutive failures).
 * - Multi-tier alerting for stalled backups or failure cascades.
 * - In-memory audit trail with last 20 execution histories.
 * - Seamless integration with admin monitoring dashboards.
 */

const logger = require('../utils/logger');
const { runBackup, getLatestBackupStatus } = require('../scripts/backup');

class BackupSchedulerService {
  constructor() {
    this.timer = null;
    this.isRunning = false;
    this.intervalMinutes = 60;
    this.lastAttempt = null;
    this.lastSuccess = null;
    this.lastFailure = null;
    this.lastError = null;
    this.consecutiveFailures = 0;
    this.history = [];
    this.options = {};
  }

  /**
   * Start recurring automated backup scheduler
   */
  start(options = {}) {
    if (this.isRunning) {
      logger.info('Backup scheduler is already running.');
      return this.getStatus();
    }

    this.options = {
      encrypt: options.encrypt !== false,
      encryptionKey: options.encryptionKey || process.env.BACKUP_ENCRYPTION_KEY,
      destination: options.destination || process.env.BACKUP_OFFSITE_PATH,
      intervalMinutes: options.intervalMinutes || 60,
      runImmediately: options.runImmediately === true
    };

    this.intervalMinutes = this.options.intervalMinutes;
    const intervalMs = this.intervalMinutes * 60 * 1000;

    this.isRunning = true;
    logger.info(`[BACKUP SCHEDULER] Started automated backup scheduler. Cadence: Every ${this.intervalMinutes} minutes.`);

    if (this.options.runImmediately) {
      this.executeScheduledBackup();
    }

    this.timer = setInterval(() => {
      this.executeScheduledBackup();
    }, intervalMs);

    return this.getStatus();
  }

  /**
   * Stop automated scheduler
   */
  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.isRunning = false;
    logger.info('[BACKUP SCHEDULER] Stopped automated backup scheduler.');
    return this.getStatus();
  }

  /**
   * Execute scheduled backup and update health telemetry
   */
  async executeScheduledBackup() {
    const attemptTime = new Date().toISOString();
    this.lastAttempt = attemptTime;
    logger.info(`[BACKUP SCHEDULER] Triggering scheduled backup execution at ${attemptTime}...`);

    try {
      const result = await runBackup({
        encrypt: this.options.encrypt,
        encryptionKey: this.options.encryptionKey,
        destination: this.options.destination,
        quiet: true
      });

      this.lastSuccess = new Date().toISOString();
      this.lastError = null;
      this.consecutiveFailures = 0;

      const record = {
        timestamp: this.lastSuccess,
        status: 'SUCCESS',
        backupId: result.manifest?.backupId,
        durationMs: result.durationMs,
        mysqlRows: result.manifest?.databases?.mysql?.totalRows,
        mongoDocs: result.manifest?.databases?.mongodb?.totalDocuments,
        encrypted: result.manifest?.encryption?.enabled
      };

      this.history.unshift(record);
      if (this.history.length > 20) this.history.pop();

      logger.info(`[BACKUP SCHEDULER] Scheduled backup completed successfully: ${record.backupId} in ${(result.durationMs / 1000).toFixed(2)}s.`);
      return record;
    } catch (err) {
      this.lastFailure = new Date().toISOString();
      this.lastError = err.message;
      this.consecutiveFailures++;

      const record = {
        timestamp: this.lastFailure,
        status: 'FAILED',
        error: err.message,
        consecutiveFailures: this.consecutiveFailures
      };

      this.history.unshift(record);
      if (this.history.length > 20) this.history.pop();

      // Trigger critical alert
      logger.error(`[BACKUP SCHEDULER ALERT] Scheduled backup FAILED (Consecutive failures: ${this.consecutiveFailures}): ${err.message}`);
      return record;
    }
  }

  /**
   * Get scheduler health status and staleness alerts
   */
  getStatus() {
    const diskStatus = getLatestBackupStatus();
    const now = Date.now();

    let stalenessAlert = null;
    let schedulerHealth = 'HEALTHY';

    if (this.lastSuccess) {
      const ageMinutes = Math.round((now - new Date(this.lastSuccess).getTime()) / 60000);
      if (ageMinutes > (this.intervalMinutes * 2)) {
        schedulerHealth = 'UNHEALTHY';
        stalenessAlert = `CRITICAL ALERT: Backup age (${ageMinutes}m) exceeds 2x cadence (${this.intervalMinutes * 2}m). RPO target violated.`;
      } else if (ageMinutes > this.intervalMinutes) {
        schedulerHealth = 'DEGRADED';
        stalenessAlert = `WARNING: Backup age (${ageMinutes}m) exceeds scheduled interval (${this.intervalMinutes}m). New backup is pending.`;
      }
    } else if (diskStatus.lastBackupTimestamp) {
      schedulerHealth = diskStatus.status;
      stalenessAlert = diskStatus.alert;
    }

    if (this.consecutiveFailures > 0) {
      schedulerHealth = 'UNHEALTHY';
    }

    return {
      isRunning: this.isRunning,
      intervalMinutes: this.intervalMinutes,
      schedulerHealth,
      stalenessAlert: stalenessAlert || diskStatus.alert,
      lastAttempt: this.lastAttempt,
      lastSuccess: this.lastSuccess || diskStatus.lastBackupTimestamp,
      lastFailure: this.lastFailure,
      lastError: this.lastError,
      consecutiveFailures: this.consecutiveFailures,
      diskBackupStatus: diskStatus,
      recentHistory: this.history.slice(0, 5)
    };
  }
}

// Singleton instance
module.exports = new BackupSchedulerService();

