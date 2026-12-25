import { isValidOrderNumber, pickupShortCodeFromOrderNumber } from "@shared/orderReference";
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lt, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import type { DeliveryCoordinateSource } from "../shared/customerCoordinateRetention";
import {
  deliveryIncidents,
  deliveryZones,
  fleets,
  InsertUser,
  opsAuditEvents,
  orders,
  orderMessages,
  partnerMenuItems,
  partnerPushSubscriptions,
  partnerStores,
  passwordResetTokens,
  paymentEvents,
  riderProfiles,
  riderDocuments,
  riderLocations,
  riderPushSubscriptions,
  sosAlerts,
  users,
} from "../drizzle/schema";
import { ENV } from "./_core/env";

let _db: ReturnType<typeof drizzle> | null = null;
let _chatTableReady = false;
let _orderNoteReady = false;
let _customerProfileReady = false;
let _referralColumnsReady = false;

export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
      if (!_chatTableReady) {
        await _db.execute(sql.raw("CREATE TABLE IF NOT EXISTS `orderMessages` (`id` int AUTO_INCREMENT NOT NULL, `orderCode` varchar(32) NOT NULL, `senderOpenId` varchar(64) NOT NULL, `senderRole` enum('customer','rider') NOT NULL, `body` text NOT NULL, `createdAt` timestamp NOT NULL DEFAULT (now()), PRIMARY KEY (`id`), INDEX `orderMessages_orderCode_idx` (`orderCode`))"));
        _chatTableReady = true;
      }
      if (!_orderNoteReady) {
        try { await _db.execute(sql.raw("ALTER TABLE `orders` ADD COLUMN `deliveryNote` varchar(500) NULL")); } catch { /* La columna ya existe en instalaciones migradas. */ }
        _orderNoteReady = true;
      }
      if (!_customerProfileReady) {
        for (const statement of [
          "ALTER TABLE `users` ADD COLUMN `photoUrl` mediumtext NULL",
          "ALTER TABLE `users` ADD COLUMN `phone` varchar(32) NULL",
          "ALTER TABLE `users` ADD COLUMN `address` text NULL",
          "ALTER TABLE `users` ADD COLUMN `locality` varchar(120) NULL",
          "ALTER TABLE `users` ADD COLUMN `deliveryLatitude` varchar(32) NULL",
          "ALTER TABLE `users` ADD COLUMN `deliveryLongitude` varchar(32) NULL",
          "ALTER TABLE `users` ADD COLUMN `deliveryCoordinateSource` varchar(32) NULL",
          "ALTER TABLE `users` ADD COLUMN `deliveryCoordinateExpiresAt` timestamp NULL",
        ]) { try { await _db.execute(sql.raw(statement)); } catch { /* La columna ya existe. */ } }
        _customerProfileReady = true;
      }
      if (!_referralColumnsReady) {
        for (const statement of [
          "ALTER TABLE `users` ADD COLUMN `referralCode` varchar(20) NULL UNIQUE",
          "ALTER TABLE `users` ADD COLUMN `referredByCode` varchar(20) NULL",
          "ALTER TABLE `users` ADD COLUMN `referralSharedAt` timestamp NULL",
          "ALTER TABLE `users` ADD COLUMN `referralRewardAvailable` int NOT NULL DEFAULT 0",
          "ALTER TABLE `users` ADD COLUMN `referralRewardUsedAt` timestamp NULL",
        ]) { try { await _db.execute(sql.raw(statement)); } catch { /* La columna ya existe. */ } }
        _referralColumnsReady = true;
      }
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

async function purgeExpiredDeliveryCoordinates() {
  const db = await getDb();
  if (!db || !_customerProfileReady) return;
  try {
    await db.update(users).set({ deliveryLatitude: null, deliveryLongitude: null, deliveryCoordinateSource: null, deliveryCoordinateExpiresAt: null })
      .where(and(inArray(users.deliveryCoordinateSource, ["google_places", "google_geocoding"]), isNotNull(users.deliveryCoordinateExpiresAt), lt(users.deliveryCoordinateExpiresAt, new Date())));
  } catch {
    // Retry next interval; expired coordinates are hidden at read time meanwhile.
  }
}

// A server-side timer prevents expired Google-derived coordinates from lingering
// in storage merely because the customer-facing profile has been idle.
const _deliveryCoordinatePurgeTimer = setInterval(() => { void purgeExpiredDeliveryCoordinates(); }, 60_000);
_deliveryCoordinatePurgeTimer.unref?.();

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) return;
  const values: InsertUser = { openId: user.openId };
  const updateSet: Record<string, unknown> = {};
  const textFields = ["name", "email", "loginMethod", "passwordHash"] as const;
  for (const field of textFields) {
    if (user[field] !== undefined) {
      values[field] = user[field] ?? null;
      updateSet[field] = user[field] ?? null;
    }
  }
  if (user.lastSignedIn !== undefined) {
    values.lastSignedIn = user.lastSignedIn;
    updateSet.lastSignedIn = user.lastSignedIn;
  }
  const isConfiguredOwner = Boolean(
    (user.email && user.email.trim().toLowerCase() === ENV.ownerEmail)
      || (user.openId === ENV.ownerOpenId && ENV.ownerOpenId),
  );
  if (isConfiguredOwner) {
    values.role = "admin";
    updateSet.role = "admin";
  } else if (user.role !== undefined) {
    values.role = user.role;
    updateSet.role = user.role;
  }
  if (!values.lastSignedIn) values.lastSignedIn = new Date();
  if (!Object.keys(updateSet).length) updateSet.lastSignedIn = new Date();
  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result[0];
}

