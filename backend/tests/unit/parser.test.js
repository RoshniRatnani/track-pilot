const { extractFrames, parseFrame } = require('../../src/protocol/parser');
const loginPacket = require('../../src/protocol/packets/login');
const heartbeatPacket = require('../../src/protocol/packets/heartbeat');

// Valid login ACK from spec: 78 78 05 01 00 05 9F F8 0D 0A
// We use a proper constructed login packet to test parsing

function buildLoginPacket(imei, serial) {
  const { buildCRC } = require('../../src/protocol/crc');
  const paddedIMEI = imei.padStart(16, '0');
  const imeiBytes = Buffer.from(paddedIMEI, 'hex');
  const modelCode = Buffer.from([0x00, 0x01]);
  const tzLang = Buffer.from([0x03, 0x20]);
  const infoContent = Buffer.concat([imeiBytes, modelCode, tzLang]);
  const packetLength = 1 + infoContent.length + 2 + 2;
  const serialBuf = Buffer.alloc(2);
  serialBuf.writeUInt16BE(serial, 0);
  const body = Buffer.concat([Buffer.from([packetLength, 0x01]), infoContent, serialBuf]);
  const crc = buildCRC(body);
  return Buffer.concat([Buffer.from([0x78, 0x78]), body, crc, Buffer.from([0x0d, 0x0a])]);
}

describe('Protocol Parser - Frame Extraction', () => {
  test('extracts a single complete frame', () => {
    const pkt = buildLoginPacket('123456789012345', 1);
    const { frames, remaining } = extractFrames(pkt);
    expect(frames).toHaveLength(1);
    expect(remaining).toHaveLength(0);
  });

  test('handles incomplete frame gracefully', () => {
    const pkt = buildLoginPacket('123456789012345', 1);
    const incomplete = pkt.slice(0, pkt.length - 5);
    const { frames, remaining } = extractFrames(incomplete);
    expect(frames).toHaveLength(0);
    expect(remaining.length).toBeGreaterThan(0);
  });

  test('extracts two back-to-back frames', () => {
    const pkt1 = buildLoginPacket('123456789012345', 1);
    const pkt2 = buildLoginPacket('123456789012345', 2);
    const combined = Buffer.concat([pkt1, pkt2]);
    const { frames } = extractFrames(combined);
    expect(frames).toHaveLength(2);
  });

  test('rejects packet with bad CRC', () => {
    const pkt = buildLoginPacket('123456789012345', 1);
    const tampered = Buffer.from(pkt);
    tampered[tampered.length - 4] ^= 0xff; // flip CRC byte
    const { frames } = extractFrames(tampered);
    expect(frames).toHaveLength(0);
  });

  test('identifies protocol number correctly', () => {
    const pkt = buildLoginPacket('123456789012345', 1);
    const { frames } = extractFrames(pkt);
    expect(frames[0].protocolNumber).toBe(0x01);
  });

  test('extracts serial number correctly', () => {
    const pkt = buildLoginPacket('123456789012345', 42);
    const { frames } = extractFrames(pkt);
    expect(frames[0].serialNumber).toBe(42);
  });
});

describe('Protocol Parser - Packet Parsing', () => {
  test('parses login packet and extracts IMEI', () => {
    const pkt = buildLoginPacket('123456789012345', 1);
    const { frames } = extractFrames(pkt);
    const parsed = parseFrame(frames[0]);
    expect(parsed.type).toBe('login');
    expect(parsed.imei).toBe('123456789012345');
  });

  test('returns unknown type for unregistered protocol number', () => {
    const { buildCRC } = require('../../src/protocol/crc');
    const body = Buffer.from([0x05, 0xFF, 0x00, 0x01]);
    const crc = buildCRC(body);
    const pkt = Buffer.concat([Buffer.from([0x78, 0x78]), body, crc, Buffer.from([0x0d, 0x0a])]);
    const { frames } = extractFrames(pkt);
    expect(frames).toHaveLength(1);
    const parsed = parseFrame(frames[0]);
    expect(parsed.type).toBe('unknown');
  });
});

describe('Login Packet - ACK Builder', () => {
  test('builds correct login ACK packet', () => {
    const ack = loginPacket.buildAck(5);
    // Should be: 78 78 05 01 00 05 9F F8 0D 0A
    expect(ack.toString('hex')).toBe('7878050100059ff80d0a');
  });

  test('login ACK passes CRC verification', () => {
    const { verifyCRC } = require('../../src/protocol/crc');
    const ack = loginPacket.buildAck(5);
    expect(verifyCRC(ack, false)).toBe(true);
  });
});

describe('Heartbeat Packet - ACK Builder', () => {
  test('builds valid heartbeat ACK', () => {
    const ack = heartbeatPacket.buildAck(256);
    const { verifyCRC } = require('../../src/protocol/crc');
    expect(ack[0]).toBe(0x78);
    expect(ack[1]).toBe(0x78);
    expect(ack[3]).toBe(0x13);
    expect(verifyCRC(ack, false)).toBe(true);
  });
});
