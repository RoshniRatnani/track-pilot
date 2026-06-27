/**
 * Teltonika Codec 8 / Codec 8 Extended (0x8E) parser.
 *
 * Connection lifecycle:
 *   1. Device connects over TCP.
 *   2. Device sends IMEI packet: [2-byte BE length = 0x000F][15 ASCII digits].
 *   3. Server responds 0x01 (accept) or 0x00 (reject).
 *   4. Device sends one or more AVL data packets.
 *   5. Server responds with 4-byte ACK: 0x000000NN (NN = records received).
 *
 * AVL Packet structure:
 *   Preamble      4 bytes  0x00000000
 *   DataLength    4 bytes  (Codec ID → NumData2, inclusive)
 *   Codec ID      1 byte   0x08 | 0x8E
 *   NumData1      1 byte
 *   [records…]
 *   NumData2      1 byte
 *   CRC-16/IBM    4 bytes  (first 2 always 0x0000; last 2 = CRC over DataLength span)
 *
 * GPS element (15 bytes):
 *   Longitude   4 bytes int32  (divide by 10,000,000 → decimal degrees)
 *   Latitude    4 bytes int32  (divide by 10,000,000 → decimal degrees)
 *   Altitude    2 bytes uint16 (meters)
 *   Angle       2 bytes uint16 (degrees 0–360)
 *   Satellites  1 byte
 *   Speed       2 bytes uint16 (km/h)
 *
 * Key AVL IDs used for state detection:
 *   239 – Ignition   0=OFF, 1=ON
 *   240 – Movement   0=stopped, 1=moving
 *   251 – Idling     0=moving, 1=idling
 */

const { crc16ibm } = require('./crc');

const PREAMBLE = Buffer.from([0x00, 0x00, 0x00, 0x00]);
const CODEC_8   = 0x08;
const CODEC_8E  = 0x8e;

// Minimum bytes needed to read preamble + dataLength + codecId + numData1
const MIN_AVL_HEADER = 4 + 4 + 1 + 1; // 10

/**
 * Try to extract a complete IMEI login packet from the buffer.
 * Returns { imei, consumed } on success, or null if not enough data.
 */
function extractIMEI(buffer) {
  if (buffer.length < 2) return null;
  const len = buffer.readUInt16BE(0);
  if (buffer.length < 2 + len) return null;

  const imeiBytes = buffer.slice(2, 2 + len);
  const imei = imeiBytes.toString('ascii');

  // Validate: all digits
  if (!/^\d+$/.test(imei)) return null;

  return { imei, consumed: 2 + len };
}

/**
 * Try to extract a complete AVL data packet from the buffer.
 * Returns { packet, consumed } on success, or null if incomplete.
 * Throws on protocol error (bad preamble, bad CRC, mismatched counts).
 */
function extractAVLPacket(buffer) {
  if (buffer.length < MIN_AVL_HEADER) return null;

  // Expect preamble
  if (!buffer.slice(0, 4).equals(PREAMBLE)) {
    throw new Error(`Bad preamble: ${buffer.slice(0, 4).toString('hex')}`);
  }

  const dataLength = buffer.readUInt32BE(4); // length of [codecId … numData2]
  const totalLength = 4 + 4 + dataLength + 4; // preamble + dataLenField + data + crc

  if (buffer.length < totalLength) return null; // wait for more data

  const frame = buffer.slice(0, totalLength);

  // CRC covers the data field: bytes [8 … 8+dataLength)
  const dataField = frame.slice(8, 8 + dataLength);
  const expectedCRC = crc16ibm(dataField);
  const receivedCRC = frame.readUInt16BE(totalLength - 2); // last 2 bytes of 4-byte CRC field

  if (expectedCRC !== receivedCRC) {
    throw new Error(
      `CRC mismatch: expected 0x${expectedCRC.toString(16)}, got 0x${receivedCRC.toString(16)}`
    );
  }

  const codecId   = dataField[0];
  const numData1  = dataField[1];
  const numData2  = dataField[dataField.length - 1];

  if (numData1 !== numData2) {
    throw new Error(`NumData mismatch: ${numData1} vs ${numData2}`);
  }

  let records;
  if (codecId === CODEC_8) {
    records = parseRecordsCodec8(dataField.slice(2, dataField.length - 1), numData1);
  } else if (codecId === CODEC_8E) {
    records = parseRecordsCodec8E(dataField.slice(2, dataField.length - 1), numData1);
  } else {
    throw new Error(`Unsupported codec: 0x${codecId.toString(16)}`);
  }

  return {
    packet: { codecId, numRecords: numData1, records, rawHex: frame.toString('hex') },
    consumed: totalLength,
  };
}