export async function getUserByEmail(email: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.email, email.toLowerCase())).limit(1);
  return result[0];
}

export async function createCredentialUser(input: {
  openId: string;
  name: string;
  email: string;
  passwordHash: string;
  role: "user" | "partner" | "rider";
  referralCode?: string | null;
  referredByCode?: string | null;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db.insert(users).values({
    openId: input.openId,
    name: input.name,
    email: input.email.toLowerCase(),
    passwordHash: input.passwordHash,
    loginMethod: "email",
    role: input.role,
    referralCode: input.referralCode ?? null,
    referredByCode: input.referredByCode ?? null,
    lastSignedIn: new Date(),
  });
  return getUserByOpenId(input.openId);
}
export async function getUserByReferralCode(code: string) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(users).where(eq(users.referralCode, code.trim().toUpperCase())).limit(1);
  return rows[0] ?? null;
}
export async function ensureUserReferralCode(openId: string, code: string) {
  const db = await getDb();
  if (!db) return null;
  await db.update(users).set({ referralCode: code }).where(and(eq(users.openId, openId), isNull(users.referralCode)));
  return getUserByOpenId(openId);
}
export async function markReferralShared(openId: string) {
  const db = await getDb();
  if (!db) return null;
  await db.update(users).set({ referralSharedAt: new Date() }).where(and(eq(users.openId, openId), isNull(users.referralSharedAt)));
  return getUserByOpenId(openId);
}
export async function activateReferralReward(referrerOpenId: string) {
  const db = await getDb();
  if (!db) return false;
  await db.update(users).set({ referralRewardAvailable: 1, referralRewardUsedAt: null }).where(eq(users.openId, referrerOpenId));
  return true;
}
export async function consumeReferralAttribution(openId: string) {
  const db = await getDb();
  if (!db) return false;
  await db.update(users).set({ referredByCode: null }).where(eq(users.openId, openId));
  return true;
}
export async function consumeReferralReward(openId: string) {
  const db = await getDb();
  if (!db) return false;
  const result = await db.update(users).set({ referralRewardAvailable: 0, referralRewardUsedAt: new Date() }).where(and(eq(users.openId, openId), eq(users.referralRewardAvailable, 1), isNull(users.referralRewardUsedAt)));
  return Number(result[0].affectedRows || 0) === 1;
}

export async function updateUserPassword(input: { userId: number; passwordHash: string }) {
  const db = await getDb();
  if (!db) return null;
  await db.update(users).set({ passwordHash: input.passwordHash, loginMethod: "email", lastSignedIn: new Date() }).where(eq(users.id, input.userId));
  const rows = await db.select().from(users).where(eq(users.id, input.userId)).limit(1);
  return rows[0] ?? null;
}

export async function updateLastSignedIn(userId: number) {
  const db = await getDb();
  if (!db) return;
  await db.update(users).set({ lastSignedIn: new Date() }).where(eq(users.id, userId));
}

export async function updateCustomerProfile(input: { userId: number; name?: string; photoUrl?: string | null; email?: string | null; phone?: string | null; address?: string | null; locality?: string | null; deliveryLatitude?: number | null; deliveryLongitude?: number | null; deliveryCoordinateSource?: DeliveryCoordinateSource | null; deliveryCoordinateExpiresAt?: Date | null }) {
  const db = await getDb();
  if (!db) return null;
  await db.update(users).set({
    ...(input.name === undefined ? {} : { name: input.name }),
    ...(input.photoUrl === undefined ? {} : { photoUrl: input.photoUrl }),
    ...(input.email === undefined ? {} : { email: input.email?.trim().toLowerCase() || null }),
    ...(input.phone === undefined ? {} : { phone: input.phone }),
    ...(input.address === undefined ? {} : { address: input.address }),
    ...(input.locality === undefined ? {} : { locality: input.locality }),
    ...(input.deliveryLatitude === undefined ? {} : { deliveryLatitude: input.deliveryLatitude == null ? null : String(input.deliveryLatitude) }),
    ...(input.deliveryLongitude === undefined ? {} : { deliveryLongitude: input.deliveryLongitude == null ? null : String(input.deliveryLongitude) }),
    ...(input.deliveryCoordinateSource === undefined ? {} : { deliveryCoordinateSource: input.deliveryCoordinateSource }),
    ...(input.deliveryCoordinateExpiresAt === undefined ? {} : { deliveryCoordinateExpiresAt: input.deliveryCoordinateExpiresAt }),
  }).where(eq(users.id, input.userId));
  const rows = await db.select().from(users).where(eq(users.id, input.userId)).limit(1);
  return rows[0] ?? null;
}

