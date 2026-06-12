const { computeCRC, verifyCRC, buildCRC } = require('../../src/protocol/crc');

describe('CRC-ITU', () => {
  test('computeCRC produces known value for login ACK example from spec', () => {
    // From spec: 78 78 05 01 00 05 9F F8 0D 0A
    // CRC covers bytes from packet length (0x05) through serial number (0x00 0x05)
    const data = Buffer.from([0x05, 0x01, 0x00, 0x05]);
    const crc = computeCRC(data);
    expect(crc).toBe(0x9ff8);
  });

  test('verifyCRC validates a known good packet', () => {
    // Login ACK: 78 78 05 01 00 05 9F F8 0D 0A
    const packet = Buffer.from([0x78, 0x78, 0x05, 0x01, 0x00, 0x05, 0x9f, 0xf8, 0x0d, 0x0a]);
    expect(verifyCRC(packet, false)).toBe(true);
  });

  test('verifyCRC rejects a tampered packet', () => {
    const packet = Buffer.from([0x78, 0x78, 0x05, 0x01, 0x00, 0x05, 0x9f, 0xf8, 0x0d, 0x0a]);
    const tampered = Buffer.from(packet);
    tampered[5] = 0x06; // change serial
    expect(verifyCRC(tampered, false)).toBe(false);
  });

  test('buildCRC returns correct 2-byte buffer', () => {
    const data = Buffer.from([0x05, 0x01, 0x00, 0x05]);
    const crc = buildCRC(data);
    expect(crc).toBeInstanceOf(Buffer);
    expect(crc.length).toBe(2);
    expect(crc[0]).toBe(0x9f);
    expect(crc[1]).toBe(0xf8);
  });

  test('computeCRC validates heartbeat ACK from spec', () => {
    // Heartbeat ACK: 78 78 05 13 01 00 E1 A0 0D 0A
    const data = Buffer.from([0x05, 0x13, 0x01, 0x00]);
    const crc = computeCRC(data);
    expect(crc).toBe(0xe1a0);
  });
});
