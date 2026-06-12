/**
 * Concox V5 Protocol Frame Parser
 *
 * Handles streaming TCP data, reassembles frames, validates CRC,
 * and dispatches to packet-specific parsers.
 *
 * Frame variants:
 *   0x7878 + 1-byte length
 *   0x7979 + 2-byte length
 *
 * Frame structure:
 *   [START:2] [LEN:1or2] [PROTO:1] [PAYLOAD:n] [SERIAL:2] [CRC:2] [STOP:2]
 */

const { verifyCRC } = require('./crc');
const loginPacket = require('./packets/login');
const heartbeatPacket = require('./packets/heartbeat');
const gpsLocationPacket = require('./packets/gps-location');
const logger = require('../config/logger');

const START_7878 = Buffer.from([0x78, 0x78]);
const START_7979 = Buffer.from([0x79, 0x79]);
const STOP = Buffer.from([0x0d, 0x0a]);

const PROTOCOL_HANDLERS = {
  0x01: loginPacket.parse,
  0x13: heartbeatPacket.parse,
  0x22: gpsLocationPacket.parse,
};

/**
 * Extract complete frames from a raw TCP data buffer.
 * Returns array of frame objects and any leftover bytes.
 */
function extractFrames(buffer) {
  const frames = [];
  let remaining = buffer;

  while (remaining.length >= 5) {
    let startOffset = -1;
    let twoByteLength = false;

    // Find next start sequence
    for (let i = 0; i <= remaining.length - 2; i++) {
      if (remaining[i] === 0x78 && remaining[i + 1] === 0x78) {
        startOffset = i;
        twoByteLength = false;
        break;
      }
      if (remaining[i] === 0x79 && remaining[i + 1] === 0x79) {
        startOffset = i;
        twoByteLength = true;
        break;
      }
    }

    if (startOffset === -1) {
      // No start found; discard all but last byte (could be start of next frame)
      remaining = remaining.slice(-1);
      break;
    }

    if (startOffset > 0) {
      logger.debug(`Discarding ${startOffset} bytes before frame start`);
      remaining = remaining.slice(startOffset);
    }

    const lengthFieldSize = twoByteLength ? 2 : 1;
    const minHeaderSize = 2 + lengthFieldSize;

    if (remaining.length < minHeaderSize + 1) break; // need at least length field

    let packetLength;
    if (twoByteLength) {
      packetLength = remaining.readUInt16BE(2);
    } else {
      packetLength = remaining[2];
    }

    // Total frame = START(2) + LEN(1or2) + body(packetLength) + STOP(2)
    // body = PROTO(1) + PAYLOAD + SERIAL(2) + CRC(2)
    const totalLength = 2 + lengthFieldSize + packetLength + 2;

    if (remaining.length < totalLength) break; // wait for more data

    const frame = remaining.slice(0, totalLength);
    remaining = remaining.slice(totalLength);

    // Validate stop bytes
    if (frame[frame.length - 2] !== 0x0d || frame[frame.length - 1] !== 0x0a) {
      logger.warn(`Invalid stop bytes in frame: ${frame.slice(-2).toString('hex')}`);
      continue;
    }

    // Validate CRC
    if (!verifyCRC(frame, twoByteLength)) {
      logger.warn(`CRC mismatch for frame: ${frame.toString('hex')}`);
      continue;
    }

    // Extract fields
    const protocolNumber = frame[2 + lengthFieldSize];
    // Payload = everything between protocol number and serial number
    // Serial is 2 bytes before CRC which is 2 bytes before STOP
    const payloadStart = 2 + lengthFieldSize + 1; // after START + LEN + PROTO
    const payloadEnd = frame.length - 6; // before SERIAL(2) + CRC(2) + STOP(2)
    const payload = frame.slice(payloadStart, payloadEnd);
    const serialNumber = frame.readUInt16BE(frame.length - 6);

    frames.push({
      raw: frame,
      rawHex: frame.toString('hex'),
      twoByteLength,
      protocolNumber,
      payload,
      serialNumber,
    });
  }

  return { frames, remaining };
}

/**
 * Parse a frame object into a structured packet.
 */
function parseFrame(frame) {
  const handler = PROTOCOL_HANDLERS[frame.protocolNumber];
  if (!handler) {
    logger.debug(`No handler for protocol 0x${frame.protocolNumber.toString(16).padStart(2, '0')}`);
    return {
      type: 'unknown',
      protocolNumber: frame.protocolNumber,
      rawHex: frame.rawHex,
      serialNumber: frame.serialNumber,
    };
  }

  try {
    const parsed = handler(frame.payload);
    return {
      ...parsed,
      serialNumber: frame.serialNumber,
      rawHex: frame.rawHex,
    };
  } catch (err) {
    logger.error(`Failed to parse protocol 0x${frame.protocolNumber.toString(16)}: ${err.message}`);
    return {
      type: 'parse_error',
      protocolNumber: frame.protocolNumber,
      error: err.message,
      rawHex: frame.rawHex,
      serialNumber: frame.serialNumber,
    };
  }
}

module.exports = { extractFrames, parseFrame, PROTOCOL_HANDLERS };
