const { Server } = require('socket.io');
const logger = require('../config/logger');
const config = require('../config');
const deviceService = require('../services/device');
const sessionManager = require('../tcp/session-manager');

function initSocketIO(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: config.http.corsOrigin,
      methods: ['GET', 'POST'],
    },
  });

  io.on('connection', async (socket) => {
    logger.info(`Dashboard client connected: ${socket.id}`);

    // Send current state of all approved + pending devices on connect
    try {
      const [devices, pendingDevices] = await Promise.all([
        deviceService.getAllDevices(),
        deviceService.getPendingDevices(),
      ]);
      socket.emit('initial-state', { devices, pendingDevices });
    } catch (err) {
      logger.error(`Failed to send initial state: ${err.message}`);
    }

    socket.on('subscribe-device', (imei) => {
      socket.join(`device:${imei}`);
      logger.debug(`Client ${socket.id} subscribed to device ${imei}`);
    });

    socket.on('unsubscribe-device', (imei) => {
      socket.leave(`device:${imei}`);
    });

    socket.on('disconnect', () => {
      logger.info(`Dashboard client disconnected: ${socket.id}`);
    });
  });

  return io;
}

module.exports = { initSocketIO };