export async function createResetToken(input: { userId: number; tokenHash: string; expiresAt: Date }) {
  const db = await getDb();
  if (!db) return null;
  await db.insert(passwordResetTokens).values(input);
  return input;
}

export async function consumeResetToken(tokenHash: string) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db
    .select()
    .from(passwordResetTokens)
    .where(and(eq(passwordResetTokens.tokenHash, tokenHash), isNull(passwordResetTokens.consumedAt), gt(passwordResetTokens.expiresAt, new Date())))
    .limit(1);
  const token = rows[0];
  if (!token) return null;
  await db.update(passwordResetTokens).set({ consumedAt: new Date() }).where(eq(passwordResetTokens.id, token.id));
  return token;
}

export async function createOrderRecord(input: { publicCode: string; orderNumber: string; restaurantId: string; restaurantName: string; customerOpenId?: string | null; customerName?: string | null; address: string; deliveryNote?: string; itemsJson: string; totalCents: number; prepMinutes?: number | null; paymentState?: "pending" | "paid" | "failed" | "refunded" }) {
  if (!isValidOrderNumber(input.orderNumber)) throw new Error("API Core debe proporcionar un orderNumber numérico de 12 dígitos");
  const db = await getDb();
  if (!db) return null;
  const sameCanonicalOrder = (row: typeof orders.$inferSelect) => {
    if (String(row.orderNumber) !== String(input.orderNumber)) {
      throw new Error("El pedido ya existe con otra identidad canónica");
    }
    return row;
  };
  // A mobile retry can replay the same canonical order after the first local
  // insert committed but before the response reached the client. Never create
  // a second MySQL row for the same publicCode, and never overwrite its
  // canonical identity with a different orderNumber.
  const existing = await db.select().from(orders).where(eq(orders.publicCode, input.publicCode)).limit(1);
  if (existing[0]) return sameCanonicalOrder(existing[0]);
  const pickupShortCode = pickupShortCodeFromOrderNumber(input.orderNumber);
  let result: any;
  try {
    result = await db.insert(orders).values({ ...input, pickupShortCode });
  } catch (error) {
    // The unique publicCode index is the real serialization point. If another
    // request won the insert race, return its row only when the canonical
    // identity matches; otherwise surface the original failure.
    const raced = await db.select().from(orders).where(eq(orders.publicCode, input.publicCode)).limit(1);
    if (raced[0]) return sameCanonicalOrder(raced[0]);
    throw error;
  }
  const id = Number(result[0].insertId);
  const rows = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function getOrderRecord(publicCode: string) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(orders).where(eq(orders.publicCode, publicCode)).limit(1);
  return rows[0] ?? null;
}

export async function hasActiveRiderOrder(riderOpenId: string) {
  const db = await getDb();
  if (!db) return false;
  const rows = await db.select({ id: orders.id }).from(orders).where(and(
    eq(orders.riderOpenId, riderOpenId),
    inArray(orders.status, ["assigned", "picked_up", "delivering"]),
  )).limit(1);
  return rows.length > 0;
}

export async function listOrderRecords(statuses?: Array<typeof orders.status.enumValues[number]>, paidOnly = true) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select().from(orders).orderBy(desc(orders.createdAt)).limit(100);
  return rows.filter((row) => (!paidOnly || row.paymentState === "paid") && (!statuses?.length || statuses.includes(row.status)));
}

export async function listCustomerOrderRecords(customerOpenId: string) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(orders).where(eq(orders.customerOpenId, customerOpenId)).orderBy(desc(orders.createdAt)).limit(100);
}

export async function updateOrderRecord(publicCode: string, patch: Partial<typeof orders.$inferInsert>) {
  const db = await getDb();
  if (!db) return null;
  await db.update(orders).set(patch).where(eq(orders.publicCode, publicCode));
  return getOrderRecord(publicCode);
}
function affectedExactlyOne(result: unknown): boolean {
  return Array.isArray(result) && Number((result[0] as { affectedRows?: number } | undefined)?.affectedRows) === 1;
}
/** Compare-and-set order state: concurrent transitions can have only one winner. */
export async function updateOrderRecordIfStatus(
  publicCode: string,
  expectedStatuses: Array<typeof orders.status.enumValues[number]>,
  patch: Partial<typeof orders.$inferInsert>,
  riderOpenId?: string,
) {
  const db = await getDb();
  if (!db || !expectedStatuses.length) return null;
  const conditions = [
    eq(orders.publicCode, publicCode),
    inArray(orders.status, expectedStatuses),
  ];
  if (riderOpenId) conditions.push(eq(orders.riderOpenId, riderOpenId));
  const result = await db.update(orders).set(patch).where(and(
    ...conditions,
  ));
  if (!affectedExactlyOne(result)) return null;
  return getOrderRecord(publicCode);
}

