const sessionManager = require('../../src/tcp/session-manager');

// Reset internal state between tests
function clearSessions() {
  const sessions = sessionManager.getAllSessions();
  sessions.forEach(s => sessionManager.removeSession(s.socketId));
}

describe('Session Manager', () => {
  beforeEach(clearSessions);
  afterEach(clearSessions);

  test('creates a session with correct initial state', () => {
    const s = sessionManager.createSession('sock-1', '192.168.1.1:5000');
    expect(s.socketId).toBe('sock-1');
    expect(s.remoteAddress).toBe('192.168.1.1:5000');
    expect(s.imei).toBeNull();
    expect(s.online).toBe(true);
  });

  test('can retrieve session by socket ID', () => {
    sessionManager.createSession('sock-2', '10.0.0.1:5000');
    expect(sessionManager.getSessionBySocketId('sock-2')).not.toBeNull();
    expect(sessionManager.getSessionBySocketId('sock-999')).toBeNull();
  });

  test('identifies session with IMEI', () => {
    sessionManager.createSession('sock-3', '10.0.0.2:5000');
    sessionManager.identifySession('sock-3', '999888777666555', 1);
    const s = sessionManager.getSessionByIMEI('999888777666555');
    expect(s).not.toBeNull();
    expect(s.imei).toBe('999888777666555');
  });

  test('updates heartbeat timestamp', () => {
    sessionManager.createSession('sock-4', '10.0.0.3:5000');
    const before = new Date();
    sessionManager.updateHeartbeat('sock-4');
    const s = sessionManager.getSessionBySocketId('sock-4');
    expect(s.lastHeartbeatAt).toBeInstanceOf(Date);
    expect(s.lastHeartbeatAt.getTime()).toBeGreaterThanOrEqual(before.getTime());
  });

  test('removes session by socket ID', () => {
    sessionManager.createSession('sock-5', '10.0.0.4:5000');
    sessionManager.identifySession('sock-5', '111222333444555', 1);
    sessionManager.removeSession('sock-5');
    expect(sessionManager.getSessionBySocketId('sock-5')).toBeNull();
    expect(sessionManager.getSessionByIMEI('111222333444555')).toBeNull();
  });

  test('handles reconnect with same IMEI', () => {
    sessionManager.createSession('old-sock', '10.0.0.5:5000');
    sessionManager.identifySession('old-sock', '555666777888999', 1);
    sessionManager.createSession('new-sock', '10.0.0.6:5000');
    sessionManager.identifySession('new-sock', '555666777888999', 1);
    // Old session should be gone, new one active
    expect(sessionManager.getSessionBySocketId('old-sock')).toBeNull();
    expect(sessionManager.getSessionByIMEI('555666777888999').socketId).toBe('new-sock');
  });

  test('returns list of connected IMEIs', () => {
    sessionManager.createSession('s1', '1.1.1.1:5000');
    sessionManager.createSession('s2', '2.2.2.2:5000');
    sessionManager.identifySession('s1', 'IMEI_A', 1);
    sessionManager.identifySession('s2', 'IMEI_B', 2);
    const imeis = sessionManager.getConnectedIMEIs();
    expect(imeis).toContain('IMEI_A');
    expect(imeis).toContain('IMEI_B');
  });
});
