import { Pool, type PoolClient } from "pg";
import { radiusForAttempt, type Coordinates, type DeliveryRate, type DispatchCandidate, type OperationalZone } from "./operationalCore";

export type CoverageSnapshot = {
  zone: OperationalZone | null;
  rate: DeliveryRate | null;
  restaurants: Array<{ id: string; name: string; address: unknown; zoneId: string | null }>;
};

export type DispatchOrderRow = { id: string; zoneId: string; pickupLatitude: number; pickupLongitude: number; assignmentVersion: number; dispatchAttempt: number };

export class PostgisOperationalRepository {
  constructor(public readonly pool: Pool) {}

  async coverage(point: Coordinates): Promise<CoverageSnapshot> {
    const result = await this.pool.query(
      `SELECT z.id, z.code, z.name, z.status, z.mode,
              r.customer_base_fee_cents, r.customer_included_km, r.customer_extra_km_fee_cents, r.config
         FROM delivery.zones z
         LEFT JOIN delivery.delivery_rates r ON r.zone_id = z.id AND r.active = true
        WHERE z.status = 'active'
          AND ST_Covers(z.geom, ST_SetSRID(ST_Point($1, $2), 4326))
        ORDER BY z.operational_priority ASC
        LIMIT 1`,
      [point.longitude, point.latitude],
    );
    const row = result.rows[0];
    if (!row) return { zone: null, rate: null, restaurants: [] };
    const restaurants = await this.pool.query(
      `SELECT id, name, address, zone_id AS "zoneId"
         FROM delivery.merchants
        WHERE zone_id = $1 AND active = true AND ordering_enabled = true
        ORDER BY name ASC`,
      [row.id],
    );
    return {
      zone: { id: row.id, code: row.code, name: row.name, status: row.status, mode: row.mode },
      rate: row.customer_base_fee_cents == null ? null : {
        baseFeeCents: Number(row.customer_base_fee_cents),
        includedKm: Number(row.customer_included_km),
        extraKmFeeCents: Number(row.customer_extra_km_fee_cents),
        config: row.config ?? {},
      },
      restaurants: restaurants.rows,
    };
  }

  async listDispatchOrders(limit = 50): Promise<DispatchOrderRow[]> {
    const result = await this.pool.query(
      `SELECT id, zone_id AS "zoneId", ST_Y(pickup_location::geometry) AS "pickupLatitude",
              ST_X(pickup_location::geometry) AS "pickupLongitude", assignment_version AS "assignmentVersion",
              dispatch_attempt AS "dispatchAttempt"
         FROM delivery.orders o
        WHERE o.status = 'ready_for_dispatch'
          AND o.zone_id IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM delivery.order_offers x WHERE x.order_id = o.id AND x.status = 'pending')
          AND NOT EXISTS (SELECT 1 FROM delivery.support_tickets t WHERE t.order_id = o.id AND t.category = 'dispatch_failed' AND t.status IN ('open','in_progress'))
        ORDER BY o.created_at ASC
        LIMIT $1`,
      [limit],
    );
    return result.rows.map((row) => ({ ...row, pickupLatitude: Number(row.pickupLatitude), pickupLongitude: Number(row.pickupLongitude), assignmentVersion: Number(row.assignmentVersion), dispatchAttempt: Number(row.dispatchAttempt) }));
  }

  async candidates(order: DispatchOrderRow, attemptNumber: number): Promise<DispatchCandidate[]> {
    const radiusMeters = radiusForAttempt(attemptNumber) * 1000;
    const result = await this.pool.query(
      `SELECT r.rider_id AS "riderId",
              ST_Distance(r.location, o.pickup_location) / 1000.0 AS "distanceKm",
              (100 - (ST_Distance(r.location, o.pickup_location) / 1000.0) * 10
                + LEAST(GREATEST(COALESCE(r.battery_percent, 100), 0), 100) * 0.01) AS score
         FROM delivery.rider_locations_live r
         JOIN delivery.orders o ON o.id = $1
        WHERE r.availability = 'available'
          AND r.received_at >= now() - interval '90 seconds'
          AND r.active_load_units < r.capacity_units
          AND ST_DWithin(r.location, o.pickup_location, $2)
          AND NOT EXISTS (
            SELECT 1 FROM delivery.order_offers old
             WHERE old.order_id = o.id AND old.rider_id = r.rider_id
               AND old.status IN ('pending', 'accepted', 'rejected')
          )
        ORDER BY score DESC, "distanceKm" ASC
        LIMIT 20`,
      [order.id, radiusMeters],
    );
    return result.rows.map((row) => ({ riderId: row.riderId, distanceKm: Number(row.distanceKm), score: Number(row.score) }));
  }