// ---------------------------------------------------------------------------
// Codec 8 record parser
// ---------------------------------------------------------------------------

function parseRecordsCodec8(buf, count) {
  const records = [];
  let offset = 0;

  for (let i = 0; i < count; i++) {
    if (buf.length - offset < 24) break; // minimum record size

    const timestampMs = readInt64BE(buf, offset);
    offset += 8;

    const priority = buf[offset++];

    // GPS element (15 bytes)
    const longitude  = buf.readInt32BE(offset)  / 10_000_000; offset += 4;
    const latitude   = buf.readInt32BE(offset)  / 10_000_000; offset += 4;
    const altitude   = buf.readUInt16BE(offset); offset += 2;
    const angle      = buf.readUInt16BE(offset); offset += 2;
    const satellites = buf[offset++];
    const speed      = buf.readUInt16BE(offset); offset += 2;

    // IO element
    const eventIOId = buf[offset++];
    const totalIO   = buf[offset++];

    const ios = {};

    for (const byteSize of [1, 2, 4, 8]) {
      const n = buf[offset++];
      for (let j = 0; j < n; j++) {
        const ioId = buf[offset++];
        ios[ioId] = readUIntBE(buf, offset, byteSize);
        offset += byteSize;
      }
    }

    records.push({
      timestampMs, priority,
      longitude, latitude, altitude, angle, satellites, speed,
      eventIOId, totalIO, ios,
    });
  }

  return records;
}

// ---------------------------------------------------------------------------
// Codec 8 Extended record parser
// ---------------------------------------------------------------------------

function parseRecordsCodec8E(buf, count) {
  const records = [];
  let offset = 0;

  for (let i = 0; i < count; i++) {
    if (buf.length - offset < 24) break;

    const timestampMs = readInt64BE(buf, offset);
    offset += 8;

    const priority = buf[offset++];

    const longitude  = buf.readInt32BE(offset)  / 10_000_000; offset += 4;
    const latitude   = buf.readInt32BE(offset)  / 10_000_000; offset += 4;
    const altitude   = buf.readUInt16BE(offset); offset += 2;
    const angle      = buf.readUInt16BE(offset); offset += 2;
    const satellites = buf[offset++];
    const speed      = buf.readUInt16BE(offset); offset += 2;

    // IO element (2-byte IDs and counts)
    const eventIOId = buf.readUInt16BE(offset); offset += 2;
    const totalIO   = buf.readUInt16BE(offset); offset += 2;

    const ios = {};

    for (const byteSize of [1, 2, 4, 8]) {
      const n = buf.readUInt16BE(offset); offset += 2;
      for (let j = 0; j < n; j++) {
        const ioId = buf.readUInt16BE(offset); offset += 2;
        ios[ioId] = readUIntBE(buf, offset, byteSize);
        offset += byteSize;
      }
    }

    // NX – variable-length elements
    const nx = buf.readUInt16BE(offset); offset += 2;
    for (let j = 0; j < nx; j++) {
      const ioId  = buf.readUInt16BE(offset); offset += 2;
      const vlen  = buf.readUInt16BE(offset); offset += 2;
      ios[ioId]   = buf.slice(offset, offset + vlen);
      offset += vlen;
    }

    records.push({
      timestampMs, priority,
      longitude, latitude, altitude, angle, satellites, speed,
      eventIOId, totalIO, ios,
    });
  }

  return records;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Read big-endian uint of 1, 2, 4, or 8 bytes. */
function readUIntBE(buf, offset, size) {
  switch (size) {
    case 1: return buf[offset];
    case 2: return buf.readUInt16BE(offset);
    case 4: return buf.readUInt32BE(offset);
    case 8: {
      const hi = buf.readUInt32BE(offset);
      const lo = buf.readUInt32BE(offset + 4);
      return hi * 0x1_0000_0000 + lo;
    }
    default: return 0;
  }
}

/** Read a 64-bit big-endian integer as a JS number (milliseconds timestamp). */
function readInt64BE(buf, offset) {
  const hi = buf.readUInt32BE(offset);
  const lo = buf.readUInt32BE(offset + 4);
  return hi * 0x1_0000_0000 + lo;
}

/**
 * Build the 4-byte ACK to send after a successful AVL packet.
 * Value = number of records received.
 */
function buildACK(numRecords) {
  const buf = Buffer.alloc(4);
  buf.writeUInt32BE(numRecords, 0);
  return buf;
}

module.exports = { extractIMEI, extractAVLPacket, buildACK };
