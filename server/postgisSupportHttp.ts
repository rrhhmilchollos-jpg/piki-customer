import type { Express, Request, Response } from "express";
import type { Pool } from "pg";
import { sdk } from "./_core/sdk";
import { ENV } from "./_core/env";

const ZONES = new Set(["ALL", "COSTERA-CORREDOR", "ALGEMESI"]);
type SupportRole = "agent_live_ops" | "supervisor_admin" | "admin";
type Actor = { openId: string; role?: string; email?: string | null };
const ROOT_OWNER_EMAIL = "rrhh.milchollos@gmail.com";

export function supportRoleOf(actor: Actor): SupportRole | null {
  const role = String(actor.role ?? "");
  return role === "agent_live_ops" || role === "supervisor_admin" || role === "admin" ? role : null;
}
export function supportZoneFilter(value: unknown) {
  const zone = typeof value === "string" ? value.toUpperCase() : "ALL";
  return ZONES.has(zone) ? zone : null;
}
export function supportCanPerform(role: string | null | undefined, minimum: "agent_live_ops" | "supervisor_admin", email?: string | null) {
  const isRootOwner = String(email ?? "").trim().toLowerCase() === ROOT_OWNER_EMAIL || (ENV.ownerEmail !== "" && String(email ?? "").trim().toLowerCase() === ENV.ownerEmail);
  return minimum === "agent_live_ops"
    ? role === "agent_live_ops" || role === "supervisor_admin" || isRootOwner
    : role === "supervisor_admin" || isRootOwner;
}
export function supportTicketPriority(severity: string) {
  return severity === "red" ? 0 : severity === "yellow" ? 1 : 2;
}
function jsonValue(value: unknown) { return typeof value === "string" ? (() => { try { return JSON.parse(value); } catch { return {}; } })() : value ?? {}; }
function sendError(response: Response, status: number, error: string) { response.status(status).json({ error }); }
async function authenticate(request: Request, response: Response, minimum: "agent_live_ops" | "supervisor_admin") {
  let actor: Actor;
  try { actor = await sdk.authenticateRequest(request) as Actor; } catch { sendError(response, 401, "AUTHENTICATION_REQUIRED"); return null; }
  const role = supportRoleOf(actor);
  const allowed = supportCanPerform(role, minimum, actor.email);
  if (!allowed) { sendError(response, 403, "SUPPORT_ROLE_REQUIRED"); return null; }
  return { actor, role: role! };
}
function whereZone(zone: string, alias = "z") { return zone === "ALL" ? { sql: "", params: [] as string[] } : { sql: ` AND ${alias}.code = $1`, params: [zone] }; }

