/**
 * TCP Server
 *
 * Listens for Concox GPS device connections.
 * Handles streaming data, frame extraction, packet parsing, ACK sending,
 * and dispatching to application logic.
 */

const net = require('net');
const { v4: uuidv4 } = require('uuid');
const { extractFrames, parseFrame } = require('../protocol/parser');
const loginPacket = require('../protocol/packets/login');
const heartbeatPacket = require('../protocol/packets/heartbeat');
const sessionManager = require('./session-manager');
const deviceService = require('../services/device');
const { updateStatus } = require('../services/vehicle-state');
const logger = require('../config/logger');
const config = require('../config');

let ioInstance = null;

function setIO(io) {
  ioInstance = io;
}

function emit(event, data) {
  if (ioInstance) ioInstance.emit(event, data);
}

function createTCPServer() {
  const server = net.createServer((socket) => {
    const socketId = uuidv4();
    const remoteAddr = `${socket.remoteAddress}:${socket.remotePort}`;
    sessionManager.createSession(socketId, remoteAddr);

    let buffer = Buffer.alloc(0);

    logger.info(`Device connected: ${remoteAddr} [${socketId}]`);

    socket.on('data', async (chunk) => {
      logger.info(`[RAW] ${remoteAddr} → hex: ${chunk.toString('hex')}`);
      buffer = Buffer.concat([buffer, chunk]);

      const { frames, remaining } = extractFrames(buffer);
      buffer = remaining;

      for (const frame of frames) {
        const packet = parseFrame(frame);
        await handlePacket(socket, socketId, frame, packet);
      }
    });

    socket.on('close', async () => {
      const session = sessionManager.removeSession(socketId);
      if (session?.imei) {
        try {
          await deviceService.setDeviceOnline(session.imei, false);
        } catch (err) {
          logger.error(`DB error on disconnect for ${session.imei}: ${err.message}`);
        }
        emit('device-offline', { imei: session.imei, timestamp: new Date() });
        logger.info(`Device offline: IMEI ${session.imei}`);
      }
    });

    socket.on('error', (err) => {
      logger.error(`Socket error [${socketId}]: ${err.message}`);
    });

    socket.on('timeout', () => {
      logger.warn(`Socket timeout [${socketId}]`);
      socket.destroy();
    });

    // 5-minute read timeout
    socket.setTimeout(5 * 60 * 1000);
  });

  server.on('error', (err) => {
    logger.error(`TCP server error: ${err.message}`);
  });

  return server;
}

async function handlePacket(socket, socketId, frame, packet) {
  const session = sessionManager.getSessionBySocketId(socketId);
  if (!session) return;

  // Always log packet to DB (non-blocking)
  deviceService
    .logPacket(session.imei, packet.type, frame.rawHex, packet)
    .catch(err => logger.error(`Packet log error: ${err.message}`));

  switch (packet.type) {
    case 'login':
      await handleLogin(socket, socketId, session, frame, packet);
      break;
    case 'heartbeat':
      await handleHeartbeat(socket, socketId, session, frame, packet);
      break;
    case 'gps_location':
      await handleGPS(socketId, session, frame, packet);
      break;
    default:
      logger.debug(`Unhandled packet type: ${packet.type} (0x${packet.protocolNumber?.toString(16)})`);
  }
}

async function handleLogin(socket, socketId, session, frame, packet) {
  const { imei, modelCode } = packet;
  logger.info(`Login: IMEI=${imei}, serial=${packet.serialNumber}`);

  sessionManager.identifySession(socketId, imei, modelCode);

  try {
    const device = await deviceService.upsertDevice(imei, {
      online: true,
      lastSeen: new Date(),
      modelCode,
      status: 'unknown',
    });
    if (device.approved) {
      emit('device-online', { imei, timestamp: new Date() });
    } else {
      emit('device-pending', { imei, timestamp: new Date(), modelCode: device.model_code });
      logger.info(`Device ${imei} is pending approval — not shown on dashboard`);
    }
  } catch (err) {
    logger.error(`DB error on login for ${imei}: ${err.message}`);
  }

  // Send ACK
  const ack = loginPacket.buildAck(packet.serialNumber);
  socket.write(ack);
  logger.debug(`Login ACK sent to ${imei}`);
}

