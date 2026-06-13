/**
 * Vehicle State Detection — protocol-native uploadMode method.
 *
 * The Concox V5 GPS packet (0x22) includes a Data Upload Mode byte that
 * tells us exactly WHY the packet was sent. We use this as primary signal.
 *
 * Upload modes that mean STATIC (idle/parked):
 *   0x04  Re-upload last GPS point when back to static
 *   0x0A  Upload last lat/lon when device is static (time updated)
 *   0x0D  Upload last lat/lon when device is static
 *   0x0E  Gpsdup — upload regularly in static state
 *
 * Upload modes that mean MOVING:
 *   0x00  Time interval upload
 *   0x01  Distance interval upload
 *   0x02  Inflection point (direction change)
 *
 * ACC byte confirms engine state:
 *   1 = engine ON  → static = IDLE
 *   0 = engine OFF → static = PARKED
 *
 * Fallback for unknown upload modes: use speed >= MIN_SPEED.
 */

const STATIC_MODES = new Set([0x04, 0x0A, 0x0D, 0x0E]);
const MOVING_MODES = new Set([0x00, 0x01, 0x02]);
const MIN_SPEED    = 5;   // km/h — fallback when uploadMode is not recognised

/**
 * @param {object} device  { status }
 * @param {object} packet  { lat, lng, acc, speed, uploadMode, reupload }
 * @returns {{ status }}
 */
function updateStatus(device, packet) {
  // Skip buffered/re-uploaded old data — don't let stale packets change state
  if (packet.reupload === true) {
    return { status: device.status || 'unknown' };
  }

  const accOn = packet.acc === 1;
  const mode  = packet.uploadMode;

  // ACC=OFF is the highest-priority signal — always PARKED regardless of uploadMode.
  // Some devices keep sending time-interval packets (0x00) even when engine is off.
  if (!accOn) {
    return { status: 'parked' };
  }

  // Engine is ON from here down.

  // Protocol tells us directly: device is static → IDLE (engine on + stopped)
  if (STATIC_MODES.has(mode)) {
    return { status: 'idle' };
  }

  // Protocol tells us directly: device is moving.
  // Exception: time-interval (0x00) with speed=0 means the device just stopped
  // but hasn't switched to static uploadMode yet — use speed to catch it early.
  if (MOVING_MODES.has(mode)) {
    if (mode === 0x00 && packet.speed != null && packet.speed < MIN_SPEED) {
      return { status: 'idle' };
    }
    return { status: 'moving' };
  }

  // ACC status change packet (0x03) or unknown mode — fall back to speed
  if (packet.speed != null && packet.speed >= MIN_SPEED) {
    return { status: 'moving' };
  }

  return { status: 'idle' };
}

module.exports = { updateStatus, STATIC_MODES, MOVING_MODES, MIN_SPEED };
