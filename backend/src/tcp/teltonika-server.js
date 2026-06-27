/**
 * Teltonika TCP Server — Codec 8 / Codec 8E
 *
 * Listens on TCP_TELTONIKA_PORT (default 5001).
 * Shares the same device DB service, vehicle-state logic, and Socket.IO
 * emitter as the Concox server — only the framing/parse layer differs.
 *
 * Key AVL IDs used for state:
 *   239 – Ignition  (0=OFF, 1=ON)
 *   240 – Movement  (0=stopped, 1=moving)
 *   251 – Idling    (0=moving, 1=idling)  [may not be present in every packet]
 */

const net = require('net');
const { v4: uuidv4 } = require('uuid');
const { extractIMEI, extractAVLPacket, buildACK } = require('../protocol/teltonika/parser');
const sessionManager = require('./session-manager');
const deviceService  = require('../services/device');
const logger         = require('../config/logger');
const config         = require('../config');

const AVL_ID_IGNITION = 239;
const AVL_ID_MOVEMENT = 240;
const AVL_ID_IDLING   = 251;
const MIN_MOVE_SPEED  = 5; // km/h

let ioInstance = null;

function setIO(io) {
  ioInstance = io;
}

function emit(event, data) {
  if (ioInstance) ioInstance.emit(event, data);
}

// ---------------------------------------------------------------------------
// State detection
// ---------------------------------------------------------------------------

function detectState(ios, speed) {
  const ignition = ios[AVL_ID_IGNITION]; // 0 | 1 | undefined
  const movement = ios[AVL_ID_MOVEMENT]; // 0 | 1 | undefined
  const idling   = ios[AVL_ID_IDLING];   // 0=moving | 1=idling | undefined

  // Engine explicitly OFF → Parked
  if (ignition === 0) return { status: 'parked', accOn: false };

  // Engine explicitly ON
  if (ignition === 1) {
    // Movement sensor (accelerometer) reacts faster than GPS speed — check it first.
    if (movement === 1 || (speed != null && speed >= MIN_MOVE_SPEED)) {
      return { status: 'moving', accOn: true };
    }
    if (idling === 1) return { status: 'idle', accOn: true };
    return { status: 'idle', accOn: true };
  }

  // Ignition not sent by device (ign=?) — use movement + speed as best guess
  if (speed != null && speed >= MIN_MOVE_SPEED) {
    // Vehicle is clearly moving — engine must be on
    return { status: 'moving', accOn: null };
  }

  if (movement === 0 || (speed != null && speed === 0)) {
    // Completely stationary — assume engine off → Parked
    return { status: 'parked', accOn: null };
  }

  // Moving sensor active but slow speed
  return { status: 'idle', accOn: null };
}

// ---------------------------------------------------------------------------
// TCP server
// ---------------------------------------------------------------------------

function createTeltonikaServer() {
  const server = net.createServer((socket) => {
    const socketId  = uuidv4();
    const remoteAddr = `${socket.remoteAddress}:${socket.remotePort}`;

    sessionManager.createSession(socketId, remoteAddr);
    logger.info(`[Teltonika] Device connected: ${remoteAddr} [${socketId}]`);

    let buffer      = Buffer.alloc(0);
    let identified  = false; // true once IMEI ACK sent

    socket.setTimeout(5 * 60 * 1000);

    socket.on('data', async (chunk) => {
      logger.debug(`[Teltonika][RAW] ${remoteAddr} → ${chunk.toString('hex')}`);
      buffer = Buffer.concat([buffer, chunk]);

      try {
        if (!identified) {
          // --- Phase 1: wait for IMEI packet ---
          const result = extractIMEI(buffer);
          if (!result) return; // need more data

          const { imei, consumed } = result;
          buffer = buffer.slice(consumed);
          identified = true;

          logger.info(`[Teltonika] IMEI received: ${imei} from ${remoteAddr}`);

          // Acknowledge (0x01 = accept)
          socket.write(Buffer.from([0x01]));

          sessionManager.identifySession(socketId, imei, 'teltonika');
          try {
            const device = await deviceService.upsertDevice(imei, {
              online: true,
              lastSeen: new Date(),
              modelCode: 0xFB12, // FMB120 Teltonika identifier
              // Don't reset status — preserve last known state on reconnect
            });
            if (device.approved) {
              emit('device-online', { imei, timestamp: new Date() });
            } else {
              emit('device-pending', { imei, timestamp: new Date(), modelCode: device.model_code });
              logger.info(`[Teltonika] Device ${imei} is pending approval`);
            }
          } catch (err) {
            logger.error(`[Teltonika] DB error on login for ${imei}: ${err.message}`);
          }

          // Fall through to process any AVL data already in buffer
        }

        // --- Phase 2: parse AVL data packets ---
        while (buffer.length > 0) {
          let result;
          try {
            result = extractAVLPacket(buffer);
          } catch (parseErr) {
            logger.warn(`[Teltonika] Parse error from ${remoteAddr}: ${parseErr.message}`);
            buffer = Buffer.alloc(0); // discard bad data
            break;
          }

          if (!result) break; // incomplete packet, wait for more

          const { packet, consumed } = result;
          buffer = buffer.slice(consumed);

          // ACK immediately
          socket.write(buildACK(packet.numRecords));

          // Process each record in the packet
          for (const record of packet.records) {
            await handleRecord(socketId, record);
          }
        }
      } catch (err) {
        logger.error(`[Teltonika] Unhandled error from ${remoteAddr}: ${err.message}`);
      }
    });

    socket.on('close', async () => {
      const session = sessionManager.removeSession(socketId);
      if (session?.imei) {
        try {
          await deviceService.setDeviceOnline(session.imei, false);
        } catch (err) {
          logger.error(`[Teltonika] DB error on disconnect for ${session.imei}: ${err.message}`);
        }
        emit('device-offline', { imei: session.imei, timestamp: new Date() });
        logger.info(`[Teltonika] Device offline: IMEI ${session.imei}`);
      }
    });

    socket.on('error', (err) => {
      logger.error(`[Teltonika] Socket error [${socketId}]: ${err.message}`);
    });

    socket.on('timeout', () => {
      logger.warn(`[Teltonika] Socket timeout [${socketId}]`);
      socket.destroy();
    });
  });

  server.on('error', (err) => {
    logger.error(`[Teltonika] TCP server error: ${err.message}`);
  });

  return server;
}