async function handleHeartbeat(socket, socketId, session, frame, packet) {
  sessionManager.updateHeartbeat(socketId);
  const imei = session.imei;
  const accOn = packet.terminalInfo?.accHigh ?? false;
  logger.info(`Heartbeat from ${imei || socketId} ACC=${accOn ? 'ON' : 'OFF'}`);

  if (imei) {
    try {
      const prevDevice = await deviceService.getDevice(imei);
      const prevAcc = prevDevice?.acc_on ?? null;

      await deviceService.upsertDevice(imei, {
        online: true,
        lastSeen: new Date(),
        accOn,
        // Only force-park on ACC=OFF. When ACC=ON, preserve the GPS-derived status
        // (moving/idle) — overwriting it with 'idle' here would clobber the real state.
        status: accOn === false ? 'parked' : undefined,
      });

      emit('device-acc', { imei, accOn, timestamp: new Date().toISOString() });

      // Detect ACC transition and log engine event
      if (prevAcc !== accOn) {
        const event = accOn ? 'on' : 'off';
        logger.info(`Engine ${event.toUpperCase()} detected for IMEI ${imei}`);
        const engineEvent = await deviceService.logEngineEvent(imei, event);
        emit('engine-event', { ...engineEvent, timestamp: new Date() });
      }
    } catch (err) {
      logger.error(`DB error on heartbeat for ${imei}: ${err.message}`);
    }
  }

  const ack = heartbeatPacket.buildAck(packet.serialNumber);
  socket.write(ack);
}

async function handleGPS(socketId, session, frame, packet) {
  const imei = session.imei;
  if (!imei) {
    logger.warn(`GPS packet from unidentified device ${socketId}`);
    return;
  }

  const currentSession = sessionManager.getSessionBySocketId(socketId);

  // Position-based state detection
  const stateResult = updateStatus(currentSession, {
    lat:        packet.latitude,
    lng:        packet.longitude,
    acc:        packet.accHigh ? 1 : 0,
    speed:      packet.speed,
    uploadMode: packet.uploadMode,
    reupload:   packet.reupload,
  });

  sessionManager.updateGPS(socketId, stateResult);
  const state = stateResult.status;

  logger.info(`GPS: IMEI=${imei} speed=${packet.speed} mode=0x${(packet.uploadMode ?? 0).toString(16).padStart(2,'0')} acc=${packet.accHigh ? 'ON' : 'OFF'} reupload=${packet.reupload} → ${state}`);

  // Skip emitting update for buffered/re-upload packets
  if (packet.reupload) return;

  const now = new Date();
  const deviceUpdate = {
    online: true,
    latitude: packet.latitude,
    longitude: packet.longitude,
    speed: packet.speed,
    course: packet.course,
    satellites: packet.satellites,
    status: state,
    lastSeen: now,      // server receive time, not device GPS clock
    accOn: packet.accHigh,
    lastGpsAt: now,
  };

  try {
    await deviceService.upsertDevice(imei, deviceUpdate);
    await deviceService.logGPS(imei, {
      timestamp: packet.timestamp,
      latitude: packet.latitude,
      longitude: packet.longitude,
      speed: packet.speed,
      course: packet.course,
      satellites: packet.satellites,
      mileage: packet.mileage,
      accHigh: packet.accHigh,
      isPositioned: packet.isPositioned,
      rawPacket: frame.rawHex,
    });
  } catch (err) {
    logger.error(`DB error on GPS for ${imei}: ${err.message}`);
  }

  // Emit real-time update
  emit('gps-update', {
    imei,
    timestamp: now,
    latitude: packet.latitude,
    longitude: packet.longitude,
    speed: packet.speed,
    course: packet.course,
    satellites: packet.satellites,
    status: state,
    accOn: packet.accHigh,
  });
}

function startTCPServer() {
  const server = createTCPServer();
  const { port } = config.tcp;
  server.listen(port, () => {
    logger.info(`TCP server listening on port ${port}`);
  });

  return server;
}

module.exports = { startTCPServer, setIO, createTCPServer };