export function registerPostgisSupportRoutes(app: Express, pool: Pool | null) {
  const unavailable = (_request: Request, response: Response) => sendError(response, 503, "PIKI_POSTGIS_NOT_CONFIGURED");
  if (!pool) {
    app.get("/api/v1/support/overview", unavailable);
    app.get("/api/v1/support/events", unavailable);
    ["reassign", "resolve", "cancel", "refund", "coupon", "zone"].forEach((action) => app.post(`/api/v1/support/${action}`, unavailable));
    return;
  }

  app.get("/api/v1/support/overview", async (request, response) => {
    const auth = await authenticate(request, response, "agent_live_ops"); if (!auth) return;
    const selected = supportZoneFilter(request.query.zone); if (!selected) return sendError(response, 400, "INVALID_ZONE");
    const filter = whereZone(selected);
    try {
      const [zones, tickets, orders, riders, merchants] = await Promise.all([
        pool.query(`SELECT z.id, z.code, z.name, z.status, z.mode, ST_AsGeoJSON(z.geom)::json AS geometry,
                           r.config->'free_delivery_promotion' AS promotion
                      FROM delivery.zones z LEFT JOIN LATERAL (SELECT config FROM delivery.delivery_rates WHERE zone_id=z.id AND active=true LIMIT 1) r ON true
                     WHERE z.code IN ('COSTERA-CORREDOR','ALGEMESI') ORDER BY z.operational_priority`, []),
        pool.query(`SELECT t.id, t.order_id AS "orderId", t.zone_id AS "zoneId", z.code AS "zoneCode", t.severity, t.category, t.status, t.title, t.detail, t.created_at AS "createdAt", o.status AS "orderStatus", o.external_order_code AS "orderCode"
                      FROM delivery.support_tickets t LEFT JOIN delivery.zones z ON z.id=t.zone_id LEFT JOIN delivery.orders o ON o.id=t.order_id
                     WHERE t.status IN ('open','in_progress') ${filter.sql} ORDER BY CASE t.severity WHEN 'red' THEN 0 WHEN 'yellow' THEN 1 ELSE 2 END, t.created_at ASC`, filter.params),
        pool.query(`SELECT o.id, o.external_order_code AS "orderCode", o.merchant_id AS "merchantId", o.customer_id AS "customerId", o.status, o.delivery_address AS address, o.delivery_address->>'phone' AS "customerPhone", o.assigned_rider_id AS "riderId", o.zone_id AS "zoneId", z.code AS "zoneCode", o.delivery_fee_cents AS "deliveryFeeCents", o.created_at AS "createdAt", o.updated_at AS "updatedAt", ST_X(o.pickup_location::geometry) AS "pickupLongitude", ST_Y(o.pickup_location::geometry) AS "pickupLatitude", ST_X(o.dropoff_location::geometry) AS "dropoffLongitude", ST_Y(o.dropoff_location::geometry) AS "dropoffLatitude"
                      FROM delivery.orders o LEFT JOIN delivery.zones z ON z.id=o.zone_id
                     WHERE o.status NOT IN ('delivered','cancelled') ${filter.sql} ORDER BY o.updated_at DESC LIMIT 200`, filter.params),
        pool.query(`SELECT r.rider_id AS id, r.phone, r.availability, r.vehicle, r.battery_percent AS "batteryPercent", r.location_recorded_at AS "locationRecordedAt", r.received_at AS "receivedAt", r.zone_id AS "zoneId", z.code AS "zoneCode", ST_X(r.location::geometry) AS longitude, ST_Y(r.location::geometry) AS latitude
                      FROM delivery.rider_locations_live r LEFT JOIN delivery.zones z ON z.id=r.zone_id
                     WHERE r.availability <> 'offline' ${filter.sql} ORDER BY r.received_at DESC`, filter.params),
        pool.query(`SELECT m.id, m.name, m.address, m.address->>'phone' AS phone, m.zone_id AS "zoneId", z.code AS "zoneCode", m.active, m.ordering_enabled AS "orderingEnabled", ST_X(m.location::geometry) AS longitude, ST_Y(m.location::geometry) AS latitude
                      FROM delivery.merchants m LEFT JOIN delivery.zones z ON z.id=m.zone_id
                     WHERE m.active=true ${filter.sql} ORDER BY m.name`, filter.params),
      ]);
      response.json({ generatedAt: new Date().toISOString(), selectedZone: selected, zones: zones.rows, tickets: tickets.rows.map((row) => ({ ...row, detail: jsonValue(row.detail) })), orders: orders.rows.map((row) => ({ ...row, address: jsonValue(row.address) })), riders: riders.rows, merchants: merchants.rows });
    } catch (error) { console.error("[Support] overview failed", error); sendError(response, 503, "POSTGIS_UNAVAILABLE"); }
  });

  app.get("/api/v1/support/events", async (request, response) => {
    const auth = await authenticate(request, response, "agent_live_ops"); if (!auth) return;
    const selected = supportZoneFilter(request.query.zone); if (!selected) return sendError(response, 400, "INVALID_ZONE");
    response.status(200).set({ "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" });
    response.flushHeaders();
    response.write(`event: ready\ndata: ${JSON.stringify({ selectedZone: selected })}\n\n`);
    const send = async () => {
      try {
        const filter = whereZone(selected);
        const result = await pool.query(`SELECT count(*) FILTER (WHERE t.severity='red')::int AS red, count(*) FILTER (WHERE t.severity='yellow')::int AS yellow, max(t.created_at) AS "latestTicketAt" FROM delivery.support_tickets t LEFT JOIN delivery.zones z ON z.id=t.zone_id WHERE t.status IN ('open','in_progress') ${filter.sql}`, filter.params);
        response.write(`event: support.snapshot\ndata: ${JSON.stringify({ ...result.rows[0], at: new Date().toISOString() })}\n\n`);
      } catch { /* The next poll or reconnect remains the safe fallback. */ }
    };
    void send();
    const timer = setInterval(() => void send(), 3_000);
    const close = () => clearInterval(timer);
    request.on("close", close); response.on("close", close);
  });

  app.post("/api/v1/support/reassign", async (request, response) => {
    const auth = await authenticate(request, response, "agent_live_ops"); if (!auth) return;
    const orderId = typeof request.body?.orderId === "string" ? request.body.orderId : "";
    const riderId = typeof request.body?.riderId === "string" ? request.body.riderId : null;
    if (!orderId) return sendError(response, 400, "ORDER_ID_REQUIRED");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      if (riderId) {
        const rider = await client.query(`SELECT rider_id FROM delivery.rider_locations_live WHERE rider_id=$1 AND availability='available' AND received_at >= now()-interval '90 seconds'`, [riderId]);
        if (!rider.rowCount) { await client.query("ROLLBACK"); return sendError(response, 422, "RIDER_NOT_AVAILABLE"); }
        await client.query(`UPDATE delivery.orders SET assigned_rider_id=$2, status='rider_assigned', assignment_version=assignment_version+1, dispatch_attempt=0, updated_at=now() WHERE id=$1 AND status NOT IN ('delivered','cancelled')`, [orderId, riderId]);
        await client.query(`UPDATE delivery.order_offers SET status='cancelled', responded_at=now() WHERE order_id=$1 AND status='pending'`, [orderId]);
      } else {
        await client.query(`UPDATE delivery.orders SET assigned_rider_id=NULL, status='ready_for_dispatch', assignment_version=assignment_version+1, dispatch_attempt=0, updated_at=now() WHERE id=$1 AND status NOT IN ('delivered','cancelled')`, [orderId]);
      }
      await client.query(`INSERT INTO delivery.support_audit_log(actor_id, action, order_id, notes, detail) VALUES ($1,$2,$3,$4,$5)`, [auth.actor.openId, riderId ? "reassign_rider" : "reset_auto_dispatch", orderId, request.body?.notes ?? null, JSON.stringify({ riderId })]);
      await client.query("COMMIT"); response.json({ ok: true, orderId, riderId, mode: riderId ? "manual" : "auto_dispatch_reset" });
    } catch (error) { await client.query("ROLLBACK"); console.error("[Support] reassign failed", error); sendError(response, 503, "POSTGIS_UNAVAILABLE"); } finally { client.release(); }
  });

  app.post("/api/v1/support/resolve", async (request, response) => {
    const auth = await authenticate(request, response, "agent_live_ops"); if (!auth) return;
    const ticketId = typeof request.body?.ticketId === "string" ? request.body.ticketId : "";
    if (!ticketId) return sendError(response, 400, "TICKET_ID_REQUIRED");
    try {
      const updated = await pool.query(`UPDATE delivery.support_tickets SET status='resolved', resolved_at=now() WHERE id=$1 AND status IN ('open','in_progress') RETURNING id`, [ticketId]);
      if (!updated.rowCount) return sendError(response, 404, "TICKET_NOT_FOUND");
      await pool.query(`INSERT INTO delivery.support_audit_log(actor_id, action, ticket_id, notes) VALUES ($1,'resolve_ticket',$2,$3)`, [auth.actor.openId, ticketId, request.body?.notes ?? null]);
      response.json({ ok: true, ticketId });
    } catch (error) { console.error("[Support] resolve failed", error); sendError(response, 503, "POSTGIS_UNAVAILABLE"); }
  });

  app.post("/api/v1/support/cancel", async (request, response) => {
    const auth = await authenticate(request, response, "supervisor_admin"); if (!auth) return;
    const orderId = typeof request.body?.orderId === "string" ? request.body.orderId : "";
    if (!orderId) return sendError(response, 400, "ORDER_ID_REQUIRED");
    const reason = typeof request.body?.notes === "string" && request.body.notes.trim() ? request.body.notes.trim().slice(0, 500) : "Cancelación operativa de Support";
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const result = await client.query(`UPDATE delivery.orders SET status='cancelled', updated_at=now() WHERE id=$1 AND status NOT IN ('delivered','cancelled') RETURNING id`, [orderId]);
      if (!result.rowCount) { await client.query("ROLLBACK"); return sendError(response, 404, "ORDER_NOT_ACTIVE"); }
      await client.query(`INSERT INTO delivery.support_audit_log(actor_id, action, order_id, notes, detail) VALUES ($1,'cancel_order',$2,$3,$4)`, [auth.actor.openId, orderId, reason, JSON.stringify({ reason })]);
      await client.query("COMMIT");
      response.json({ ok: true, orderId });
    } catch (error) { await client.query("ROLLBACK"); console.error("[Support] cancel failed", error); sendError(response, 503, "POSTGIS_UNAVAILABLE"); } finally { client.release(); }
  });

  app.post("/api/v1/support/refund", async (request, response) => handleSupportAction(pool, request, response, "refund", authenticate, "supervisor_admin"));
  app.post("/api/v1/support/coupon", async (request, response) => handleCoupon(pool, request, response));

  app.post("/api/v1/support/zone", async (request, response) => {
    const auth = await authenticate(request, response, "supervisor_admin"); if (!auth) return;
    const code = typeof request.body?.code === "string" ? request.body.code.toUpperCase() : "";
    if (code !== "COSTERA-CORREDOR" && code !== "ALGEMESI") return sendError(response, 400, "INVALID_ZONE");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      if (request.body?.status !== undefined) {
        if (request.body.status !== "active" && request.body.status !== "paused") { await client.query("ROLLBACK"); return sendError(response, 400, "INVALID_ZONE_STATUS"); }
        await client.query(`UPDATE delivery.zones SET status=$2, updated_at=now() WHERE code=$1`, [code, request.body.status]);
      }
      if (typeof request.body?.promotionEnabled === "boolean") {
        await client.query(`UPDATE delivery.delivery_rates r SET config=jsonb_set(r.config,'{free_delivery_promotion,enabled}',$2::jsonb,true) FROM delivery.zones z WHERE z.code=$1 AND r.zone_id=z.id AND r.active=true`, [code, JSON.stringify(request.body.promotionEnabled)]);
      }
      await client.query(`INSERT INTO delivery.support_audit_log(actor_id, action, zone_id, notes, detail) SELECT $2,'zone_control',id,$3,$4 FROM delivery.zones WHERE code=$1`, [code, auth.actor.openId, request.body?.notes ?? null, JSON.stringify({ status: request.body?.status, promotionEnabled: request.body?.promotionEnabled })]);
      await client.query("COMMIT"); response.json({ ok: true, code });
    } catch (error) { await client.query("ROLLBACK"); console.error("[Support] zone control failed", error); sendError(response, 503, "POSTGIS_UNAVAILABLE"); } finally { client.release(); }
  });
}

