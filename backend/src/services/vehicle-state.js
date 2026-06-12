/**
 * Vehicle State Detection Service
 *
 * States:
 *   moving  - speed > MOVING_SPEED_THRESHOLD km/h
 *   idle    - speed <= threshold AND heartbeat active (device online)
 *   parked  - no movement for PARKED_TIMEOUT_MINUTES
 *   unknown - no data yet
 */

const config = require('../config');

const { movingSpeedThreshold, parkedTimeoutMinutes } = config.vehicleState;

/**
 * Determine vehicle state from latest GPS data.
 * @param {number} speed - current speed in km/h
 * @param {Date|null} lastMovingAt - when device last had speed > threshold
 * @param {boolean} isOnline - whether device heartbeat is active
 * @returns {'moving'|'idle'|'parked'|'unknown'}
 */
function detectState(speed, lastMovingAt, isOnline) {
  if (speed === null || speed === undefined) return 'unknown';

  if (speed > movingSpeedThreshold) return 'moving';

  if (!isOnline) return 'parked';

  if (!lastMovingAt) return 'idle';

  const minutesSinceMoving = (Date.now() - new Date(lastMovingAt).getTime()) / 60000;
  if (minutesSinceMoving >= parkedTimeoutMinutes) return 'parked';

  return 'idle';
}

/**
 * Evaluate and update device state record in-place.
 * Returns updated state string.
 */
function evaluateDeviceState(deviceRecord, newSpeed) {
  const state = detectState(
    newSpeed,
    deviceRecord.lastMovingAt,
    deviceRecord.online
  );

  if (newSpeed > movingSpeedThreshold) {
    deviceRecord.lastMovingAt = new Date();
  }

  deviceRecord.status = state;
  return state;
}

module.exports = { detectState, evaluateDeviceState, movingSpeedThreshold, parkedTimeoutMinutes };
