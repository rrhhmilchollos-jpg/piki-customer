-- PIKI Delivery · Paso 3 · Support control audit and human commands
-- Depends on 004_backend_core.sql. No MySQL/Drizzle writes.
BEGIN;
SET LOCAL lock_timeout = '10s';

CREATE TABLE IF NOT EXISTS delivery.support_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id text NOT NULL,
  action text NOT NULL,
  order_id text REFERENCES delivery.orders(id) ON DELETE SET NULL,
  ticket_id uuid REFERENCES delivery.support_tickets(id) ON DELETE SET NULL,
  zone_id uuid REFERENCES delivery.zones(id) ON DELETE SET NULL,
  notes text,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS support_audit_log_created_idx ON delivery.support_audit_log(created_at DESC);
CREATE INDEX IF NOT EXISTS support_audit_log_order_idx ON delivery.support_audit_log(order_id, created_at DESC);

CREATE TABLE IF NOT EXISTS delivery.support_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id text NOT NULL,
  order_id text NOT NULL REFERENCES delivery.orders(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action IN ('refund','coupon')),
  amount_cents integer CHECK (amount_cents IS NULL OR amount_cents >= 0),
  coupon_code text,
  notes text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','completed','failed','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);
CREATE INDEX IF NOT EXISTS support_actions_queue_idx ON delivery.support_actions(status, created_at);

COMMIT;