async function handleSupportAction(pool: Pool, request: Request, response: Response, action: "refund" | "coupon", authenticateFn: typeof authenticate, minimum: "supervisor_admin") {
  const auth = await authenticateFn(request, response, minimum); if (!auth) return;
  const orderId = typeof request.body?.orderId === "string" ? request.body.orderId : "";
  if (!orderId) return sendError(response, 400, "ORDER_ID_REQUIRED");
  const amountCents = request.body?.amountCents;
  if (amountCents !== undefined && (!Number.isInteger(amountCents) || amountCents < 0)) return sendError(response, 400, "INVALID_AMOUNT_CENTS");
  try {
    const result = await pool.query(`INSERT INTO delivery.support_actions(actor_id, order_id, action, amount_cents, coupon_code, notes) SELECT $1,id,$2,$3,$4,$5 FROM delivery.orders WHERE id=$6 AND status <> 'delivered' RETURNING id, status`, [auth.actor.openId, action, amountCents ?? null, typeof request.body?.couponCode === "string" ? request.body.couponCode.slice(0, 80) : null, request.body?.notes ?? null, orderId]);
    if (!result.rowCount) return sendError(response, 404, "ORDER_NOT_FOUND");
    await pool.query(`INSERT INTO delivery.support_audit_log(actor_id, action, order_id, notes, detail) VALUES ($1,$2,$3,$4,$5)`, [auth.actor.openId, `${action}_queued`, orderId, request.body?.notes ?? null, JSON.stringify({ action, amountCents: request.body?.amountCents, couponCode: request.body?.couponCode })]);
    response.status(202).json({ ok: true, actionId: result.rows[0].id, status: "pending", message: "Comando registrado para el procesador de pagos." });
  } catch (error) { console.error(`[Support] ${action} failed`, error); sendError(response, 503, "POSTGIS_UNAVAILABLE"); }
}

