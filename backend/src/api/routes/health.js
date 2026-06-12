const express = require('express');
const router = express.Router();
const { healthCheck } = require('../../database');
const sessionManager = require('../../tcp/session-manager');

router.get('/', async (req, res) => {
  try {
    const dbOk = await healthCheck();
    const sessions = sessionManager.getAllSessions();
    res.json({
      success: true,
      status: 'ok',
      uptime: process.uptime(),
      timestamp: new Date(),
      database: dbOk ? 'ok' : 'error',
      activeSessions: sessions.length,
      connectedDevices: sessionManager.getConnectedIMEIs().length,
    });
  } catch (err) {
    res.status(503).json({
      success: false,
      status: 'degraded',
      error: err.message,
    });
  }
});

module.exports = router;
