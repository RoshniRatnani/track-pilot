/**
 * Idle Checker — runs every 15 seconds.
 *
 * A device is declared "idle" when:
 *   - engine is ON (acc_on = true)
 *   - currently flagged as "moving"
 *   - no GPS packet received in the last GPS_IDLE_MS milliseconds
 *     (default 60 s = 2 × 30 s cycles)
 */

const db = require('../database');
const logger = require('../config/logger');

const CHECK_INTERVAL_MS = 5 * 1000;           // check every 5s
const GPS_IDLE_MS = process.env.GPS_IDLE_THRESHOLD_MS
  ? parseInt(process.env.GPS_IDLE_THRESHOLD_MS, 10)
  : 12 * 1000; // 12s — industry standard, false idles on straight roads self-correct on next packet

let ioInstance = null;
let handle = null;

async function checkIdleDevices() {
  try {
    const result = await db.query(
      `UPDATE devices
         SET status     = 'idle',
             updated_at = NOW()
       WHERE acc_on      = true
         AND status      = 'moving'
         AND last_gps_at IS NOT NULL
         AND last_gps_at < NOW() - ($1 || ' milliseconds')::INTERVAL
       RETURNING imei, latitude, longitude, speed, acc_on`,
      [GPS_IDLE_MS]
    );

    for (const row of result.rows) {
      logger.info(
        `[IdleChecker] ${row.imei} → idle (no GPS for ${GPS_IDLE_MS / 1000}s)`
      );
      if (ioInstance) {
        ioInstance.emit('gps-update', {
          imei: row.imei,
          status: 'idle',
          latitude: row.latitude,
          longitude: row.longitude,
          speed: row.speed,
          accOn: row.acc_on,
          timestamp: new Date(),
        });
      }
    }
  } catch (err) {
    logger.error(`[IdleChecker] ${err.message}`);
  }
}

function startIdleChecker(io) {
  ioInstance = io;
  handle = setInterval(checkIdleDevices, CHECK_INTERVAL_MS);
  logger.info(
    `[IdleChecker] Started — check every ${CHECK_INTERVAL_MS / 1000}s, idle threshold ${GPS_IDLE_MS / 1000}s`
  );
}

function stopIdleChecker() {
  if (handle) {
    clearInterval(handle);
    handle = null;
  }
}

module.exports = { startIdleChecker, stopIdleChecker };