async function handleCoupon(pool: Pool, request: Request, response: Response) {
  const auth = await authenticate(request, response, "supervisor_admin"); if (!auth) return;
  const orderId = typeof request.body?.orderId === "string" ? request.body.orderId : "";
  const reason = typeof request.body?.reason === "string" && request.body.reason.trim() ? request.body.reason.trim().slice(0, 240) : "Compensación de soporte";
  if (!orderId) return sendError(response, 400, "ORDER_ID_REQUIRED");
  const requestedAmount = request.body?.amountCents;
  if (requestedAmount !== undefined && (!Number.isInteger(requestedAmount) || requestedAmount <= 0)) return sendError(response, 400, "INVALID_AMOUNT_CENTS");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const order = await client.query(`SELECT id, customer_id AS "customerId", delivery_fee_cents AS "deliveryFeeCents" FROM delivery.orders WHERE id=$1 AND status <> 'delivered' FOR UPDATE`, [orderId]);
    if (!order.rowCount) { await client.query("ROLLBACK"); return sendError(response, 404, "ORDER_NOT_FOUND"); }
    const amountCents = requestedAmount ?? Math.max(1, Number(order.rows[0].deliveryFeeCents ?? 0));
    const code = `PIKI-COMP-${String(orderId).replace(/[^A-Za-z0-9]/g, "").slice(-10).toUpperCase()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const created = await client.query(`INSERT INTO delivery.coupons(code, order_id, customer_id, amount_cents, reason, expires_at, created_by) VALUES ($1,$2,$3,$4,$5,now()+interval '30 days',$6) RETURNING id, code, amount_cents AS "amountCents", expires_at AS "expiresAt"`, [code, orderId, order.rows[0].customerId ?? null, amountCents, reason, auth.actor.openId]);
    await client.query(`INSERT INTO delivery.support_actions(actor_id, order_id, action, amount_cents, coupon_code, notes, status, processed_at) VALUES ($1,$2,'coupon',$3,$4,$5,'completed',now())`, [auth.actor.openId, orderId, amountCents, code, reason]);
    await client.query(`INSERT INTO delivery.support_audit_log(actor_id, action, order_id, notes, detail) VALUES ($1,'coupon_issued',$2,$3,$4)`, [auth.actor.openId, orderId, reason, JSON.stringify({ couponId: created.rows[0].id, code, amountCents })]);
    await client.query("COMMIT");
    response.status(201).json({ ok: true, action: "coupon", coupon: created.rows[0] });
  } catch (error) { await client.query("ROLLBACK"); console.error("[Support] coupon failed", error); sendError(response, 503, "POSTGIS_UNAVAILABLE"); } finally { client.release(); }
}
