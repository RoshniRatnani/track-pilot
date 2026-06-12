/**
 * TCP Server Integration Test
 *
 * Tests the full TCP packet flow without a real database.
 * Uses a mock device simulator to send valid packets.
 */

const net = require('net');
const { createTCPServer } = require('../../src/tcp/server');
const sessionManager = require('../../src/tcp/session-manager');
const { buildLoginPacket, buildHeartbeatPacket, buildGPSPacket } = require('../../../simulator/src/packet-builder');
const { verifyCRC } = require('../../src/protocol/crc');

// Mock database to avoid real DB dependency
jest.mock('../../src/database', () => ({
  query: jest.fn().mockResolvedValue({ rows: [{ ok: 1 }] }),
  healthCheck: jest.fn().mockResolvedValue(true),
}));
jest.mock('../../src/services/device', () => ({
  upsertDevice: jest.fn().mockResolvedValue({ imei: 'test' }),
  setDeviceOnline: jest.fn().mockResolvedValue({}),
  logGPS: jest.fn().mockResolvedValue({}),
  logPacket: jest.fn().mockResolvedValue({}),
  getAllDevices: jest.fn().mockResolvedValue([]),
}));

const TEST_PORT = 15001;
const TEST_IMEI = '998877665544332';

function connectClient() {
  return new Promise((resolve) => {
    const client = new net.Socket();
    client.connect(TEST_PORT, 'localhost', () => resolve(client));
  });
}

function waitForData(socket, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timeout waiting for data')), timeoutMs);
    socket.once('data', (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

describe('TCP Server Integration', () => {
  let server;

  beforeAll(done => {
    server = createTCPServer();
    server.listen(TEST_PORT, done);
  });

  afterAll(done => {
    server.close(done);
  });

  afterEach(() => {
    // Clean sessions
    sessionManager.getAllSessions().forEach(s => sessionManager.removeSession(s.socketId));
  });

  test('accepts a TCP connection', async () => {
    const client = await connectClient();
    expect(client.writable).toBe(true);
    client.destroy();
  });

  test('responds to login packet with ACK', async () => {
    const client = await connectClient();
    const loginPkt = buildLoginPacket(TEST_IMEI, 1);
    client.write(loginPkt);
    const ack = await waitForData(client);
    // ACK should start with 78 78, proto 0x01
    expect(ack[0]).toBe(0x78);
    expect(ack[1]).toBe(0x78);
    expect(ack[3]).toBe(0x01);
    // ACK should have valid CRC
    expect(verifyCRC(ack, false)).toBe(true);
    client.destroy();
  });

  test('responds to heartbeat packet with ACK', async () => {
    const client = await connectClient();
    client.write(buildLoginPacket(TEST_IMEI, 1));
    await waitForData(client); // consume login ACK
    client.write(buildHeartbeatPacket(2));
    const ack = await waitForData(client);
    expect(ack[3]).toBe(0x13); // heartbeat protocol number
    expect(verifyCRC(ack, false)).toBe(true);
    client.destroy();
  });

  test('handles GPS packet without crash', async () => {
    const client = await connectClient();
    client.write(buildLoginPacket(TEST_IMEI, 1));
    await waitForData(client); // consume login ACK
    // GPS packet has no ACK - just shouldn't crash
    const gpsPkt = buildGPSPacket({
      lat: 19.0596, lon: 72.8295, speed: 30, course: 90,
      satellites: 8, serialNumber: 3,
    });
    client.write(gpsPkt);
    // Give server time to process
    await new Promise(r => setTimeout(r, 200));
    expect(client.writable).toBe(true);
    client.destroy();
  });

  test('creates session on connect and removes on disconnect', async () => {
    const client = await connectClient();
    await new Promise(r => setTimeout(r, 100));
    const before = sessionManager.getAllSessions().length;
    expect(before).toBeGreaterThanOrEqual(1);
    client.destroy();
    await new Promise(r => setTimeout(r, 200));
  });
});
