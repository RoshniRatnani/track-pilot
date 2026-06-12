/**
 * Packet builder for Concox V5 protocol simulation.
 * Builds valid binary packets with correct CRC.
 */
const { buildCRC } = require('./crc');

/**
 * Wrap a body (len byte + proto byte + info content + serial) with START + CRC + STOP
 * CRC covers: len byte through serial number (everything except START and STOP)
 */
function wrapPacket(body) {
  const crc = buildCRC(body);
  return Buffer.concat([
    Buffer.from([0x78, 0x78]),
    body,
    crc,
    Buffer.from([0x0d, 0x0a]),
  ]);
}

/**
 * Build Login Packet (0x01)
 * IMEI: 15-digit string (e.g. "123456789012345")
 * serialNumber: 2-byte counter
 */
function buildLoginPacket(imei, serialNumber = 1) {
  // Encode IMEI as 8-byte BCD with leading zero padding
  const paddedIMEI = imei.padStart(16, '0');
  const imeiBytes = Buffer.from(paddedIMEI, 'hex');

  const modelCode = Buffer.from([0x00, 0x01]); // generic
  const tzLang = Buffer.from([0x03, 0x20]);    // GMT+8, English

  // Info content = IMEI(8) + MODEL(2) + TZ_LANG(2) = 12 bytes
  const infoContent = Buffer.concat([imeiBytes, modelCode, tzLang]);

  // Packet length = protocol(1) + info(12) + serial(2) + crc(2) = 17 = 0x11
  const packetLength = 1 + infoContent.length + 2 + 2;
  const serial = Buffer.alloc(2);
  serial.writeUInt16BE(serialNumber, 0);

  const body = Buffer.concat([
    Buffer.from([packetLength, 0x01]),
    infoContent,
    serial,
  ]);

  return wrapPacket(body);
}

/**
 * Build Heartbeat Packet (0x13)
 */
function buildHeartbeatPacket(serialNumber) {
  const termInfo = 0x40;    // GPS tracking on
  const battery = 0x05;    // High
  const gsm = 0x03;        // Good signal
  const langPort = Buffer.from([0x00, 0x02]); // English

  // packet length = proto(1) + termInfo(1) + battery(1) + gsm(1) + langPort(2) + serial(2) + crc(2) = 10 = 0x0A
  const packetLength = 1 + 5 + 2 + 2; // = 10
  const serial = Buffer.alloc(2);
  serial.writeUInt16BE(serialNumber, 0);

  const body = Buffer.concat([
    Buffer.from([packetLength, 0x13, termInfo, battery, gsm]),
    langPort,
    serial,
  ]);

  return wrapPacket(body);
}

/**
 * Build GPS Location Packet (0x22)
 * lat/lon in decimal degrees, speed in km/h, course 0-360
 */
function buildGPSPacket({ lat, lon, speed, course, satellites, serialNumber }) {
  const now = new Date();
  const year = now.getUTCFullYear() - 2000;
  const month = now.getUTCMonth() + 1;
  const day = now.getUTCDate();
  const hour = now.getUTCHours();
  const min = now.getUTCMinutes();
  const sec = now.getUTCSeconds();

  const dateTime = Buffer.from([year, month, day, hour, min, sec]);

  // GPS info byte: high nibble = info length (0xC = 12), low nibble = satellites
  const gpsInfo = ((0xC & 0xf) << 4) | (satellites & 0x0f);

  // Latitude and longitude: multiply by 1800000 and encode as UInt32
  const latRaw = Math.round(Math.abs(lat) * 1800000);
  const lonRaw = Math.round(Math.abs(lon) * 1800000);

  const latBuf = Buffer.alloc(4);
  const lonBuf = Buffer.alloc(4);
  latBuf.writeUInt32BE(latRaw, 0);
  lonBuf.writeUInt32BE(lonRaw, 0);

  const speedBuf = Buffer.alloc(1);
  speedBuf[0] = Math.min(255, Math.round(speed));

  // Course/Status 2 bytes
  // Byte1: bit4=positioned, bit2=north, bit3=east (positive lon = east, positive lat = north)
  let byte1 = 0x00;
  if (true) byte1 |= 0x10;           // positioned
  if (lat >= 0) byte1 |= 0x04;       // north latitude
  if (lon >= 0) byte1 &= ~0x08;      // east longitude (bit3=0)
  else byte1 |= 0x08;                // west longitude
  // course high 2 bits in byte1 bit1-0
  byte1 |= (course >> 8) & 0x03;
  const byte2 = course & 0xff;

  // MCC=0x0134(308=China, using 460 for demo), MNC=0, LAC=0x01CC, CellID=0x287D1F
  const lbs = Buffer.from([0x01, 0xCC, 0x00, 0x01, 0xCC, 0x00, 0x28, 0x7D, 0x1F]);

  const acc = 0x01;           // ACC high
  const uploadMode = 0x00;    // time interval
  const reupload = 0x00;      // real time

  const mileage = Buffer.alloc(4);
  mileage.writeUInt32BE(0, 0);

  const infoContent = Buffer.concat([
    dateTime,
    Buffer.from([gpsInfo]),
    latBuf,
    lonBuf,
    speedBuf,
    Buffer.from([byte1, byte2]),
    lbs,
    Buffer.from([acc, uploadMode, reupload]),
    mileage,
  ]);

  // packet length = proto(1) + info(n) + serial(2) + crc(2)
  const packetLength = 1 + infoContent.length + 2 + 2;
  const serial = Buffer.alloc(2);
  serial.writeUInt16BE(serialNumber, 0);

  const body = Buffer.concat([
    Buffer.from([packetLength, 0x22]),
    infoContent,
    serial,
  ]);

  return wrapPacket(body);
}

module.exports = { buildLoginPacket, buildHeartbeatPacket, buildGPSPacket };