/** Claim an order and reserve the rider's single legacy slot in one transaction. */
export async function claimReadyOrderAtomically(input: { publicCode: string; riderOpenId: string; riderName: string }) {
  const db = await getDb();
  if (!db) return null;
  const rollbackClaim = Symbol("rollback-claim");
  try {
    return await db.transaction(async (tx) => {
      const activeRows = await tx.select({ id: orders.id }).from(orders).where(and(
        eq(orders.riderOpenId, input.riderOpenId),
        inArray(orders.status, ["assigned", "picked_up", "delivering"]),
      )).limit(1);
      if (activeRows.length) return null;

      const orderResult = await tx.update(orders).set({
        status: "assigned",
        riderName: input.riderName,
        riderOpenId: input.riderOpenId,
      }).where(and(
        eq(orders.publicCode, input.publicCode),
        eq(orders.paymentState, "paid"),
        eq(orders.status, "ready"),
        isNull(orders.riderOpenId),
      ));
      if (!affectedExactlyOne(orderResult)) return null;

      const riderResult = await tx.update(riderProfiles).set({ availability: "busy" }).where(and(
        eq(riderProfiles.riderOpenId, input.riderOpenId),
        eq(riderProfiles.status, "active"),
        eq(riderProfiles.documentsStatus, "verified"),
        eq(riderProfiles.availability, "available"),
      ));
      if (!affectedExactlyOne(riderResult)) throw rollbackClaim;

      const rows = await tx.select().from(orders).where(eq(orders.publicCode, input.publicCode)).limit(1);
      return rows[0] ?? null;
    });
  } catch (error) {
    if (error === rollbackClaim) return null;
    throw error;
  }
}

/** Count invalid delivery credentials atomically without exceeding the limit. */
export async function incrementDeliveryAttemptAtomically(publicCode: string, riderOpenId: string) {
  const db = await getDb();
  if (!db) return false;
  const result = await db.update(orders).set({
    deliveryPinAttempts: sql`${orders.deliveryPinAttempts} + 1`,
    deliveryVerificationState: "failed",
  }).where(and(
    eq(orders.publicCode, publicCode),
    eq(orders.riderOpenId, riderOpenId),
    eq(orders.paymentState, "paid"),
    inArray(orders.status, ["picked_up", "delivering"]),
    lt(orders.deliveryPinAttempts, 5),
  ));
  return affectedExactlyOne(result);
}

/** Settle delivery and rider earnings once; a duplicate request loses the status CAS. */
export async function confirmDeliveryAtomically(input: { publicCode: string; riderOpenId: string; earningsCents: number; verifiedAt: Date }) {
  const db = await getDb();
  if (!db) return null;
  const rollbackDelivery = Symbol("rollback-delivery");
  try {
    return await db.transaction(async (tx) => {
      const orderResult = await tx.update(orders).set({
        status: "delivered",
        deliveryVerificationState: "confirmed",
        deliveryVerifiedAt: input.verifiedAt,
      }).where(and(
        eq(orders.publicCode, input.publicCode),
        eq(orders.riderOpenId, input.riderOpenId),
        eq(orders.paymentState, "paid"),
        inArray(orders.status, ["picked_up", "delivering"]),
        lt(orders.deliveryPinAttempts, 5),
      ));
      if (!affectedExactlyOne(orderResult)) return null;

      const riderResult = await tx.update(riderProfiles).set({
        availability: "available",
        earningsCents: sql`${riderProfiles.earningsCents} + ${input.earningsCents}`,
      }).where(eq(riderProfiles.riderOpenId, input.riderOpenId));
      if (!affectedExactlyOne(riderResult)) throw rollbackDelivery;

      await tx.delete(orderMessages).where(eq(orderMessages.orderCode, input.publicCode));
      const rows = await tx.select().from(orders).where(eq(orders.publicCode, input.publicCode)).limit(1);
      return rows[0] ?? null;
    });
  } catch (error) {
    if (error === rollbackDelivery) return null;
    throw error;
  }
}

export async function listOrderMessages(orderCode: string) {
  const db = await getDb();
  if (!db) return [];
  return db.select({ id: orderMessages.id, orderCode: orderMessages.orderCode, senderOpenId: orderMessages.senderOpenId, senderRole: orderMessages.senderRole, body: orderMessages.body, createdAt: orderMessages.createdAt }).from(orderMessages).where(eq(orderMessages.orderCode, orderCode)).orderBy(asc(orderMessages.createdAt));
}
export async function createOrderMessage(input: { orderCode: string; senderOpenId: string; senderRole: "customer" | "rider"; body: string }) {
  const db = await getDb(); if (!db) return null;
  const result = await db.insert(orderMessages).values(input);
  const rows = await db.select({ id: orderMessages.id, orderCode: orderMessages.orderCode, senderOpenId: orderMessages.senderOpenId, senderRole: orderMessages.senderRole, body: orderMessages.body, createdAt: orderMessages.createdAt }).from(orderMessages).where(eq(orderMessages.id, Number(result[0].insertId))).limit(1);
  return rows[0] ?? null;
}
export async function deleteOrderMessages(orderCode: string) {
  const db = await getDb(); if (!db) return 0;
  const result = await db.delete(orderMessages).where(eq(orderMessages.orderCode, orderCode));
  return Number(result[0]?.affectedRows ?? 0);
}

