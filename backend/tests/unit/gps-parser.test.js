const { parse, parseCourseStatus } = require('../../src/protocol/packets/gps-location');
const { extractFrames, parseFrame } = require('../../src/protocol/parser');
const { buildGPSPacket } = require('../../../simulator/src/packet-builder');

describe('GPS Location Packet Parser', () => {
  test('parseCourseStatus extracts correct values from spec example', () => {
    // From spec: 0x15 0x4C → GPS positioned, North lat, East lon, course=332°
    const result = parseCourseStatus(0x15, 0x4c);
    expect(result.isPositioned).toBe(true);
    expect(result.isNorthLatitude).toBe(true);
    expect(result.isWestLongitude).toBe(false);
    expect(result.course).toBe(332);
  });

  test('parses a GPS packet built by the simulator', () => {
    const pkt = buildGPSPacket({
      lat: 19.0596,
      lon: 72.8295,
      speed: 45,
      course: 90,
      satellites: 8,
      serialNumber: 5,
    });
    const { frames } = extractFrames(pkt);
    expect(frames).toHaveLength(1);
    const parsed = parseFrame(frames[0]);
    expect(parsed.type).toBe('gps_location');
    expect(parsed.latitude).toBeCloseTo(19.0596, 2);
    expect(parsed.longitude).toBeCloseTo(72.8295, 2);
    expect(parsed.speed).toBe(45);
    expect(parsed.satellites).toBe(8);
    expect(parsed.serialNumber).toBe(5);
  });

  test('parses negative (west/south) coordinates correctly', () => {
    const pkt = buildGPSPacket({
      lat: -33.8688,   // Sydney (south latitude)
      lon: 151.2093,   // Sydney (east longitude)
      speed: 0,
      course: 0,
      satellites: 6,
      serialNumber: 1,
    });
    const { frames } = extractFrames(pkt);
    const parsed = parseFrame(frames[0]);
    expect(parsed.latitude).toBeCloseTo(-33.8688, 2);
    expect(parsed.longitude).toBeCloseTo(151.2093, 2);
  });

  test('GPS packet has a valid timestamp', () => {
    const pkt = buildGPSPacket({
      lat: 19.0596, lon: 72.8295, speed: 10, course: 0,
      satellites: 7, serialNumber: 1,
    });
    const { frames } = extractFrames(pkt);
    const parsed = parseFrame(frames[0]);
    expect(parsed.timestamp).toBeInstanceOf(Date);
    expect(parsed.timestamp.getTime()).toBeGreaterThan(0);
  });
});
