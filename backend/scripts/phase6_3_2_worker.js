/**
 * phase6_3_2_worker.js
 *
 * Real OS child process worker for Phase 6.3.2 distributed concurrency testing.
 * Runs independently from parent process to verify atomic multi-instance behavior.
 */

const mysql = require('../services/mysql.service');
const liveSignal = require('../sockets/liveSignal');

async function main() {
  const args = process.argv.slice(2);
  const actionIndex = args.indexOf('--action');
  const action = actionIndex !== -1 ? args[actionIndex + 1] : null;

  try {
    if (action === 'cleanExpired') {
      const claimedCount = await liveSignal.cleanExpiredGracePeriods();
      console.log(JSON.stringify({ success: true, action: 'cleanExpired', claimedCount }));
      process.exit(0);
    }

    if (action === 'createDurableDisconnect') {
      const roomIndex = args.indexOf('--roomId');
      const roomId = roomIndex !== -1 ? args[roomIndex + 1] : null;
      const userIndex = args.indexOf('--userId');
      const userId = userIndex !== -1 ? args[userIndex + 1] : 'worker_user_1';

      if (!roomId) {
        console.error(JSON.stringify({ success: false, error: 'roomId required' }));
        process.exit(1);
      }

      const now = new Date();
      const graceExpires = new Date(Date.now() + 60000);
      await mysql.query(
        `INSERT INTO live_room_states
          (room_id, lifecycle_status, disconnected_user_id, disconnected_at, grace_expires_at)
         VALUES
          (?, 'TEMPORARILY_DISCONNECTED', ?, ?, ?)
         ON DUPLICATE KEY UPDATE
          lifecycle_status = 'TEMPORARILY_DISCONNECTED',
          disconnected_user_id = VALUES(disconnected_user_id),
          disconnected_at = VALUES(disconnected_at),
          grace_expires_at = VALUES(grace_expires_at)`,
        [roomId, userId, now, graceExpires]
      );

      console.log(JSON.stringify({ success: true, action: 'createDurableDisconnect', roomId, graceExpires }));
      // Keep process alive briefly then exit if requested
      process.exit(0);
    }

    console.error(JSON.stringify({ success: false, error: 'Unknown action: ' + action }));
    process.exit(1);
  } catch (err) {
    console.error(JSON.stringify({ success: false, error: err.message }));
    process.exit(1);
  }
}

main();
