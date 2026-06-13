ALTER TABLE devices ADD COLUMN IF NOT EXISTS engine_on_at  TIMESTAMPTZ;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS engine_off_at TIMESTAMPTZ;

-- Log every engine on/off event with last known location
CREATE TABLE IF NOT EXISTS engine_events (
  id            BIGSERIAL PRIMARY KEY,
  imei          VARCHAR(20) NOT NULL,
  event         VARCHAR(10) NOT NULL,  -- 'on' | 'off'
  latitude      DOUBLE PRECISION,
  longitude     DOUBLE PRECISION,
  occurred_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_engine_events_imei ON engine_events (imei, occurred_at DESC);
