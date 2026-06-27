/**
 * GPS Location Packet - Protocol Number 0x22
 *
 * Device → Server with real-time location.
 * Server does NOT respond to this packet.
 *
 * Payload after protocol number:
 *   [DATE_TIME:6][GPS_INFO:1][LAT:4][LON:4][SPEED:1][COURSE_STATUS:2]
 *   [MCC:2][MNC:1][LAC:2][CELL_ID:3][ACC:1][UPLOAD_MODE:1][REUPLOAD:1][MILEAGE:4]
 */

/**
 * Parse 6-byte UTC datetime: YY MM DD HH mm SS (each 1 byte decimal)
 */
function parseDateTime(buf) {
  const year = 2000 + buf[0];
  const month = buf[1];
  const day = buf[2];
  const hour = buf[3];
  const minute = buf[4];
  const second = buf[5];
  return new Date(Date.UTC(year, month - 1, day, hour, minute, second));
}

/**
 * GPS info byte:
 * High nibble: GPS info content length (number of subsequent GPS data bytes)
 * Low nibble: Number of satellites
 */
function parseGPSInfo(byte) {
  return {
    gpsInfoLength: (byte >> 4) & 0x0f,
    satellites: byte & 0x0f,
  };
}

/**
 * Course/Status 2 bytes:
 * BYTE_1 Bit7-6: 00 (fixed)
 * BYTE_1 Bit5: 0=real-time GPS, 1=differential
 * BYTE_1 Bit4: 1=GPS positioned
 * BYTE_1 Bit3: 0=East longitude, 1=West longitude
 * BYTE_1 Bit2: 0=South latitude, 1=North latitude
 * BYTE_1 Bit1-0 + BYTE_2 Bit7-0: 10-bit course in degrees (0-360)
 */
function parseCourseStatus(byte1, byte2) {
  const isPositioned = !!(byte1 & 0x10);
  const isWestLongitude = !!(byte1 & 0x08);
  const isNorthLatitude = !!(byte1 & 0x04);
  const isRealTime = !(byte1 & 0x20);
  // Course = low 2 bits of byte1 as high bits + full byte2
  const course = ((byte1 & 0x03) << 8) | byte2;
  return { isPositioned, isWestLongitude, isNorthLatitude, isRealTime, course };
}

function parse(payload) {
  if (payload.length < 28) {
    throw new Error(`GPS payload too short: ${payload.length} bytes (need >= 28)`);
  }

  let offset = 0;

  const timestamp = parseDateTime(payload.slice(offset, offset + 6));
  offset += 6;

  const { gpsInfoLength, satellites } = parseGPSInfo(payload[offset++]);

  const latRaw = payload.readUInt32BE(offset);
  offset += 4;
  const lonRaw = payload.readUInt32BE(offset);
  offset += 4;

  const speed = payload[offset++]; // km/h

  const { isPositioned, isWestLongitude, isNorthLatitude, isRealTime, course } =
    parseCourseStatus(payload[offset], payload[offset + 1]);
  offset += 2;

  const mcc = payload.readUInt16BE(offset); offset += 2;
  const mnc = payload[offset++];
  const lac = payload.readUInt16BE(offset); offset += 2;

  // JC261/JC400 (JIMI IoT newer devices) use 4-byte Cell ID.
  // Standard GT06/Concox V5 use 3-byte Cell ID.
  // Detect by total payload length: >= 34 bytes → 4-byte Cell ID variant.
  const fourByteCellId = payload.length >= 34;
  const cellId = fourByteCellId
    ? payload.readUInt32BE(offset)
    : (payload[offset] << 16) | (payload[offset + 1] << 8) | payload[offset + 2];
  offset += fourByteCellId ? 4 : 3;

  const acc = payload[offset++]; // 0 = low, 1 = high
  const uploadMode = payload[offset++];
  const reupload = payload[offset++];

  // Mileage (4 bytes) - may not be present on all devices
  let mileage = null;
  if (payload.length >= offset + 4) {
    mileage = payload.readUInt32BE(offset);
    offset += 4;
  }

  // Total travel time (4 bytes) - JC261/JC400 only, ignored for now
  // offset += 4 if present (no action needed)

  // Apply hemisphere corrections
  let latitude = latRaw / 1800000;
  let longitude = lonRaw / 1800000;
  if (!isNorthLatitude) latitude = -latitude;
  if (isWestLongitude) longitude = -longitude;

  return {
    type: 'gps_location',
    protocolNumber: 0x22,
    timestamp,
    satellites,
    latitude,
    longitude,
    speed,
    course,
    isPositioned,
    isRealTime,
    isNorthLatitude,
    isWestLongitude,
    mcc,
    mnc,
    lac,
    cellId,
    accHigh: acc === 0x01,
    uploadMode,
    reupload: reupload === 0x01,
    mileage,
  };
}

module.exports = { parse, parseDateTime, parseCourseStatus };
