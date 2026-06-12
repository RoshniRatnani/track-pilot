/**
 * TrackPilot - GPS Device Simulator
 *
 * Simulates a Concox GPS tracker sending valid V5 protocol packets.
 * Supports three scenarios: moving, idle, parked, and a demo cycle.
 *
 * Usage:
 *   node simulator.js                     # demo cycle (default)
 *   node simulator.js --scenario moving
 *   node simulator.js --scenario idle
 *   node simulator.js --imei 123456789012345 --host localhost --port 5000
 */

require('dotenv').config();
const net = require('net');
const { buildLoginPacket, buildHeartbeatPacket, buildGPSPacket } = require('./packet-builder');

// CLI args
const args = process.argv.slice(2);
const getArg = (name, def) => {
  const idx = args.indexOf(`--${name}`);
  return idx !== -1 ? args[idx + 1] : def;
};

const HOST = getArg('host', process.env.TCP_HOST || 'localhost');
const PORT = parseInt(getArg('port', process.env.TCP_PORT || '5000'), 10);
const IMEI = getArg('imei', process.env.IMEI || '123456789012345');
const SCENARIO = getArg('scenario', 'demo');

// Simulate a route in Mumbai (Bandra to Kurla)
const ROUTE = [
  { lat: 19.0596, lng: 72.8295 }, // Bandra
  { lat: 19.0550, lng: 72.8400 },
  { lat: 19.0490, lng: 72.8510 },
  { lat: 19.0440, lng: 72.8610 },
  { lat: 19.0390, lng: 72.8710 },
  { lat: 19.0350, lng: 72.8800 },
  { lat: 19.0300, lng: 72.8870 }, // Kurla
];

let serialCounter = 1;
let routeIndex = 0;
let connected = false;
let loginAcked = false;

function nextSerial() {
  return serialCounter++;
}

function log(msg) {
  const ts = new Date().toISOString().substring(11, 19);
  console.log(`[${ts}] [SIM] ${msg}`);
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function interpolate(a, b, t) {
  return { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t };
}

function bearing(a, b) {
  const dLng = b.lng - a.lng;
  const y = Math.sin(dLng) * Math.cos(b.lat);
  const x = Math.cos(a.lat) * Math.sin(b.lat) - Math.sin(a.lat) * Math.cos(b.lat) * Math.cos(dLng);
  const deg = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  return Math.round(deg);
}

async function runScenario(socket, scenario) {
  switch (scenario) {
    case 'moving':
      await simulateMoving(socket);
      break;
    case 'idle':
      await simulateIdle(socket);
      break;
    case 'parked':
      await simulateParked(socket);
      break;
    case 'demo':
    default:
      await runDemo(socket);
  }
}

async function simulateMoving(socket, cycles = 20) {
  log('Scenario: MOVING along Mumbai route');
  for (let i = 0; i < cycles; i++) {
    const from = ROUTE[routeIndex % ROUTE.length];
    const to = ROUTE[(routeIndex + 1) % ROUTE.length];
    const pos = interpolate(from, to, (i % 10) / 10);
    const course = bearing(from, to);
    const speed = 35 + Math.round(Math.random() * 25); // 35-60 km/h

    const packet = buildGPSPacket({
      lat: pos.lat,
      lon: pos.lng,
      speed,
      course,
      satellites: 8,
      serialNumber: nextSerial(),
    });
    socket.write(packet);
    log(`GPS → lat=${pos.lat.toFixed(5)} lon=${pos.lng.toFixed(5)} speed=${speed}km/h course=${course}°`);

    if ((i + 1) % 5 === 0) {
      socket.write(buildHeartbeatPacket(nextSerial()));
      log('Heartbeat sent');
    }

    await sleep(3000);
    if ((i + 1) % 10 === 0) routeIndex++;
  }
}

async function simulateIdle(socket, cycles = 10) {
  log('Scenario: IDLE at Bandra');
  const pos = ROUTE[0];
  for (let i = 0; i < cycles; i++) {
    const packet = buildGPSPacket({
      lat: pos.lat + (Math.random() - 0.5) * 0.0001,
      lon: pos.lng + (Math.random() - 0.5) * 0.0001,
      speed: 0,
      course: 45,
      satellites: 7,
      serialNumber: nextSerial(),
    });
    socket.write(packet);
    log(`GPS (idle) → lat=${pos.lat.toFixed(5)} lon=${pos.lng.toFixed(5)} speed=0`);

    socket.write(buildHeartbeatPacket(nextSerial()));
    log('Heartbeat sent');
    await sleep(5000);
  }
}

async function simulateParked(socket, cycles = 5) {
  log('Scenario: PARKED — no GPS, heartbeats only');
  const pos = ROUTE[2];
  // Send one GPS then only heartbeats
  socket.write(buildGPSPacket({
    lat: pos.lat, lon: pos.lng, speed: 0, course: 0, satellites: 6,
    serialNumber: nextSerial(),
  }));
  for (let i = 0; i < cycles; i++) {
    await sleep(10000);
    socket.write(buildHeartbeatPacket(nextSerial()));
    log('Heartbeat sent (parked)');
  }
}

async function runDemo(socket) {
  log('Scenario: DEMO — moving → idle → parked cycle');
  await simulateMoving(socket, 8);
  log('--- Transitioning to IDLE ---');
  await simulateIdle(socket, 4);
  log('--- Transitioning to PARKED ---');
  await simulateParked(socket, 3);
  log('Demo complete');
}

function connect() {
  const socket = new net.Socket();
  log(`Connecting to ${HOST}:${PORT} with IMEI ${IMEI}`);

  socket.connect(PORT, HOST, () => {
    connected = true;
    log('TCP connected');

    // Send login packet
    const loginPkt = buildLoginPacket(IMEI, nextSerial());
    socket.write(loginPkt);
    log(`Login sent (hex): ${loginPkt.toString('hex')}`);
  });

  socket.on('data', async (data) => {
    const hex = data.toString('hex');
    log(`← Server ACK: ${hex}`);

    // Check if this is login ACK (proto 0x01) and start scenario
    if (!loginAcked && data.length >= 9 && data[3] === 0x01) {
      loginAcked = true;
      log('Login acknowledged — starting scenario');
      await sleep(1000);
      try {
        await runScenario(socket, SCENARIO);
      } catch (err) {
        log(`Scenario error: ${err.message}`);
      }
      log('Disconnecting...');
      socket.destroy();
    }
  });

  socket.on('error', (err) => {
    log(`Connection error: ${err.message}`);
    connected = false;
  });

  socket.on('close', () => {
    log('Connection closed');
    connected = false;
  });

  return socket;
}

// Retry connection with backoff
async function main() {
  let retries = 0;
  while (true) {
    const socket = connect();
    await new Promise(resolve => socket.once('close', resolve));
    if (retries++ >= 5) {
      log('Max retries reached. Exiting.');
      process.exit(0);
    }
    const delay = Math.min(5000, 1000 * retries);
    log(`Reconnecting in ${delay}ms...`);
    await sleep(delay);
    loginAcked = false;
  }
}

main();