  async createOffer(order: DispatchOrderRow, candidate: DispatchCandidate, attemptNumber: number, client?: PoolClient) {
    const connection = client ?? this.pool;
    const idempotencyKey = `${order.id}:${order.assignmentVersion}:${attemptNumber}:${candidate.riderId}`;
    const result = await connection.query(
      `INSERT INTO delivery.order_offers
        (order_id, rider_id, attempt_number, search_radius_m, score, score_breakdown, route_eta_seconds, offered_at, expires_at, idempotency_key)
       VALUES ($1, $2, $3, $4, $5, $6, CEIL($7 * 4 * 60), now(), now() + interval '45 seconds', $8)
       ON CONFLICT (idempotency_key) DO NOTHING
       RETURNING id, order_id AS "orderId", rider_id AS "riderId", attempt_number AS "attemptNumber", expires_at AS "expiresAt"`,
      [order.id, candidate.riderId, attemptNumber, radiusForAttempt(attemptNumber) * 1000, candidate.score, JSON.stringify({ distanceKm: candidate.distanceKm, radiusKm: radiusForAttempt(attemptNumber) }), candidate.distanceKm, idempotencyKey],
    );
    return result.rows[0] ?? null;
  }

  async expireOffers(client?: PoolClient) {
    const connection = client ?? this.pool;
    await connection.query(`UPDATE delivery.order_offers SET status = 'expired', responded_at = now() WHERE status = 'pending' AND expires_at <= now()`);
  }

  async escalateDispatchFailure(order: DispatchOrderRow, client?: PoolClient) {
    const connection = client ?? this.pool;
    await connection.query(
      `INSERT INTO delivery.support_tickets (order_id, zone_id, severity, category, title, detail)
       SELECT $1, zone_id, 'red', 'dispatch_failed', 'Auto-dispatch agotó los 3 intentos',
              jsonb_build_object('priority', 'high', 'attempts', 3, 'radiiKm', '[3,5,8]'::jsonb)
         FROM delivery.orders WHERE id = $1
       AND NOT EXISTS (SELECT 1 FROM delivery.support_tickets WHERE order_id = $1 AND category = 'dispatch_failed' AND status IN ('open','in_progress'))`,
      [order.id],
    );
    await connection.query(`UPDATE delivery.orders SET status = 'ready_for_dispatch', assignment_version = assignment_version + 1, updated_at = now() WHERE id = $1 AND status = 'ready_for_dispatch'`, [order.id]);
  }

  async dispatchOne(order: DispatchOrderRow) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await this.expireOffers(client);
      const attemptNumber = order.dispatchAttempt + 1;
      if (attemptNumber > 3) {
        await this.escalateDispatchFailure(order, client);
        await client.query("COMMIT");
        return { orderId: order.id, escalated: true, attemptNumber: 3, radiusKm: 8, offer: null };
      }
      const candidates = await this.candidates(order, attemptNumber);
      const offer = candidates.length ? await this.createOffer(order, candidates[0]!, attemptNumber, client) : null;
      await client.query(`UPDATE delivery.orders SET dispatch_attempt = $2, updated_at = now() WHERE id = $1`, [order.id, attemptNumber]);
      if (!offer && attemptNumber === 3) await this.escalateDispatchFailure(order, client);
      await client.query("COMMIT");
      return { orderId: order.id, escalated: !offer && attemptNumber === 3, attemptNumber, radiusKm: radiusForAttempt(attemptNumber), offer };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}
