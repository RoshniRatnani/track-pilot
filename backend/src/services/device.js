/**
 * Device Service - database operations for devices and GPS logs
 */

const db = require('../database');
const logger = require('../config/logger');

async function upsertDevice(imei, fields = {}) {
  const {
    online,
    latitude,
    longitude,
    speed,
    course,
    satellites,
    status,
    modelCode,
    lastSeen,
    accOn,
  } = fields;

  const res = await db.query(
    `INSERT INTO devices (imei, online, latitude, longitude, speed, course, satellites, status, model_code, last_seen, acc_on)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     ON CONFLICT (imei) DO UPDATE SET
       online      = COALESCE($2, devices.online),
       latitude    = COALESCE($3, devices.latitude),
       longitude   = COALESCE($4, devices.longitude),
       speed       = COALESCE($5, devices.speed),
       course      = COALESCE($6, devices.course),
       satellites  = COALESCE($7, devices.satellites),
       status      = COALESCE($8, devices.status),
       model_code  = COALESCE($9, devices.model_code),
       last_seen   = COALESCE($10, devices.last_seen),
       acc_on      = COALESCE($11, devices.acc_on),
       updated_at  = NOW()
     RETURNING *`,
    [
      imei,
      online ?? null,
      latitude ?? null,
      longitude ?? null,
      speed ?? null,
      course ?? null,
      satellites ?? null,
      status ?? null,
      modelCode ?? null,
      lastSeen ? new Date(lastSeen) : null,
      accOn ?? null,
    ]
  );
  return res.rows[0];
}

async function setDeviceOnline(imei, online) {
  const res = await db.query(
    `UPDATE devices SET online = $2, last_seen = NOW(), updated_at = NOW()
     WHERE imei = $1 RETURNING *`,
    [imei, online]
  );
  return res.rows[0];
}

async function getDevice(imei) {
  const res = await db.query('SELECT * FROM devices WHERE imei = $1', [imei]);
  return res.rows[0] || null;
}

async function getAllDevices() {
  const res = await db.query('SELECT * FROM devices ORDER BY last_seen DESC NULLS LAST');
  return res.rows;
}

async function logGPS(imei, data) {
  const {
    timestamp,
    latitude,
    longitude,
    speed,
    course,
    satellites,
    mileage,
    accHigh,
    isPositioned,
    rawPacket,
  } = data;

  await db.query(
    `INSERT INTO gps_logs (imei, timestamp, latitude, longitude, speed, course, satellites, mileage, acc_high, is_positioned, raw_packet)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [imei, timestamp, latitude, longitude, speed, course, satellites, mileage, accHigh, isPositioned, rawPacket]
  );
}

async function logPacket(imei, packetType, rawHex, parsedData) {
  await db.query(
    `INSERT INTO packet_logs (imei, packet_type, raw_hex, parsed_data)
     VALUES ($1, $2, $3, $4)`,
    [imei, packetType, rawHex, JSON.stringify(parsedData)]
  );
}

async function getDeviceHistory(imei, limit = 100, offset = 0) {
  const res = await db.query(
    `SELECT id, timestamp, latitude, longitude, speed, course, satellites
     FROM gps_logs
     WHERE imei = $1
     ORDER BY timestamp DESC
     LIMIT $2 OFFSET $3`,
    [imei, limit, offset]
  );
  return res.rows;
}

module.exports = {
  upsertDevice,
  setDeviceOnline,
  getDevice,
  getAllDevices,
  logGPS,
  logPacket,
  getDeviceHistory,
};
