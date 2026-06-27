/**
 * JT/T 808-2013 Protocol Parser
 *
 * Used by JimiIoT JC371, JC181, JC182, JC450, JC451 and similar devices.
 *
 * Frame structure (after unescape):
 *   0x7E | MsgID(2) | MsgAttr(2) | Phone(6 BCD) | SerialNo(2) | [SubPkg(4)] | Body | XOR(1) | 0x7E
 *
 * Escape encoding:
 *   0x7E in payload → 0x7D 0x02
 *   0x7D in payload → 0x7D 0x01
 *
 * Key message IDs handled:
 *   0x0001 Terminal general response
 *   0x0002 Heartbeat
 *   0x0100 Registration
 *   0x0102 Authentication
 *   0x0200 Location report
 *   0x0704 Bulk location report
 *
 * Server-side message IDs sent:
 *   0x8001 Platform general response
 *   0x8100 Registration response
 */

const FLAG = 0x7e;

// ---------------------------------------------------------------------------
// Escape / Unescape
// ---------------------------------------------------------------------------

function unescape(buf) {
  const out = [];
  for (let i = 0; i < buf.length; i++) {
    if (buf[i] === 0x7d) {
      i++;
      if (buf[i] === 0x01) out.push(0x7d);
      else if (buf[i] === 0x02) out.push(0x7e);
      else { out.push(0x7d); out.push(buf[i]); }
    } else {
      out.push(buf[i]);
    }
  }
  return Buffer.from(out);
}

function escape(buf) {
  const out = [];
  for (let i = 0; i < buf.length; i++) {
    if (buf[i] === 0x7d) { out.push(0x7d, 0x01); }
    else if (buf[i] === 0x7e) { out.push(0x7d, 0x02); }
    else { out.push(buf[i]); }
  }
  return Buffer.from(out);
}

// ---------------------------------------------------------------------------
// XOR checksum (covers MsgID through Body, before escape)
// ---------------------------------------------------------------------------

function xorChecksum(buf) {
  let cs = 0;
  for (let i = 0; i < buf.length; i++) cs ^= buf[i];
  return cs & 0xff;
}

// ---------------------------------------------------------------------------
// Frame extraction from a streaming TCP buffer
// ---------------------------------------------------------------------------

/**
 * Extract complete JT/T 808 frames from raw buffer.
 * Returns { frames: [...], remaining: Buffer }
 * Each frame is the raw inner bytes (unescaped, between the two 0x7E flags).
 */
function extractFrames(buffer) {
  const frames = [];
  let remaining = buffer;

  while (true) {
    // Find opening flag
    let start = -1;
    for (let i = 0; i < remaining.length; i++) {
      if (remaining[i] === FLAG) { start = i; break; }
    }
    if (start === -1) {
      remaining = Buffer.alloc(0);
      break;
    }

    // Find closing flag (next 0x7E after start)
    let end = -1;
    for (let i = start + 1; i < remaining.length; i++) {
      if (remaining[i] === FLAG) { end = i; break; }
    }
    if (end === -1) {
      remaining = remaining.slice(start); // keep from start, wait for more data
      break;
    }

    const rawInner = remaining.slice(start + 1, end); // bytes between flags
    remaining = remaining.slice(end + 1);

    if (rawInner.length < 12) continue; // too short, skip

    const inner = unescape(rawInner);

    // Validate checksum: XOR of [0 … inner.length-2), compare to last byte
    const payloadForCS = inner.slice(0, inner.length - 1);
    const receivedCS   = inner[inner.length - 1];
    const expectedCS   = xorChecksum(payloadForCS);

    if (receivedCS !== expectedCS) continue; // bad checksum, discard

    frames.push({
      raw:    inner,
      rawHex: rawInner.toString('hex'),
    });
  }

  return { frames, remaining };
}

// ---------------------------------------------------------------------------
// Parse a validated frame into a structured packet
// ---------------------------------------------------------------------------

