const express = require('express');
const router = express.Router();
const deviceService = require('../../services/device');
const sessionManager = require('../../tcp/session-manager');

// GET /api/devices
router.get('/', async (req, res, next) => {
  try {
    const devices = await deviceService.getAllDevices();
    const connectedIMEIs = new Set(sessionManager.getConnectedIMEIs());
    const result = devices.map(d => ({
      ...d,
      online: connectedIMEIs.has(d.imei) || d.online,
    }));
    res.json({ success: true, data: result, count: result.length });
  } catch (err) {
    next(err);
  }
});

// GET /api/devices/pending  — must be before /:imei
router.get('/pending', async (req, res, next) => {
  try {
    const devices = await deviceService.getPendingDevices();
    const connectedIMEIs = new Set(sessionManager.getConnectedIMEIs());
    const result = devices.map(d => ({
      ...d,
      online: connectedIMEIs.has(d.imei) || d.online,
    }));
    res.json({ success: true, data: result, count: result.length });
  } catch (err) {
    next(err);
  }
});

// POST /api/devices/:imei/approve
router.post('/:imei/approve', async (req, res, next) => {
  try {
    const device = await deviceService.approveDevice(req.params.imei);
    if (!device) return res.status(404).json({ success: false, error: 'Device not found' });
    res.json({ success: true, data: device });
  } catch (err) {
    next(err);
  }
});

// GET /api/devices/:imei
router.get('/:imei', async (req, res, next) => {
  try {
    const device = await deviceService.getDevice(req.params.imei);
    if (!device) {
      return res.status(404).json({ success: false, error: 'Device not found' });
    }
    const session = sessionManager.getSessionByIMEI(req.params.imei);
    res.json({
      success: true,
      data: {
        ...device,
        sessionInfo: session
          ? {
              connectedAt: session.connectedAt,
              lastHeartbeatAt: session.lastHeartbeatAt,
              lastGPSAt: session.lastGPSAt,
            }
          : null,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/devices/:imei/history
router.get('/:imei/history', async (req, res, next) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 100, 1000);
    const offset = parseInt(req.query.offset) || 0;
    const history = await deviceService.getDeviceHistory(req.params.imei, limit, offset);
    res.json({ success: true, data: history, count: history.length, limit, offset });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