/** Returns false for a duplicated Stripe event. The raw event payload is never retained. */
export async function recordStripeEvent(stripeEventId: string, eventType: string, orderCode: string | null) {
  const db = await getDb();
  if (!db) return true;
  try {
    await db.insert(paymentEvents).values({ stripeEventId, eventType, orderCode });
    return true;
  } catch {
    return false;
  }
}

export async function upsertRiderProfile(input: { riderOpenId: string; displayName: string; phone?: string; vehicle: "bike" | "moto" | "car"; availability: "offline" | "available" | "busy"; zone: string; status?: "pending" | "active" | "suspended"; documentsStatus?: "pending" | "verified" | "rejected" | "expired"; fleetId?: number | null }) {
  const db = await getDb();
  if (!db) return null;
  await db.insert(riderProfiles).values({ ...input, phone: input.phone ?? null, status: input.status ?? "pending", documentsStatus: input.documentsStatus ?? "pending", fleetId: input.fleetId ?? null }).onDuplicateKeyUpdate({ set: { displayName: input.displayName, phone: input.phone ?? null, vehicle: input.vehicle, availability: input.availability, zone: input.zone } });
  const rows = await db.select().from(riderProfiles).where(eq(riderProfiles.riderOpenId, input.riderOpenId)).limit(1);
  return rows[0] ?? null;
}

type StoreCreateInput = {
  ownerOpenId: string;
  name: string;
  cuisine: string;
  address: string;
  phone?: string;
  email?: string;
  description?: string;
  coverImageUrl?: string;
  scheduleJson?: string;
  prepMinutes?: number;
  minimumOrderCents?: number;
  items: Array<{ name: string; description?: string; priceCents: number; imageUrl?: string; available?: number }>;
};

export async function createPartnerStoreRecord(input: StoreCreateInput) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.insert(partnerStores).values({
    ownerOpenId: input.ownerOpenId,
    name: input.name,
    cuisine: input.cuisine,
    address: input.address,
    phone: input.phone ?? null,
    email: input.email ?? null,
    description: input.description ?? null,
    coverImageUrl: input.coverImageUrl ?? null,
    scheduleJson: input.scheduleJson ?? null,
    prepMinutes: input.prepMinutes ?? 20,
    minimumOrderCents: input.minimumOrderCents ?? 0,
    status: "pending_review",
  });
  const storeId = Number(result[0].insertId);
  if (input.items.length) {
    await db.insert(partnerMenuItems).values(input.items.map((item) => ({
      storeId,
      name: item.name,
      description: item.description ?? null,
      priceCents: item.priceCents,
      imageUrl: item.imageUrl ?? null,
      available: item.available ?? 1,
    })));
  }
  return { storeId, reviewStatus: "pending_review" as const };
}

export async function listPartnerStores(ownerOpenId: string) {
  const db = await getDb();
  if (!db) return [];
  const stores = await db.select().from(partnerStores).where(eq(partnerStores.ownerOpenId, ownerOpenId)).orderBy(desc(partnerStores.createdAt));
  return Promise.all(stores.map(async (store) => ({
    ...store,
    menu: await db.select().from(partnerMenuItems).where(eq(partnerMenuItems.storeId, store.id)).orderBy(desc(partnerMenuItems.createdAt)),
  })));
}

