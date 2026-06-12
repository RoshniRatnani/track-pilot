/**
 * Login Packet - Protocol Number 0x01
 *
 * Device → Server on GPRS connect.
 * Contains IMEI (8 bytes BCD), model code (2 bytes), timezone/language (2 bytes).
 *
 * Frame (1-byte length variant, 0x7878):
 *   [78 78] [LEN:1] [0x01] [IMEI:8] [MODEL:2] [TZ_LANG:2] [SERIAL:2] [CRC:2] [0D 0A]
 */

/**
 * Parse IMEI from 8-byte BCD buffer.
 * Example: 0x01 0x23 0x45 0x67 0x89 0x12 0x34 0x56 → "123456789123456" (15 digits, leading nibble dropped if 0)
 */
function parseIMEI(buf) {
  let hex = buf.toString('hex'); // 16 hex chars from 8 bytes
  // IMEI is 15 digits; first nibble of first byte is padding
  return hex.replace(/^0/, '');
}

/**
 * Parse timezone/language 2-byte field.
 * Bits 15-4: timezone value * 100
 * Bit 3: 0 = East, 1 = West
 * Bit 1: language (1 = Chinese)
 * Bit 0: language (1 = English)
 */
function parseTimezoneLanguage(high, low) {
  const value = (high << 8) | low;
  const tzRaw = (value >> 4) & 0x0fff;
  const isWest = (value >> 3) & 0x01;
  const tzHours = tzRaw / 100;
  const offsetHours = isWest ? -tzHours : tzHours;
  const language = (value & 0x01) ? 'English' : 'Chinese';
  return { offsetHours, language };
}

function parse(payload) {
  // payload = bytes after protocol number, before serial+crc+stop
  // [IMEI:8][MODEL:2][TZ_LANG:2]
  if (payload.length < 12) {
    throw new Error(`Login payload too short: ${payload.length} bytes`);
  }
  const imei = parseIMEI(payload.slice(0, 8));
  const modelCode = payload.readUInt16BE(8);
  const { offsetHours, language } = parseTimezoneLanguage(payload[10], payload[11]);

  return {
    type: 'login',
    protocolNumber: 0x01,
    imei,
    modelCode,
    timezoneOffsetHours: offsetHours,
    language,
  };
}

/**
 * Build login ACK response.
 * Server response: [78 78] [05] [01] [SERIAL:2] [CRC:2] [0D 0A]
 */
function buildAck(serialNumber) {
  const { buildCRC } = require('../crc');
  const body = Buffer.alloc(4);
  body[0] = 0x05; // packet length = proto(1) + serial(2) + crc(2) = 5
  body[1] = 0x01; // protocol number
  body.writeUInt16BE(serialNumber, 2);
  const crc = buildCRC(body);
  return Buffer.concat([
    Buffer.from([0x78, 0x78]),
    body,
    crc,
    Buffer.from([0x0d, 0x0a]),
  ]);
}

module.exports = { parse, buildAck, parseIMEI };