function parseFrame(frame) {
  const buf = frame.raw;
  if (buf.length < 13) return { type: 'unknown' };

  const msgId    = buf.readUInt16BE(0);
  const msgAttr  = buf.readUInt16BE(2);
  const bodyLen  = msgAttr & 0x03ff;           // bits 0-9
  const hasSubPkg = (msgAttr >> 13) & 1;

  // Phone number: 6 bytes — standard BCD or Jimi IoT big-endian integer
  const phoneBytes = buf.slice(4, 10);
  const phone = bcdToString(phoneBytes);

  const snOffset = 10;

  const serialNo = buf.readUInt16BE(snOffset);

  let bodyStart = snOffset + 2;
  if (hasSubPkg) {
    bodyStart += 4;
  }

  const body = buf.slice(bodyStart, bodyStart + bodyLen);

  const base = { msgId, phone, serialNo, bodyLen, rawHex: frame.rawHex };

  switch (msgId) {
    case 0x0001: return { ...base, type: 'terminal_response', ...parseTerminalResponse(body) };
    case 0x0002: return { ...base, type: 'heartbeat' };
    case 0x0100: return { ...base, type: 'registration', ...parseRegistration(body) };
    case 0x0102: return { ...base, type: 'authentication', authCode: body.toString('ascii').trim() };
    case 0x0200: return { ...base, type: 'location', ...parseLocation(body) };
    case 0x0704: return { ...base, type: 'bulk_location', records: parseBulkLocation(body) };
    default:
      return { ...base, type: 'unknown', msgIdHex: `0x${msgId.toString(16).padStart(4, '0')}` };
  }
}

// ---------------------------------------------------------------------------
// Packet-specific parsers
// ---------------------------------------------------------------------------

function parseTerminalResponse(body) {
  if (body.length < 5) return {};
  return {
    responseSN: body.readUInt16BE(0),
    responseId: body.readUInt16BE(2),
    result:     body[4],
  };
}

function parseRegistration(body) {
  if (body.length < 37) return {};
  return {
    provinceId:   body.readUInt16BE(0),
    cityId:       body.readUInt16BE(2),
    manufacturer: body.slice(4, 9).toString('ascii').trim(),
    terminalModel: body.slice(9, 29).toString('ascii').trim().replace(/\0/g, ''),
    terminalId:   body.slice(29, 36).toString('ascii').trim().replace(/\0/g, ''),
    licensePlateColor: body[36],
    licensePlate: body.length > 37 ? body.slice(37).toString('utf8').trim() : '',
  };
}

/**
 * Parse 0x0200 Location Information Report.
 * Status word bit meanings:
 *   Bit 0: ACC (0=OFF, 1=ON)
 *   Bit 1: Positioning (0=no fix, 1=fix)
 *   Bit 2: Latitude direction (0=North, 1=South)
 *   Bit 3: Longitude direction (0=East, 1=West)
 *   Bit 4: Operational status (0=operating, 1=stopped)
 */
function parseLocation(body) {
  if (body.length < 28) return {};

  const alarmFlag  = body.readUInt32BE(0);
  const statusWord = body.readUInt32BE(4);

  const accOn      = (statusWord & 0x01) === 1;
  const positioned = (statusWord & 0x02) === 2;
  const southLat   = (statusWord & 0x04) === 4;
  const westLng    = (statusWord & 0x08) === 8;

  let latitude  = body.readUInt32BE(8)  / 1_000_000;
  let longitude = body.readUInt32BE(12) / 1_000_000;
  if (southLat) latitude  = -latitude;
  if (westLng)  longitude = -longitude;

  const altitude  = body.readUInt16BE(16);
  const speed     = body.readUInt16BE(18) / 10;  // 0.1 km/h units
  const direction = body.readUInt16BE(20);

  // Time: 6 bytes BCD YYMMDDHHmmss
  const timeBytes = body.slice(22, 28);
  const timestamp = bcdTimeToDate(timeBytes);

  // Additional info (TLV after byte 28)
  const extras = {};
  let offset = 28;
  while (offset + 2 <= body.length) {
    const tag = body[offset++];
    const len = body[offset++];
    if (offset + len > body.length) break;
    const val = body.slice(offset, offset + len);
    extras[tag] = val;
    offset += len;
  }

  return {
    alarmFlag, statusWord,
    accOn, positioned,
    latitude, longitude, altitude,
    speed, direction, timestamp,
    extras,
  };
}

function parseBulkLocation(body) {
  if (body.length < 3) return [];
  const count = body.readUInt16BE(0);
  const type  = body[2]; // 0=normal, 1=blind spot
  const records = [];
  let offset = 3;
  for (let i = 0; i < count && offset + 2 <= body.length; i++) {
    const len = body.readUInt16BE(offset); offset += 2;
    if (offset + len > body.length) break;
    const loc = parseLocation(body.slice(offset, offset + len));
    records.push(loc);
    offset += len;
  }
  return records;
}

