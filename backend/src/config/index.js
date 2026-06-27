require('dotenv').config();

module.exports = {
  env: process.env.NODE_ENV || 'development',

  http: {
    port: parseInt(process.env.HTTP_PORT, 10) || 3000,
    corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  },

  tcp: {
    port: parseInt(process.env.TCP_PORT, 10) || 5000,
  },

  tcpTeltonika: {
    port: parseInt(process.env.TCP_TELTONIKA_PORT, 10) || 5001,
  },

  tcpJT808: {
    port: parseInt(process.env.TCP_JT808_PORT, 10) || 5013,
  },

  db: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT, 10) || 5432,
    database: process.env.DB_NAME || 'trackpilot',
    user: process.env.DB_USER || 'trackpilot',
    password: process.env.DB_PASSWORD || 'trackpilot123',
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
  },

  vehicleState: {
    movingSpeedThreshold: parseFloat(process.env.MOVING_SPEED_THRESHOLD) || 5,
    parkedTimeoutMinutes: parseInt(process.env.PARKED_TIMEOUT_MINUTES, 10) || 10,
  },
};
