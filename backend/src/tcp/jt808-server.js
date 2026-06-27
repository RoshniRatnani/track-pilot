/**
 * JT/T 808-2013 TCP Server
 *
 * Handles JimiIoT JC371, JC181, JC182, JC450, JC451 and compatible devices.
 * Listens on TCP_JT808_PORT (default 5002).
 *
 * Connection flow:
 *   1. Device connects
 *   2. Device sends Registration (0x0100) → server replies 0x8100
 *   3. Device sends Authentication (0x0102) → server replies 0x8001
 *   4. Device sends Heartbeats (0x0002) + Location reports (0x0200 / 0x0704)
 *   5. Server replies 0x8001 to each packet
 *
 * Device identifier: phone number field (12 BCD digits) used as IMEI equivalent.
 */

const net = require('net');
const { v4: uuidv4 } = require('uuid');
const {
  extractFrames,
  parseFrame,
  buildGeneralResponse,
  buildRegistrationResponse,
} = require('../protocol/jt808/parser');
const sessionManager = require('./session-manager');
const deviceService  = require('../services/device');
const logger         = require('../config/logger');
const config         = require('../config');

const MIN_MOVE_SPEED = 5; // km/h

// Map JT/T 808 terminal model strings to numeric model codes for the DB
const MODEL_CODE_MAP = {
  JC371: 0x3710,
  JC181: 0x1810,
  JC182: 0x1820,
  JC450: 0x4500,
  JC451: 0x4510,
};

function resolveModelCode(terminalModel) {
  if (!terminalModel) return null;
  const key = terminalModel.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  for (const [name, code] of Object.entries(MODEL_CODE_MAP)) {
    if (key.includes(name)) return code;
  }
  return null;
}

let ioInstance = null;

function setIO(io) { ioInstance = io; }
function emit(event, data) { if (ioInstance) ioInstance.emit(event, data); }

// ---------------------------------------------------------------------------
// State detection from JT/T 808 status word
// ---------------------------------------------------------------------------

function detectState(packet) {
  const { accOn, positioned, speed } = packet;

  if (!positioned) return { status: 'unknown', accOn: accOn ?? null };
  if (accOn === false) return { status: 'parked', accOn: false };
  if (speed != null && speed >= MIN_MOVE_SPEED) return { status: 'moving', accOn: true };
  return { status: 'idle', accOn: accOn ?? null };
}

// ---------------------------------------------------------------------------
// TCP Server
// ---------------------------------------------------------------------------

function createJT808Server() {
  const server = net.createServer((socket) => {
    const socketId   = uuidv4();
    const remoteAddr = `${socket.remoteAddress}:${socket.remotePort}`;

    sessionManager.createSession(socketId, remoteAddr);
    logger.info(`[JT808] Device connected: ${remoteAddr} [${socketId}]`);

    let buffer = Buffer.alloc(0);

    socket.setTimeout(5 * 60 * 1000);

    socket.on('data', async (chunk) => {
      logger.debug(`[JT808][RAW] ${remoteAddr} → ${chunk.toString('hex')}`);
      buffer = Buffer.concat([buffer, chunk]);

      let result;
      try {
        result = extractFrames(buffer);
      } catch (err) {
        logger.warn(`[JT808] Frame extraction error from ${remoteAddr}: ${err.message}`);
        buffer = Buffer.alloc(0);
        return;
      }

      buffer = result.remaining;

      for (const frame of result.frames) {
        const packet = parseFrame(frame);
        await handlePacket(socket, socketId, packet);
      }
    });

    socket.on('close', async () => {
      const session = sessionManager.removeSession(socketId);
      if (session?.imei) {
        try { await deviceService.setDeviceOnline(session.imei, false); } catch (_) {}
        emit('device-offline', { imei: session.imei, timestamp: new Date() });
        logger.info(`[JT808] Device offline: ${session.imei}`);
      }
    });

    socket.on('error', (err) => {
      logger.error(`[JT808] Socket error [${socketId}]: ${err.message}`);
    });

    socket.on('timeout', () => {
      logger.warn(`[JT808] Socket timeout [${socketId}]`);
      socket.destroy();
    });
  });

  server.on('error', (err) => {
    logger.error(`[JT808] TCP server error: ${err.message}`);
  });

  return server;
}

// ---------------------------------------------------------------------------
// Packet dispatcher
// ---------------------------------------------------------------------------

async function handlePacket(socket, socketId, packet) {
  const session = sessionManager.getSessionBySocketId(socketId);
  if (!session) return;

  // Use the phone number field as the device identifier (IMEI equivalent)
  const deviceId = packet.phone || session.imei;

  switch (packet.type) {
    case 'registration':
      await handleRegistration(socket, socketId, session, packet);
      break;

    case 'authentication':
      await handleAuthentication(socket, socketId, session, packet);
      break;

    case 'heartbeat':
      handleHeartbeat(socket, session, packet);
      break;

    case 'location':
      await handleLocation(socket, socketId, session, packet);
      break;

    case 'bulk_location':
      // Process each record, ACK once
      for (const record of (packet.records || [])) {
        await handleLocation(socket, socketId, session, { ...packet, ...record }, false);
      }
      sendGeneralResponse(socket, packet);
      break;

    case 'terminal_response':
      // Device acknowledged our command — no action needed
      break;

    default:
      logger.debug(`[JT808] Unhandled msg: ${packet.msgIdHex} from ${deviceId}`);
      if (packet.phone) sendGeneralResponse(socket, packet);
  }
}