// ---------------------------------------------------------------------------
// Response builders
// ---------------------------------------------------------------------------

/**
 * Build a platform general response (0x8001).
 */
function buildGeneralResponse(serverPhone, responseSN, targetMsgId, result = 0) {
  const body = Buffer.alloc(5);
  body.writeUInt16BE(responseSN, 0);
  body.writeUInt16BE(targetMsgId, 2);
  body[4] = result;
  return buildFrame(0x8001, serverPhone, body);
}

/**
 * Build a registration response (0x8100).
 * result: 0=success
 */
function buildRegistrationResponse(serverPhone, responseSN, result = 0, authCode = 'TRACKPILOT') {
  const authBuf = Buffer.from(authCode, 'ascii');
  const body = Buffer.alloc(3 + authBuf.length);
  body.writeUInt16BE(responseSN, 0);
  body[2] = result;
  authBuf.copy(body, 3);
  return buildFrame(0x8100, serverPhone, body);
}

// Internal serial counter for server-originated messages
let _serverSN = 1;

function buildFrame(msgId, phone, body) {
  const sn = _serverSN++ & 0xffff;

  // Header: MsgID(2) + MsgAttr(2) + Phone(6) + SN(2) = 12 bytes
  const header = Buffer.alloc(12);
  header.writeUInt16BE(msgId, 0);
  header.writeUInt16BE(body.length & 0x03ff, 2); // body length in bits 0-9
  stringToBCD(phone.padStart(12, '0'), 6).copy(header, 4);
  header.writeUInt16BE(sn, 10);

  const payload = Buffer.concat([header, body]);
  const cs = xorChecksum(payload);
  const full = Buffer.concat([payload, Buffer.from([cs])]);
  const escaped = escape(full);

  return Buffer.concat([Buffer.from([FLAG]), escaped, Buffer.from([FLAG])]);
}

// ---------------------------------------------------------------------------
// BCD helpers
// ---------------------------------------------------------------------------

function luhnCheckDigit(digits) {
  // Double every digit at an even distance from the right (0-indexed),
  // i.e. the rightmost digit of the prefix is at distance 0 → doubled.
  let sum = 0;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = parseInt(digits[i], 10);
    if ((digits.length - i) % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return String((10 - (sum % 10)) % 10);
}

function bcdToString(buf) {
  // Detect non-BCD nibbles (0xA–0xE). Jimi IoT devices store the IMEI
  // (without Luhn check digit) as a 6-byte big-endian integer instead of BCD.
  for (const b of buf) {
    const hi = (b >> 4) & 0x0f;
    const lo = b & 0x0f;
    if ((hi >= 0x0a && hi <= 0x0e) || (lo >= 0x0a && lo <= 0x0e)) {
      // Decode as big-endian 48-bit integer, then append Luhn check digit
      let val = 0n;
      for (const byte of buf) val = val * 256n + BigInt(byte);
      const digits = val.toString();
      return digits + luhnCheckDigit(digits);
    }
  }

  // Standard BCD: skip F (0xF) padding nibbles
  let s = '';
  for (const b of buf) {
    const hi = (b >> 4) & 0x0f;
    const lo = b & 0x0f;
    if (hi !== 0x0f) s += hi.toString();
    if (lo !== 0x0f) s += lo.toString();
  }
  return s;
}

function stringToBCD(str, outLen) {
  const out = Buffer.alloc(outLen, 0);
  const padded = str.padStart(outLen * 2, '0');
  for (let i = 0; i < outLen; i++) {
    out[i] = (parseInt(padded[i * 2], 10) << 4) | parseInt(padded[i * 2 + 1], 10);
  }
  return out;
}

function bcdTimeToDate(buf) {
  const year  = 2000 + bcdByte(buf[0]);
  const month =  bcdByte(buf[1]) - 1;
  const day   =  bcdByte(buf[2]);
  const hour  =  bcdByte(buf[3]);
  const min   =  bcdByte(buf[4]);
  const sec   =  bcdByte(buf[5]);
  return new Date(Date.UTC(year, month, day, hour, min, sec));
}

function bcdByte(b) {
  return ((b >> 4) & 0x0f) * 10 + (b & 0x0f);
}

module.exports = {
  extractFrames,
  parseFrame,
  buildGeneralResponse,
  buildRegistrationResponse,
};