function normalizedPartnerStoreName(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function levenshteinDistance(a: string, b: string) {
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      current[j] = Math.min(
        current[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    for (let j = 0; j <= b.length; j += 1) previous[j] = current[j];
  }
  return previous[b.length];
}

/**
 * Partner stores predate the central restaurant id and only retain a name.
 * Keep exact matching first, then allow harmless display-name differences
 * (accents/punctuation and one isolated typo such as Kazoku/Cazoku). Do not
 * use a broad substring match: two nearby restaurants must never cross over.
 */
function partnerStoreMatchesOrder(storeName: string, orderRestaurantName: string) {
  const store = normalizedPartnerStoreName(storeName);
  const order = normalizedPartnerStoreName(orderRestaurantName);
  if (!store || !order || store === order) return Boolean(store && order && store === order);
  const storeTokens = store.split(" ");
  const orderTokens = order.split(" ");
  if (storeTokens.length !== orderTokens.length) return false;
  let differences = 0;
  for (let index = 0; index < storeTokens.length; index += 1) {
    const distance = levenshteinDistance(storeTokens[index], orderTokens[index]);
    if (distance > 1) return false;
    differences += distance;
    if (differences > 1) return false;
  }
  return differences === 1;
}

export async function listPartnerOrders(ownerOpenId: string, storeId?: number) {
  const stores = await listPartnerStores(ownerOpenId);
  if (!stores.length) return [];
  const selectedStores = storeId === undefined ? stores : stores.filter((store) => store.id === storeId);
  if (!selectedStores.length) return [];
  const orders = await listOrderRecords(undefined, false);
  return orders
    .filter((order) => selectedStores.some((store) => partnerStoreMatchesOrder(store.name, order.restaurantName)))
    .filter((order) => !["delivered", "cancelled"].includes(order.status))
    .slice(0, 50);
}

export async function getPartnerOrder(ownerOpenId: string, publicCode: string, storeId?: number) {
  const order = await getOrderRecord(publicCode);
  if (!order) return null;
  const stores = await listPartnerStores(ownerOpenId);
  const selectedStores = storeId === undefined ? stores : stores.filter((store) => store.id === storeId);
  return selectedStores.some((store) => partnerStoreMatchesOrder(store.name, order.restaurantName)) ? order : null;
}

export async function getPartnerStore(ownerOpenId: string, storeId: number) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(partnerStores).where(and(eq(partnerStores.id, storeId), eq(partnerStores.ownerOpenId, ownerOpenId))).limit(1);
  const store = rows[0];
  if (!store) return null;
  const menu = await db.select().from(partnerMenuItems).where(eq(partnerMenuItems.storeId, store.id)).orderBy(desc(partnerMenuItems.createdAt));
  return { ...store, menu };
}

export async function updatePartnerStoreRecord(ownerOpenId: string, storeId: number, patch: Partial<typeof partnerStores.$inferInsert>) {
  const db = await getDb();
  if (!db) return null;
  await db.update(partnerStores).set(patch).where(and(eq(partnerStores.id, storeId), eq(partnerStores.ownerOpenId, ownerOpenId)));
  return getPartnerStore(ownerOpenId, storeId);
}

export async function addPartnerMenuItem(ownerOpenId: string, storeId: number, item: { name: string; description?: string; priceCents: number; imageUrl?: string; available?: number }) {
  const db = await getDb();
  if (!db) return null;
  const store = await getPartnerStore(ownerOpenId, storeId);
  if (!store) return null;
  const result = await db.insert(partnerMenuItems).values({ storeId, name: item.name, description: item.description ?? null, priceCents: item.priceCents, imageUrl: item.imageUrl ?? null, available: item.available ?? 1 });
  const rows = await db.select().from(partnerMenuItems).where(eq(partnerMenuItems.id, Number(result[0].insertId))).limit(1);
  return rows[0] ?? null;
}

export async function updatePartnerMenuItem(ownerOpenId: string, storeId: number, itemId: number, patch: Partial<typeof partnerMenuItems.$inferInsert>) {
  const db = await getDb();
  if (!db) return null;
  const store = await getPartnerStore(ownerOpenId, storeId);
  if (!store) return null;
  await db.update(partnerMenuItems).set(patch).where(and(eq(partnerMenuItems.id, itemId), eq(partnerMenuItems.storeId, storeId)));
  const rows = await db.select().from(partnerMenuItems).where(eq(partnerMenuItems.id, itemId)).limit(1);
  return rows[0] ?? null;
}

export async function deletePartnerMenuItem(ownerOpenId: string, storeId: number, itemId: number) {
  const db = await getDb();
  if (!db) return false;
  const store = await getPartnerStore(ownerOpenId, storeId);
  if (!store) return false;
  await db.delete(partnerMenuItems).where(and(eq(partnerMenuItems.id, itemId), eq(partnerMenuItems.storeId, storeId)));
  return true;
}


export async function getRiderProfile(riderOpenId: string) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(riderProfiles).where(eq(riderProfiles.riderOpenId, riderOpenId)).limit(1);
  return rows[0] ?? null;
}

export async function listRiderProfiles() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(riderProfiles).orderBy(desc(riderProfiles.updatedAt));
}

export async function updateRiderProfile(riderOpenId: string, patch: Partial<typeof riderProfiles.$inferInsert>) {
  const db = await getDb();
  if (!db) return null;
  await db.update(riderProfiles).set(patch).where(eq(riderProfiles.riderOpenId, riderOpenId));
  return getRiderProfile(riderOpenId);
}

export async function listAdminPartnerStores() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(partnerStores).orderBy(desc(partnerStores.updatedAt));
}

export async function adminUpdatePartnerStore(storeId: number, patch: Partial<typeof partnerStores.$inferInsert>) {
  const db = await getDb();
  if (!db) return null;
  await db.update(partnerStores).set(patch).where(eq(partnerStores.id, storeId));
  const rows = await db.select().from(partnerStores).where(eq(partnerStores.id, storeId)).limit(1);
  return rows[0] ?? null;
}

export async function listDeliveryZones() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(deliveryZones).orderBy(desc(deliveryZones.updatedAt));
}

export async function createDeliveryZone(input: { name: string; city: string; managerOpenId?: string; baseFeeCents: number; riderPayoutCents: number }) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.insert(deliveryZones).values({ ...input, status: "active" });
  const rows = await db.select().from(deliveryZones).where(eq(deliveryZones.id, Number(result[0].insertId))).limit(1);
  return rows[0] ?? null;
}

export async function updateDeliveryZone(zoneId: number, patch: Partial<typeof deliveryZones.$inferInsert>) {
  const db = await getDb();
  if (!db) return null;
  await db.update(deliveryZones).set(patch).where(eq(deliveryZones.id, zoneId));
  const rows = await db.select().from(deliveryZones).where(eq(deliveryZones.id, zoneId)).limit(1);
  return rows[0] ?? null;
}

export async function listFleets() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(fleets).orderBy(desc(fleets.updatedAt));
}