// ---------------------------------------------------------------------------
// Handlers
// ---------------------------------------------------------------------------

async function handleRegistration(socket, socketId, session, packet) {
  const deviceId = packet.phone;
  logger.info(`[JT808] Registration: ${deviceId} model=${packet.terminalModel} id=${packet.terminalId}`);

  // Respond with auth code
  const ack = buildRegistrationResponse(deviceId, packet.serialNo, 0, 'TP' + deviceId.slice(-6));
  socket.write(ack);

  const modelCode = resolveModelCode(packet.terminalModel);
  sessionManager.identifySession(socketId, deviceId, modelCode);

  try {
    const device = await deviceService.upsertDevice(deviceId, {
      online: true,
      lastSeen: new Date(),
      modelCode,
    });
    if (device.approved) {
      emit('device-online', { imei: deviceId, timestamp: new Date() });
    } else {
      emit('device-pending', { imei: deviceId, timestamp: new Date(), modelCode: device.model_code });
      logger.info(`[JT808] Device ${deviceId} is pending approval`);
    }
  } catch (err) {
    logger.error(`[JT808] DB error on registration for ${deviceId}: ${err.message}`);
  }
}

async function handleAuthentication(socket, socketId, session, packet) {
  const deviceId = packet.phone;
  logger.info(`[JT808] Authentication: ${deviceId}`);
  sendGeneralResponse(socket, packet);

  // If not yet identified (auth without prior registration in this session)
  if (!session.imei) {
    sessionManager.identifySession(socketId, deviceId, null);
    try {
      const device = await deviceService.upsertDevice(deviceId, { online: true, lastSeen: new Date() });
      if (device.approved) {
        emit('device-online', { imei: deviceId, timestamp: new Date() });
      } else {
        emit('device-pending', { imei: deviceId, timestamp: new Date(), modelCode: device.model_code });
        logger.info(`[JT808] Device ${deviceId} is pending approval`);
      }
    } catch (err) {
      logger.error(`[JT808] DB error on auth for ${deviceId}: ${err.message}`);
    }
  }
}

function handleHeartbeat(socket, session, packet) {
  const deviceId = packet.phone || session.imei;
  logger.debug(`[JT808] Heartbeat from ${deviceId}`);
  sendGeneralResponse(socket, packet);
}

async function handleLocation(socket, socketId, session, packet, sendAck = true) {
  if (sendAck) sendGeneralResponse(socket, packet);

  const deviceId = packet.phone || session.imei;
  if (!deviceId) return;

  if (!packet.positioned) {
    logger.debug(`[JT808] No GPS fix for ${deviceId}, skipping`);
    return;
  }

  // Skip zero coordinates
  if (packet.latitude === 0 && packet.longitude === 0) return;

  const { status, accOn } = detectState(packet);

  logger.info(
    `[JT808] GPS: IMEI=${deviceId} speed=${packet.speed} acc=${accOn === true ? 'ON' : accOn === false ? 'OFF' : '?'} → ${status}`
  );

  const now = new Date();
  const deviceUpdate = {
    online:    true,
    latitude:  packet.latitude,
    longitude: packet.longitude,
    altitude:  packet.altitude,
    speed:     packet.speed,
    course:    packet.direction,
    status,
    accOn:     accOn ?? null,
    lastSeen:  now,
    lastGpsAt: now,
  };

  try {
    await deviceService.upsertDevice(deviceId, deviceUpdate);
    await deviceService.logGPS(deviceId, {
      timestamp:    packet.timestamp || now,
      latitude:     packet.latitude,
      longitude:    packet.longitude,
      speed:        packet.speed,
      course:       packet.direction,
      satellites:   null,
      accHigh:      accOn ?? false,
      isPositioned: true,
      rawPacket:    packet.rawHex || '',
    });
  } catch (err) {
    logger.error(`[JT808] DB error on GPS for ${deviceId}: ${err.message}`);
  }

  sessionManager.updateGPS(socketId, { status });

  emit('gps-update', {
    imei:      deviceId,
    timestamp: now,
    latitude:  packet.latitude,
    longitude: packet.longitude,
    speed:     packet.speed,
    course:    packet.direction,
    satellites: null,
    status,
    accOn:     accOn ?? null,
  });
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function sendGeneralResponse(socket, packet) {
  if (!packet.phone) return;
  try {
    const ack = buildGeneralResponse(packet.phone, packet.serialNo, packet.msgId, 0);
    socket.write(ack);
  } catch (err) {
    logger.error(`[JT808] Failed to send ACK: ${err.message}`);
  }
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

function startJT808Server() {
  const server = createJT808Server();
  const port   = config.tcpJT808?.port ?? 5002;
  server.listen(port, () => {
    logger.info(`[JT808] TCP server listening on port ${port}`);
  });
  return server;
}

module.exports = { startJT808Server, setIO };
