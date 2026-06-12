/**
 * Heartbeat Packet - Protocol Number 0x13
 *
 * Device → Server periodically to maintain connection.
 *
 * Frame (0x7878):
 *   [78 78] [LEN:1] [0x13] [TERM_INFO:1] [BATTERY:1] [GSM:1] [LANG_PORT:2] [SERIAL:2] [CRC:2] [0D 0A]
 */

/**
 * Terminal information byte bit fields:
 * Bit7: Oil/electricity disconnected
 * Bit6: GPS tracking on
 * Bit5-3: Extended
 * Bit2: Charging
 * Bit1: ACC high
 * Bit0: Defense activated
 */
function parseTerminalInfo(byte) {
  return {
    oilDisconnected: !!(byte & 0x80),
    gpsTrackingOn: !!(byte & 0x40),
    charging: !!(byte & 0x04),
    accHigh: !!(byte & 0x02),
    defenseActivated: !!(byte & 0x01),
  };
}

const BATTERY_LEVELS = {
  0x00: 'no_power',
  0x01: 'extremely_low',
  0x02: 'very_low',
  0x03: 'low',
  0x04: 'medium',
  0x05: 'high',
  0x06: 'full',
};

const GSM_LEVELS = {
  0x00: 'no_signal',
  0x01: 'extremely_weak',
  0x02: 'weak',
  0x03: 'good',
  0x04: 'strong',
};

function parse(payload) {
  // payload after protocol number: [TERM_INFO:1][BATTERY:1][GSM:1][LANG_PORT:2]
  if (payload.length < 5) {
    throw new Error(`Heartbeat payload too short: ${payload.length} bytes`);
  }
  return {
    type: 'heartbeat',
    protocolNumber: 0x13,
    terminalInfo: parseTerminalInfo(payload[0]),
    batteryLevel: BATTERY_LEVELS[payload[1]] || `unknown_0x${payload[1].toString(16)}`,
    batteryRaw: payload[1],
    gsmSignal: GSM_LEVELS[payload[2]] || `unknown_0x${payload[2].toString(16)}`,
    gsmRaw: payload[2],
  };
}

/**
 * Build heartbeat ACK.
 * [78 78] [05] [13] [SERIAL:2] [CRC:2] [0D 0A]
 */
function buildAck(serialNumber) {
  const { buildCRC } = require('../crc');
  const body = Buffer.alloc(4);
  body[0] = 0x05;
  body[1] = 0x13;
  body.writeUInt16BE(serialNumber, 2);
  const crc = buildCRC(body);
  return Buffer.concat([
    Buffer.from([0x78, 0x78]),
    body,
    crc,
    Buffer.from([0x0d, 0x0a]),
  ]);
}

module.exports = { parse, buildAck, parseTerminalInfo };