export async function createFleet(input: { name: string; zoneId: number; managerOpenId?: string; contactPhone?: string }) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.insert(fleets).values({ ...input, status: "pending" });
  const rows = await db.select().from(fleets).where(eq(fleets.id, Number(result[0].insertId))).limit(1);
  return rows[0] ?? null;
}

export async function updateFleet(fleetId: number, patch: Partial<typeof fleets.$inferInsert>) {
  const db = await getDb();
  if (!db) return null;
  await db.update(fleets).set(patch).where(eq(fleets.id, fleetId));
  const rows = await db.select().from(fleets).where(eq(fleets.id, fleetId)).limit(1);
  return rows[0] ?? null;
}

export async function createDeliveryIncident(input: { orderCode?: string; type: "delay" | "address" | "safety" | "customer" | "other"; notes: string; reporterOpenId: string }) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.insert(deliveryIncidents).values({ ...input, orderCode: input.orderCode ?? null, status: "open" });
  const rows = await db.select().from(deliveryIncidents).where(eq(deliveryIncidents.id, Number(result[0].insertId))).limit(1);
  return rows[0] ?? null;
}

export async function listDeliveryIncidents() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(deliveryIncidents).orderBy(desc(deliveryIncidents.updatedAt)).limit(100);
}

export async function updateDeliveryIncident(incidentId: number, patch: Partial<typeof deliveryIncidents.$inferInsert>) {
  const db = await getDb();
  if (!db) return null;
  await db.update(deliveryIncidents).set(patch).where(eq(deliveryIncidents.id, incidentId));
  const rows = await db.select().from(deliveryIncidents).where(eq(deliveryIncidents.id, incidentId)).limit(1);
  return rows[0] ?? null;
}

export async function createOpsAuditEvent(input: { actorOpenId: string; action: string; entityType: string; entityId: string; detail?: unknown }) {
  const db = await getDb();
  if (!db) return null;
  await db.insert(opsAuditEvents).values({ ...input, detailJson: input.detail === undefined ? null : JSON.stringify(input.detail) });
  return true;
}

export async function listOpsAuditEvents() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(opsAuditEvents).orderBy(desc(opsAuditEvents.createdAt)).limit(60);
}


export async function updateUserRole(openId: string, role: "user" | "partner" | "rider" | "fleet_manager" | "zone_manager" | "admin") {
  const db = await getDb();
  if (!db) return null;
  await db.update(users).set({ role }).where(eq(users.openId, openId));
  return getUserByOpenId(openId);
}

export async function listUsers() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(users).orderBy(desc(users.lastSignedIn)).limit(200);
}

export async function listRiderDocuments(riderOpenId: string) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(riderDocuments).where(eq(riderDocuments.riderOpenId, riderOpenId)).orderBy(desc(riderDocuments.createdAt));
}

export async function listAllRiderDocuments() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(riderDocuments).orderBy(desc(riderDocuments.createdAt)).limit(500);
}

export async function createRiderDocument(input: { riderOpenId: string; type: "dni" | "driver_license" | "insurance"; fileKey: string; fileUrl: string; fileName: string; mimeType: string; expiresAt?: Date | null }) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.insert(riderDocuments).values({ ...input, expiresAt: input.expiresAt ?? null, status: "pending" });
  const rows = await db.select().from(riderDocuments).where(eq(riderDocuments.id, Number(result[0].insertId))).limit(1);
  return rows[0] ?? null;
}

export async function reviewRiderDocument(documentId: number, patch: { status: "verified" | "rejected" | "expired"; reviewedByOpenId: string; reviewNote?: string }) {
  const db = await getDb();
  if (!db) return null;
  await db.update(riderDocuments).set({ ...patch, reviewedAt: new Date(), reviewNote: patch.reviewNote ?? null }).where(eq(riderDocuments.id, documentId));
  const rows = await db.select().from(riderDocuments).where(eq(riderDocuments.id, documentId)).limit(1);
  return rows[0] ?? null;
}

export async function markRiderDocumentViewed(documentId: number, viewerOpenId: string) {
  const db = await getDb();
  if (!db) return null;
  await db.update(riderDocuments).set({ viewedByOpenId: viewerOpenId, viewedAt: new Date() }).where(eq(riderDocuments.id, documentId));
  const rows = await db.select().from(riderDocuments).where(eq(riderDocuments.id, documentId)).limit(1);
  return rows[0] ?? null;
}

export async function syncRiderDocumentsStatus(riderOpenId: string) {
  const documents = await listRiderDocuments(riderOpenId);
  const latest = new Map<string, typeof documents[number]>();
  for (const document of documents) if (!latest.has(document.type)) latest.set(document.type, document);
  const required = ["dni", "driver_license", "insurance"] as const;
  const requiredDocs = required.map((type) => latest.get(type));
  const status = requiredDocs.every((document) => document?.status === "verified") ? "verified" : requiredDocs.some((document) => document?.status === "rejected" || document?.status === "expired") ? "rejected" : "pending";
  return updateRiderProfile(riderOpenId, { documentsStatus: status });
}

