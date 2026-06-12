/**
 * Device Session Manager
 *
 * Maintains in-memory state for connected devices.
 * Keyed by socket ID (assigned on connect), then by IMEI once identified.
 */

const logger = require('../config/logger');

// Map of socketId → session
const sessionsBySocketId = new Map();
// Map of imei → session (once identified)
const sessionsByIMEI = new Map();

function createSession(socketId, remoteAddress) {
  const session = {
    socketId,
    remoteAddress,
    imei: null,
    modelCode: null,
    connectedAt: new Date(),
    lastHeartbeatAt: null,
    lastGPSAt: null,
    lastMovingAt: null,
    serialCounter: 0,
    status: 'unknown',
    online: true,
  };
  sessionsBySocketId.set(socketId, session);
  logger.info(`Session created: ${socketId} from ${remoteAddress}`);
  return session;
}

function identifySession(socketId, imei, modelCode) {
  const session = sessionsBySocketId.get(socketId);
  if (!session) return null;

  // If IMEI already connected from another socket, clean up old session
  const existing = sessionsByIMEI.get(imei);
  if (existing && existing.socketId !== socketId) {
    logger.warn(`IMEI ${imei} reconnecting, dropping old session ${existing.socketId}`);
    sessionsBySocketId.delete(existing.socketId);
  }

  session.imei = imei;
  session.modelCode = modelCode;
  sessionsByIMEI.set(imei, session);
  logger.info(`Session identified: ${socketId} → IMEI ${imei}`);
  return session;
}

function getSessionBySocketId(socketId) {
  return sessionsBySocketId.get(socketId) || null;
}

function getSessionByIMEI(imei) {
  return sessionsByIMEI.get(imei) || null;
}

function updateHeartbeat(socketId) {
  const session = sessionsBySocketId.get(socketId);
  if (session) session.lastHeartbeatAt = new Date();
}

function updateGPS(socketId, speed) {
  const session = sessionsBySocketId.get(socketId);
  if (!session) return;
  session.lastGPSAt = new Date();
  if (speed > 0) session.lastMovingAt = new Date();
}

function removeSession(socketId) {
  const session = sessionsBySocketId.get(socketId);
  if (!session) return null;
  sessionsBySocketId.delete(socketId);
  if (session.imei) {
    sessionsByIMEI.delete(session.imei);
    logger.info(`Session removed: IMEI ${session.imei} (socket ${socketId})`);
  } else {
    logger.info(`Session removed: unidentified socket ${socketId}`);
  }
  return session;
}

function getAllSessions() {
  return Array.from(sessionsBySocketId.values());
}

function getConnectedIMEIs() {
  return Array.from(sessionsByIMEI.keys());
}

module.exports = {
  createSession,
  identifySession,
  getSessionBySocketId,
  getSessionByIMEI,
  updateHeartbeat,
  updateGPS,
  removeSession,
  getAllSessions,
  getConnectedIMEIs,
};
