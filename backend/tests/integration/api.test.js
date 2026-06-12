/**
 * REST API Integration Tests
 */
const request = require('supertest');
const express = require('express');
const cors = require('cors');

// Mock DB and session manager
jest.mock('../../src/database', () => ({
  query: jest.fn().mockResolvedValue({ rows: [] }),
  healthCheck: jest.fn().mockResolvedValue(true),
}));
jest.mock('../../src/services/device', () => ({
  getAllDevices: jest.fn().mockResolvedValue([
    {
      id: 1, imei: '123456789012345', online: true,
      latitude: 19.05, longitude: 72.82,
      speed: 30, course: 90, satellites: 8,
      status: 'moving', last_seen: new Date().toISOString(),
    },
  ]),
  getDevice: jest.fn().mockImplementation(async (imei) => {
    if (imei === '123456789012345') {
      return { id: 1, imei, online: true, status: 'moving' };
    }
    return null;
  }),
  getDeviceHistory: jest.fn().mockResolvedValue([
    { id: 1, timestamp: new Date().toISOString(), latitude: 19.05, longitude: 72.82, speed: 30, course: 90, satellites: 8 },
  ]),
}));
jest.mock('../../src/tcp/session-manager', () => ({
  getConnectedIMEIs: jest.fn().mockReturnValue(['123456789012345']),
  getSessionByIMEI: jest.fn().mockReturnValue(null),
  getAllSessions: jest.fn().mockReturnValue([]),
}));

function buildApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use('/api/devices', require('../../src/api/routes/devices'));
  app.use('/api/health', require('../../src/api/routes/health'));
  return app;
}

describe('GET /api/health', () => {
  test('returns 200 with status ok', async () => {
    const res = await request(buildApp()).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('ok');
  });
});

describe('GET /api/devices', () => {
  test('returns list of devices', async () => {
    const res = await request(buildApp()).get('/api/devices');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data[0].imei).toBe('123456789012345');
  });
});

describe('GET /api/devices/:imei', () => {
  test('returns device for known IMEI', async () => {
    const res = await request(buildApp()).get('/api/devices/123456789012345');
    expect(res.status).toBe(200);
    expect(res.body.data.imei).toBe('123456789012345');
  });

  test('returns 404 for unknown IMEI', async () => {
    const res = await request(buildApp()).get('/api/devices/000000000000000');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});

describe('GET /api/devices/:imei/history', () => {
  test('returns GPS history array', async () => {
    const res = await request(buildApp()).get('/api/devices/123456789012345/history');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  test('respects limit query param', async () => {
    const res = await request(buildApp()).get('/api/devices/123456789012345/history?limit=10');
    expect(res.status).toBe(200);
    expect(res.body.limit).toBe(10);
  });
});
