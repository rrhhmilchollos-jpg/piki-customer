-- PIKI Delivery · Paso 2 · Backend Core support tables
-- Depends on 003_operational_core_xativa_corridor.sql.
-- This file is intentionally additive and does not alter MySQL/Drizzle.
BEGIN;
SET LOCAL lock_timeout = '10s';

CREATE TABLE IF NOT EXISTS delivery.merchants (
  id text PRIMARY KEY,
  name text NOT NULL,
  address jsonb NOT NULL DEFAULT '{}'::jsonb,
  location geography(Point, 4326),
  zone_id uuid REFERENCES delivery.zones(id) ON DELETE SET NULL,
  active boolean NOT NULL DEFAULT false,
  ordering_enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS merchants_location_gist ON delivery.merchants USING GIST (location);
CREATE INDEX IF NOT EXISTS merchants_zone_ordering_idx ON delivery.merchants (zone_id, active, ordering_enabled);

ALTER TABLE delivery.orders
  ADD COLUMN IF NOT EXISTS dispatch_attempt smallint NOT NULL DEFAULT 0
  CHECK (dispatch_attempt BETWEEN 0 AND 3);
CREATE INDEX IF NOT EXISTS orders_dispatch_attempt_idx ON delivery.orders (status, dispatch_attempt, updated_at);

COMMENT ON COLUMN delivery.delivery_rates.config IS
  'Runtime JSON config. Optional free_delivery_promotion: {enabled, code, minimum_subtotal_cents}. Changes are data-only.';

COMMIT;
