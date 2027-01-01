const crypto = require('crypto');
const logger = require('../utils/logger');
const opportunitySyncService = require('./opportunitySync.service');
const opportunityAlertService = require('./opportunityAlert.service');

const LEADER_LOCK_KEY = 'opportunity_scheduler_leader';

class OpportunitySchedulerService {
  constructor() {
    this.timer = null;
    this.isRunning = false;
    this.instanceId = `sched_${process.pid}_${crypto.randomUUID().slice(0, 8)}`;
  }

  async runBackgroundCycle({ transportMap = null, allowLoopbackForTest = false } = {}) {
    if (this.isRunning) {
      return { skipped: true, reason: 'local_cycle_in_progress' };
    }

    const acquired = await opportunitySyncService
      .acquireDistributedLock(LEADER_LOCK_KEY, this.instanceId, 90000)
      .catch(() => false);

    if (!acquired) {
      return { skipped: true, reason: 'leader_lock_held_by_another_instance' };
    }

    this.isRunning = true;
    try {
      await opportunitySyncService.ensureOpportunityIndexes();
      await opportunitySyncService.seedDefaultProviderRegistry().catch(() => {});

      const syncLogs = await opportunitySyncService.runDueScheduledSyncs({
        transportMap,
        allowLoopbackForTest,
      });
      const alertRes = await opportunityAlertService.processAlerts(null).catch(() => ({ sentCount: 0 }));

      return {
        skipped: false,
        instanceId: this.instanceId,
        sourcesSynced: syncLogs.length,
        notificationsSent: alertRes.sentCount || 0,
      };
    } catch (err) {
      logger.warn(`[OpportunityScheduler] Cycle warning: ${err.message}`);
      return { skipped: false, error: err.message };
    } finally {
      this.isRunning = false;
      await opportunitySyncService.releaseDistributedLock(LEADER_LOCK_KEY, this.instanceId);
    }
  }

  start(intervalMs = 60000) {
    if (this.timer) return;
    // Defer initial seed + sweep slightly past server startup
    setTimeout(() => {
      this.runBackgroundCycle().catch(() => {});
    }, 5000);
    this.timer = setInterval(() => {
      this.runBackgroundCycle().catch(() => {});
    }, intervalMs);
    if (this.timer.unref) this.timer.unref();
    logger.info(`[OpportunityScheduler] Active (interval: ${Math.round(intervalMs / 1000)}s, instance: ${this.instanceId})`);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

module.exports = new OpportunitySchedulerService();
module.exports.OpportunitySchedulerService = OpportunitySchedulerService;
