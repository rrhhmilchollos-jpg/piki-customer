-- PIKI Delivery · Paso 3b · Support contacts and compensation coupons
-- Depends on 005_support_control.sql. Additive PostGIS-only migration.
BEGIN;
SET LOCAL lock_timeout = '10s';

ALTER TABLE delivery.rider_locations_live
  ADD COLUMN IF NOT EXISTS phone text;

CREATE TABLE IF NOT EXISTS delivery.coupons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  order_id text REFERENCES delivery.orders(id) ON DELETE SET NULL,
  customer_id text,
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','redeemed','expired','cancelled')),
  expires_at timestamptz NOT NULL,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  redeemed_at timestamptz
);
CREATE INDEX IF NOT EXISTS coupons_customer_status_idx ON delivery.coupons(customer_id, status, expires_at);
CREATE INDEX IF NOT EXISTS coupons_order_idx ON delivery.coupons(order_id, created_at DESC);

COMMIT;
