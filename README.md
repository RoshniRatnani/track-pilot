# TrackPilot — GPS Tracking Platform

A production-grade GPS tracking backend built on the **Concox/Iconcox V5 Protocol**.  
Tracks vehicle location in real time, classifies vehicle state (moving / idle / parked), and displays live movement on a Google Maps dashboard.

---

## Table of Contents

1. [What This Project Does](#what-this-project-does)
2. [How GPS Devices Communicate](#how-gps-devices-communicate)
3. [How the Concox Protocol Works](#how-the-concox-protocol-works)
4. [Architecture Overview](#architecture-overview)
5. [Project Structure](#project-structure)
6. [How to Run Locally](#how-to-run-locally)
7. [How to Run with Docker](#how-to-run-with-docker)
8. [How to Run Tests](#how-to-run-tests)
9. [How to Simulate Devices](#how-to-simulate-devices)
10. [REST API Reference](#rest-api-reference)
11. [Real-time Events (Socket.IO)](#real-time-events-socketio)
12. [How to Connect Real Hardware](#how-to-connect-real-hardware)
13. [Vehicle State Logic](#vehicle-state-logic)
14. [Phase 2 / Phase 3 Roadmap](#roadmap)

---

## What This Project Does

TrackPilot receives live GPS data from physical GPS tracking devices over a raw TCP connection.  
It parses the binary protocol, stores location history in PostgreSQL, and streams updates to a React dashboard via Socket.IO.

**Data flow:**

```
GPS Device (Concox)
    ↓  TCP (port 5000)
TCP Server
    ↓
Protocol Parser (Concox V5)
    ↓
Device Session Manager
    ↓
PostgreSQL (devices, gps_logs, packet_logs)
    ↓
Socket.IO → React Dashboard → Google Maps
```

---

## How GPS Devices Communicate

GPS trackers like the Concox series:

1. Power on and acquire a GPS fix from satellites.
2. Connect to a remote server over **GPRS/4G using TCP/IP**.
3. Send a **Login Packet** first to identify themselves (contains IMEI).
4. Send **Heartbeat Packets** periodically to keep the connection alive.
5. Send **GPS Location Packets** on a configured time or distance interval.
6. Expect the server to **acknowledge** login and heartbeat packets within 5 seconds.  
   If no ACK is received within 5s, the device retries. After 3 failures, it reboots.

---

## How the Concox Protocol Works

All packets follow a binary frame format:

```
[START: 2 bytes] [LENGTH: 1 or 2 bytes] [PROTOCOL NUMBER: 1 byte]
[INFORMATION CONTENT: N bytes]
[SERIAL NUMBER: 2 bytes] [CRC-ITU: 2 bytes] [STOP: 0x0D 0x0A]
```

- **START**: `0x78 0x78` for 1-byte length packets, `0x79 0x79` for 2-byte length.
- **LENGTH**: Covers everything from Protocol Number through CRC.
- **CRC**: CRC-ITU algorithm covering from LENGTH byte through SERIAL NUMBER.
- **STOP**: Always `0x0D 0x0A` (CRLF).

**Supported packet types in Phase 1:**

| Protocol # | Type | Direction | ACK Required |
|---|---|---|---|
| `0x01` | Login | Device → Server | Yes |
| `0x13` | Heartbeat | Device → Server | Yes |
| `0x22` | GPS Location | Device → Server | No |

**GPS Location fields:**
- DateTime (6 bytes), Satellites, Latitude (÷ 1,800,000), Longitude (÷ 1,800,000)
- Speed (km/h), Course (0–360°), Status bits (positioned, north/south, east/west)
- Cell tower info (MCC, MNC, LAC, Cell ID), ACC state, Mileage

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────┐
│                   TrackPilot Backend                │
│                                                     │
│  ┌──────────┐    ┌─────────────────────────────┐   │
│  │ TCP      │    │     Protocol Parser          │   │
│  │ Server   │───▶│  - Frame extraction          │   │
│  │ :5000    │    │  - CRC-ITU validation        │   │
│  └──────────┘    │  - Packet dispatch           │   │
│                  └──────────┬────────────────────┘  │
│  ┌──────────┐               │                       │
│  │ Session  │◀──────────────┘                       │
│  │ Manager  │  (in-memory IMEI → socket map)        │
│  └──────────┘                                       │
│        │                                            │
│        ▼                                            │
│  ┌──────────────────────┐   ┌───────────────────┐  │
│  │   Device Service     │   │  Vehicle State    │  │
│  │  - upsertDevice()    │   │  - moving         │  │
│  │  - logGPS()          │   │  - idle           │  │
│  │  - logPacket()       │   │  - parked         │  │
│  └──────────┬───────────┘   └───────────────────┘  │
│             │                                       │
│             ▼                                       │
│  ┌──────────────────────┐   ┌───────────────────┐  │
│  │    PostgreSQL        │   │    Socket.IO       │  │
│  │  - devices           │   │  - gps-update      │  │
│  │  - gps_logs          │   │  - device-online   │  │
│  │  - packet_logs       │   │  - device-offline  │  │
│  └──────────────────────┘   └─────────┬─────────┘  │
│                                       │             │
│  ┌────────────────────────────────────▼──────────┐  │
│  │          Express REST API (:3000)             │  │
│  │  GET /api/devices                             │  │
│  │  GET /api/devices/:imei                       │  │
│  │  GET /api/devices/:imei/history               │  │
│  │  GET /api/health                              │  │
│  └───────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────┘
                          │
                          ▼
              ┌───────────────────────┐
              │  React Dashboard      │
              │  - Google Maps        │
              │  - Live markers       │
              │  - Device cards       │
              │  - Status badges      │
              └───────────────────────┘
```

---

## Project Structure

```
trackpilot/
├── backend/
│   ├── src/
│   │   ├── app.js                    # Entry point
│   │   ├── config/
│   │   │   ├── index.js              # All config from env vars
│   │   │   └── logger.js             # Winston logger
│   │   ├── protocol/
│   │   │   ├── crc.js                # CRC-ITU implementation
│   │   │   ├── parser.js             # Frame extractor + dispatcher
│   │   │   └── packets/
│   │   │       ├── login.js          # Login packet parser + ACK builder
│   │   │       ├── heartbeat.js      # Heartbeat parser + ACK builder
│   │   │       └── gps-location.js  # GPS packet parser
│   │   ├── tcp/
│   │   │   ├── server.js             # TCP server
│   │   │   └── session-manager.js   # In-memory device sessions
│   │   ├── database/
│   │   │   ├── index.js              # pg Pool wrapper
│   │   │   ├── migrate.js            # Migration runner
│   │   │   └── migrations/
│   │   │       └── 001_initial.sql
│   │   ├── api/routes/
│   │   │   ├── devices.js
│   │   │   └── health.js
│   │   ├── realtime/
│   │   │   └── socket.js             # Socket.IO setup
│   │   └── services/
│   │       ├── device.js             # DB operations
│   │       └── vehicle-state.js      # State detection logic
│   └── tests/
│       ├── unit/                     # CRC, parser, state, session tests
│       └── integration/              # TCP flow, API tests
│
├── frontend/
│   └── src/
│       ├── App.tsx                   # Main dashboard
│       ├── components/
│       │   ├── MapView.tsx           # Google Maps container
│       │   ├── DeviceCard.tsx        # Sidebar device card
│       │   ├── DeviceMarker.ts       # Map marker management
│       │   └── StatusBar.tsx         # Connection status
│       ├── hooks/
│       │   ├── useDevices.ts         # Socket.IO + API state
│       │   └── useGoogleMap.ts       # Map initialization
│       └── services/
│           ├── api.ts                # REST client
│           └── socket.ts             # Socket.IO client
│
├── simulator/
│   └── src/
│       ├── simulator.js              # Main simulator
│       ├── packet-builder.js         # Builds valid Concox packets
│       └── crc.js                    # CRC (standalone copy)
│
├── docker/
│   └── postgres/init.sql
├── docker-compose.yml
└── README.md
```

---

## How to Run Locally

### Prerequisites

- Node.js 20+
- PostgreSQL 14+ running locally
- A Google Maps API key (for the map UI)

### 1. Set up the database

```bash
psql -U postgres -c "CREATE USER trackpilot WITH PASSWORD 'trackpilot123';"
psql -U postgres -c "CREATE DATABASE trackpilot OWNER trackpilot;"
```

### 2. Configure the backend

```bash
cd backend
cp .env.example .env
# Edit .env if your DB credentials differ
```

### 3. Run database migrations

```bash
cd backend
npm install
npm run migrate
```

### 4. Start the backend

```bash
npm run dev
# HTTP API + Socket.IO: http://localhost:3000
# TCP server for devices: port 5000
```

### 5. Configure and start the frontend

```bash
cd frontend
cp .env.example .env
# Set VITE_GOOGLE_MAPS_API_KEY=your_key in .env
npm install
npm run dev
# Dashboard: http://localhost:5173
```

---

## How to Run with Docker

Everything is containerized. One command starts the full stack.

```bash
cd trackpilot

# Copy and edit env (add your Google Maps API key)
cp backend/.env.example backend/.env

# Start all services
VITE_GOOGLE_MAPS_API_KEY=your_key docker compose up --build

# Services:
#   Frontend dashboard: http://localhost:8080
#   Backend API:        http://localhost:3000/api
#   TCP port (devices): 5000
#   PostgreSQL:         localhost:5432
```

To stop:

```bash
docker compose down
```

To reset the database:

```bash
docker compose down -v
```

---

## How to Run Tests

```bash
cd backend

# All tests (unit + integration)
npm test

# Unit tests only
npm run test:unit

# Integration tests only
npm run test:integration
```

**Test coverage:**
- CRC-ITU validation against spec examples
- Frame extraction (single, multiple, partial, corrupted)
- Login/heartbeat ACK packet construction
- GPS packet parsing (coordinates, status bits, timestamps)
- Vehicle state detection (all state transitions)
- Session manager (create, identify, reconnect, remove)
- TCP server integration (login flow, heartbeat ACK, GPS handling)
- REST API endpoints

---

## How to Simulate Devices

The simulator connects to the TCP server and sends valid Concox V5 packets.

```bash
cd simulator
npm install

# Default: full demo cycle (moving → idle → parked)
npm start

# Only moving scenario
npm run moving

# Only idle
npm run idle

# Custom IMEI and server
node src/simulator.js --imei 123456789012345 --host localhost --port 5000 --scenario demo
```

**Scenarios:**
- `moving` — Simulates a vehicle driving along a Mumbai route (Bandra → Kurla) at 35–60 km/h
- `idle` — Vehicle parked with engine on, speed=0, heartbeats active
- `parked` — One GPS packet then only heartbeats; triggers parked state after timeout
- `demo` — Full cycle: 8 moving updates → 4 idle → 3 parked heartbeats

Open the dashboard at `http://localhost:5173` (or `http://localhost:8080` with Docker) to watch the marker move in real time.

---

## REST API Reference

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health` | Server health, DB status, active sessions |
| GET | `/api/devices` | All registered devices with current state |
| GET | `/api/devices/:imei` | Single device with session info |
| GET | `/api/devices/:imei/history?limit=100` | GPS history (latest first) |

**Example responses:**

```json
// GET /api/devices
{
  "success": true,
  "count": 1,
  "data": [{
    "imei": "123456789012345",
    "online": true,
    "latitude": 19.0596,
    "longitude": 72.8295,
    "speed": 45,
    "course": 90,
    "satellites": 8,
    "status": "moving",
    "last_seen": "2026-06-11T15:30:00.000Z"
  }]
}
```

---

## Real-time Events (Socket.IO)

Connect to `ws://localhost:3000` (or through the nginx proxy at `ws://localhost:8080`).

| Event | Direction | Payload |
|---|---|---|
| `initial-state` | Server → Client | `{ devices: Device[] }` |
| `gps-update` | Server → Client | `{ imei, latitude, longitude, speed, course, satellites, status, timestamp }` |
| `device-online` | Server → Client | `{ imei, timestamp }` |
| `device-offline` | Server → Client | `{ imei, timestamp }` |
| `subscribe-device` | Client → Server | `imei` string |

---

## How to Connect Real Hardware

When you have the physical Concox device:

1. **Configure the device APN and server address** via SMS command:
   ```
   APN,your_apn_name#
   ADMINIP,your_server_ip,5000#
   ```

2. **Open TCP port 5000** on your server firewall.

3. **Verify the device connects** by watching the backend logs:
   ```
   [INFO] Device connected: <ip>:<port>
   [INFO] Login: IMEI=<real_imei>, serial=1
   [INFO] Login ACK sent to <imei>
   ```

4. The device will automatically appear on the dashboard.

---

## Vehicle State Logic

| State | Condition |
|---|---|
| **Moving** | Speed > 5 km/h |
| **Idle** | Speed ≤ 5 km/h AND device online AND last moved < 10 minutes ago |
| **Parked** | Speed ≤ 5 km/h AND (device offline OR last moved ≥ 10 minutes ago) |
| **Unknown** | No GPS data received yet |

Thresholds are configurable via environment variables:

```env
MOVING_SPEED_THRESHOLD=5        # km/h
PARKED_TIMEOUT_MINUTES=10
```

---

## Roadmap

### Phase 2 (Architecture prepared, not implemented)

- Alarm Packet `0x26` — SOS, vibration, power cut, overspeed, geofence
- LBS Alarm `0x19` — Cell tower based positioning when GPS unavailable
- WIFI Packet `0x2C` — WiFi AP based positioning
- Information Packet `0x94` — Voltage, door status, ICCID, fuel sensor
- Online Commands `0x80` — Send SMS-equivalent commands to device
- Command Responses `0x21` / `0x15`

### Phase 3 (Enterprise features)

- Geofencing with polygon/circle zones and entry/exit alerts
- Trip detection and trip history reports
- Driver behaviour scoring (harsh braking, sharp turns)
- Alert engine with configurable rules
- Notification engine (email, SMS, push)
- Multi-tenant fleet dashboard
- Historical route replay
