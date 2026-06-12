-- TrackPilot Initial Schema

CREATE TABLE IF NOT EXISTS devices (
  id          SERIAL PRIMARY KEY,
  imei        VARCHAR(20) NOT NULL UNIQUE,
  online      BOOLEAN NOT NULL DEFAULT FALSE,
  last_seen   TIMESTAMPTZ,
  latitude    DOUBLE PRECISION,
  longitude   DOUBLE PRECISION,
  speed       REAL,
  course      INTEGER,
  satellites  INTEGER,
  status      VARCHAR(20) DEFAULT 'unknown',  -- moving | idle | parked | unknown
  model_code  INTEGER,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS gps_logs (
  id          BIGSERIAL PRIMARY KEY,
  imei        VARCHAR(20) NOT NULL,
  timestamp   TIMESTAMPTZ NOT NULL,
  latitude    DOUBLE PRECISION NOT NULL,
  longitude   DOUBLE PRECISION NOT NULL,
  speed       REAL,
  course      INTEGER,
  satellites  INTEGER,
  mileage     BIGINT,
  acc_high    BOOLEAN,
  is_positioned BOOLEAN,
  raw_packet  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS packet_logs (
  id          BIGSERIAL PRIMARY KEY,
  imei        VARCHAR(20),
  packet_type VARCHAR(30) NOT NULL,
  raw_hex     TEXT NOT NULL,
  parsed_data JSONB,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_gps_logs_imei_timestamp ON gps_logs (imei, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_packet_logs_imei ON packet_logs (imei);
CREATE INDEX IF NOT EXISTS idx_devices_imei ON devices (imei);

-- Auto-update updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_devices_updated_at ON devices;
CREATE TRIGGER set_devices_updated_at
  BEFORE UPDATE ON devices
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