// ---------------------------------------------------------------------------
// Record handler
// ---------------------------------------------------------------------------

async function handleRecord(socketId, record) {
  const session = sessionManager.getSessionBySocketId(socketId);
  if (!session?.imei) return;
  const imei = session.imei;

  const { longitude, latitude, altitude, angle, satellites, speed, ios, timestampMs } = record;

  // Skip invalid GPS fix (0,0 coordinates)
  if (latitude === 0 && longitude === 0) {
    logger.debug(`[Teltonika] Skipping zero-coord record for ${imei}`);
    return;
  }

  const { status, accOn } = detectState(ios, speed);

  const now = new Date();
  const recordAge = now - new Date(timestampMs); // milliseconds
  const STALE_THRESHOLD_MS = 5 * 60 * 1000;     // 5 minutes
  const isStale = recordAge > STALE_THRESHOLD_MS;

  logger.info(
    `[Teltonika] GPS: IMEI=${imei} speed=${speed} ` +
    `ign=${ios[AVL_ID_IGNITION] ?? '?'} ` +
    `mov=${ios[AVL_ID_MOVEMENT] ?? '?'} ` +
    `idle=${ios[AVL_ID_IDLING] ?? '?'} → ${status}` +
    (isStale ? ` [BUFFERED, age=${Math.round(recordAge / 1000)}s — skip live update]` : '')
  );

  // Read previous state BEFORE upsert so engine-event diff is valid
  const prevDevice = await deviceService.getDevice(imei).catch(() => null);

  try {
    // Always log to GPS history (powers the trip trail)
    await deviceService.logGPS(imei, {
      timestamp:    new Date(timestampMs),
      latitude,
      longitude,
      speed,
      course:       angle,
      satellites,
      accHigh:      accOn ?? false,
      isPositioned: true,
      rawPacket:    record.rawHex ?? '',
    });

    // Only update live position for fresh records — buffered dumps must not
    // overwrite the device's current displayed location.
    if (!isStale) {
      await deviceService.upsertDevice(imei, {
        online:     true,
        latitude,
        longitude,
        altitude,
        speed,
        course:     angle,
        satellites,
        status,
        accOn:      accOn ?? null,
        lastSeen:   now,
        lastGpsAt:  now,
      });
    }
  } catch (err) {
    logger.error(`[Teltonika] DB error on GPS for ${imei}: ${err.message}`);
  }

  // Handle engine state changes (only for fresh records)
  if (!isStale && prevDevice && prevDevice.acc_on !== accOn && accOn !== null) {
    const event = accOn ? 'on' : 'off';
    const engineEvent = await deviceService.logEngineEvent(imei, event).catch(() => null);
    if (engineEvent) emit('engine-event', { ...engineEvent, timestamp: now });
  }

  if (!isStale) {
    sessionManager.updateGPS(socketId, { status });

    emit('gps-update', {
      imei,
      timestamp:  now,
      latitude,
      longitude,
      speed,
      course:     angle,
      satellites,
      status,
      accOn:      accOn ?? null,
    });
  }
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

function startTeltonikaServer() {
  const server = createTeltonikaServer();
  const port   = config.tcpTeltonika?.port ?? 5001;
  server.listen(port, () => {
    logger.info(`[Teltonika] TCP server listening on port ${port}`);
  });
  return server;
}

module.exports = { startTeltonikaServer, setIO };
