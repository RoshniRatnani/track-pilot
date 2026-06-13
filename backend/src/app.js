require('dotenv').config();
const http = require('http');
const express = require('express');
const cors = require('cors');
const config = require('./config');
const logger = require('./config/logger');
const { initSocketIO } = require('./realtime/socket');
const { startTCPServer, setIO } = require('./tcp/server');
const { startIdleChecker } = require('./services/idle-checker');
const deviceRoutes = require('./api/routes/devices');
const healthRoutes = require('./api/routes/health');

async function bootstrap() {
  const app = express();

  app.use(cors({ origin: config.http.corsOrigin }));
  app.use(express.json());

  // Routes
  app.use('/api/devices', deviceRoutes);
  app.use('/api/health', healthRoutes);

  // 404 handler
  app.use((req, res) => {
    res.status(404).json({ success: false, error: 'Not found' });
  });

  // Error handler
  app.use((err, req, res, next) => {
    logger.error(`API error: ${err.message}`);
    res.status(500).json({ success: false, error: err.message });
  });

  // HTTP server (shared with Socket.IO)
  const httpServer = http.createServer(app);

  // Socket.IO
  const io = initSocketIO(httpServer);
  setIO(io);
  startIdleChecker(io);

  httpServer.listen(config.http.port, () => {
    logger.info(`HTTP/Socket.IO server listening on port ${config.http.port}`);
  });

  // TCP server
  startTCPServer();

  logger.info('TrackPilot backend started');
  logger.info(`  HTTP API  : http://localhost:${config.http.port}/api`);
  logger.info(`  TCP server: port ${config.tcp.port}`);
}

bootstrap().catch(err => {
  logger.error('Fatal startup error:', err);
  process.exit(1);
});
