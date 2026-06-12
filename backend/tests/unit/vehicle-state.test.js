const { detectState } = require('../../src/services/vehicle-state');

describe('Vehicle State Detection', () => {
  const now = new Date();
  const recentlyMoving = new Date(Date.now() - 2 * 60 * 1000); // 2 min ago
  const longAgoMoving = new Date(Date.now() - 20 * 60 * 1000); // 20 min ago

  describe('Moving state', () => {
    test('returns moving when speed > threshold (5 km/h)', () => {
      expect(detectState(10, null, true)).toBe('moving');
    });

    test('returns moving at exactly 5.1 km/h', () => {
      expect(detectState(5.1, null, true)).toBe('moving');
    });

    test('returns moving even if not recently moved before', () => {
      expect(detectState(60, null, true)).toBe('moving');
    });
  });

  describe('Idle state', () => {
    test('returns idle when speed=0 and device online and was moving recently', () => {
      expect(detectState(0, recentlyMoving, true)).toBe('idle');
    });

    test('returns idle when speed=2 and device online', () => {
      expect(detectState(2, recentlyMoving, true)).toBe('idle');
    });

    test('returns idle when lastMovingAt is null but device online', () => {
      expect(detectState(0, null, true)).toBe('idle');
    });
  });

  describe('Parked state', () => {
    test('returns parked when offline', () => {
      expect(detectState(0, recentlyMoving, false)).toBe('parked');
    });

    test('returns parked when speed=0 and not moved for 20 minutes (> 10 min threshold)', () => {
      expect(detectState(0, longAgoMoving, true)).toBe('parked');
    });

    test('returns parked when speed is 0, online but moved 15 min ago', () => {
      const fifteenMinAgo = new Date(Date.now() - 15 * 60 * 1000);
      expect(detectState(0, fifteenMinAgo, true)).toBe('parked');
    });
  });

  describe('Unknown state', () => {
    test('returns unknown when speed is null', () => {
      expect(detectState(null, null, true)).toBe('unknown');
    });

    test('returns unknown when speed is undefined', () => {
      expect(detectState(undefined, null, true)).toBe('unknown');
    });
  });

  describe('Edge cases', () => {
    test('speed exactly at threshold (5) is not moving', () => {
      expect(detectState(5, recentlyMoving, true)).toBe('idle');
    });

    test('speed of 0 with offline device is parked regardless of lastMovingAt', () => {
      expect(detectState(0, recentlyMoving, false)).toBe('parked');
    });
  });
});