export async function recordRiderLocation(input: { riderOpenId: string; latitudeE6: number; longitudeE6: number; accuracyMeters?: number | null }) {
  const db = await getDb();
  if (!db) return null;
  await db.insert(riderLocations).values({ ...input, accuracyMeters: input.accuracyMeters ?? null });
  await db.update(riderProfiles).set({ lastLocationAt: new Date() }).where(eq(riderProfiles.riderOpenId, input.riderOpenId));
  return true;
}

export async function getLatestRiderLocation(riderOpenId: string) {
  const db = await getDb();
  if (!db) return null;
  const rows = await db.select().from(riderLocations).where(eq(riderLocations.riderOpenId, riderOpenId)).orderBy(desc(riderLocations.createdAt)).limit(1);
  return rows[0] ?? null;
}

export async function listLatestRiderLocations() {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select().from(riderLocations).orderBy(desc(riderLocations.createdAt)).limit(1000);
  const latest = new Map<string, typeof rows[number]>();
  for (const row of rows) if (!latest.has(row.riderOpenId)) latest.set(row.riderOpenId, row);
  return Array.from(latest.values());
}

export async function upsertRiderPushSubscription(input: { riderOpenId: string; endpoint: string; p256dh: string; auth: string }) {
  const db = await getDb();
  if (!db) return null;
  await db.insert(riderPushSubscriptions).values(input).onDuplicateKeyUpdate({ set: { riderOpenId: input.riderOpenId, p256dh: input.p256dh, auth: input.auth } });
  const rows = await db.select().from(riderPushSubscriptions).where(eq(riderPushSubscriptions.endpoint, input.endpoint)).limit(1);
  return rows[0] ?? null;
}

export async function listRiderPushSubscriptions(riderOpenIds: string[]) {
  const db = await getDb();
  if (!db || !riderOpenIds.length) return [];
  const rows = await db.select().from(riderPushSubscriptions).limit(1000);
  return rows.filter((row) => riderOpenIds.includes(row.riderOpenId));
}

export async function removeRiderPushSubscription(endpoint: string) {
  const db = await getDb();
  if (!db) return false;
  await db.delete(riderPushSubscriptions).where(eq(riderPushSubscriptions.endpoint, endpoint));
  return true;
}

export async function upsertPartnerPushSubscription(input: { ownerOpenId: string; storeId: number; installationId: string; transport: "web_push" | "fcm"; token: string; p256dh?: string | null; auth?: string | null }) {
  const db = await getDb();
  if (!db) return null;
  await db.insert(partnerPushSubscriptions).values({ ...input, p256dh: input.p256dh ?? null, auth: input.auth ?? null, alertEnabled: 1, lastSeenAt: new Date() }).onDuplicateKeyUpdate({ set: { ownerOpenId: input.ownerOpenId, storeId: input.storeId, installationId: input.installationId, transport: input.transport, p256dh: input.p256dh ?? null, auth: input.auth ?? null, alertEnabled: 1, lastSeenAt: new Date() } });
  const rows = await db.select().from(partnerPushSubscriptions).where(eq(partnerPushSubscriptions.token, input.token)).limit(1);
  return rows[0] ?? null;
}

export async function listPartnerPushSubscriptionsForRestaurant(restaurantName: string) {
  const db = await getDb();
  if (!db) return [];
  const stores = await db.select().from(partnerStores).where(eq(partnerStores.name, restaurantName)).limit(20);
  if (!stores.length) return [];
  const storeIds = new Set(stores.map((store) => store.id));
  const rows = await db.select().from(partnerPushSubscriptions).limit(1000);
  return rows.filter((row) => storeIds.has(row.storeId) && row.alertEnabled === 1);
}

export async function removePartnerPushSubscription(token: string) {
  const db = await getDb();
  if (!db) return false;
  await db.delete(partnerPushSubscriptions).where(eq(partnerPushSubscriptions.token, token));
  return true;
}

export async function createSosAlert(input: { riderOpenId: string; orderCode?: string | null; latitudeE6?: number | null; longitudeE6?: number | null; note?: string | null }) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.insert(sosAlerts).values({ ...input, orderCode: input.orderCode ?? null, latitudeE6: input.latitudeE6 ?? null, longitudeE6: input.longitudeE6 ?? null, note: input.note ?? null, status: "open" });
  const rows = await db.select().from(sosAlerts).where(eq(sosAlerts.id, Number(result[0].insertId))).limit(1);
  return rows[0] ?? null;
}

export async function listSosAlerts() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(sosAlerts).orderBy(desc(sosAlerts.updatedAt)).limit(100);
}

export async function updateSosAlert(alertId: number, patch: { status: "open" | "acknowledged" | "resolved"; actorOpenId: string }) {
  const db = await getDb();
  if (!db) return null;
  const now = new Date();
  const values = patch.status === "acknowledged" ? { status: patch.status, acknowledgedByOpenId: patch.actorOpenId, acknowledgedAt: now } : patch.status === "resolved" ? { status: patch.status, resolvedAt: now } : { status: patch.status };
  await db.update(sosAlerts).set(values).where(eq(sosAlerts.id, alertId));
  const rows = await db.select().from(sosAlerts).where(eq(sosAlerts.id, alertId)).limit(1);
  return rows[0] ?? null;
}
