import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { Capacitor } from "@capacitor/core";

const CATALOG_EVENTS_PATH = "/api/v1/catalog/events";
const MAX_PUBLIC_FIELD_LENGTH = 200;
const READY_FALLBACK_MS = 3_000;

export function catalogEventsUrl(isNative: boolean, apiOrigin = "https://api.pikidelivery.com") {
  return `${isNative ? apiOrigin.replace(/\/$/, "") : ""}${CATALOG_EVENTS_PATH}`;
}

type UnknownRecord = Record<string, unknown>;

export type CatalogUpdatePayload = {
  restaurantId?: string;
  slug?: string;
  reason: string;
};

export type PublicCatalogEvent =
  | { type: "ready" }
  | { type: "catalog.updated"; payload: CatalogUpdatePayload };

export type CatalogEventSource = {
  onopen: ((event: Event) => void) | null;
  onerror: ((event: Event) => void) | null;
  addEventListener(type: string, listener: (event: Event) => void): void;
  close(): void;
};

export type CatalogEventSourceFactory = (url: string) => CatalogEventSource;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function publicString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed && trimmed.length <= MAX_PUBLIC_FIELD_LENGTH ? trimmed : undefined;
}

/**
 * Accepts only the documented public SSE shape. Unknown fields are deliberately
 * discarded so the public stream cannot accidentally become a client channel
 * for account, order, or payment data.
 */
export function parsePublicCatalogEvent(data: string): PublicCatalogEvent | null {
  try {
    const message: unknown = JSON.parse(data);
    if (!isRecord(message) || typeof message.type !== "string") return null;

    if (message.type === "ready") return { type: "ready" };
    if (message.type !== "catalog.updated" || !isRecord(message.payload)) return null;

    const reason = publicString(message.payload.reason);
    if (!reason) return null;

    const restaurantId = publicString(message.payload.restaurantId);
    const slug = publicString(message.payload.slug);
    return {
      type: "catalog.updated",
      payload: {
        reason,
        ...(restaurantId ? { restaurantId } : {}),
        ...(slug ? { slug } : {}),
      },
    };
  } catch {
    return null;
  }
}

function messageData(event: Event): string | null {
  return "data" in event && typeof (event as MessageEvent<unknown>).data === "string"
    ? (event as MessageEvent<string>).data
    : null;
}

/**
 * Opens the anonymous, same-origin catalogue stream. The API must treat this
 * endpoint as public; no auth token, user identifier, or account state is sent.
 * Native EventSource reconnects automatically. The ready fallback covers a
 * proxy that opens the stream but does not forward the ready frame.
 */
export function connectPublicCatalogRealtime(
  callbacks: {
    onReady: () => void;
    onCatalogUpdated: (payload: CatalogUpdatePayload) => void;
  },
  createEventSource: CatalogEventSourceFactory = (url) => new EventSource(url),
): () => void {
  if (typeof window === "undefined" || typeof window.EventSource === "undefined") {
    return () => undefined;
  }

  let closed = false;
  let readyReceived = false;
  let readyFallback: number | undefined;
  const source = createEventSource(catalogEventsUrl(Capacitor.isNativePlatform(), import.meta.env.VITE_API_URL));

  const clearReadyFallback = () => {
    if (readyFallback !== undefined) {
      window.clearTimeout(readyFallback);
      readyFallback = undefined;
    }
  };

  const revalidateAfterOpen = () => {
    clearReadyFallback();
    readyReceived = false;
    readyFallback = window.setTimeout(() => {
      readyFallback = undefined;
      if (!closed && !readyReceived) callbacks.onReady();
    }, READY_FALLBACK_MS);
  };

  const handle = (event: Event) => {
    const data = messageData(event);
    if (!data) return;
    const catalogEvent = parsePublicCatalogEvent(data);
    if (!catalogEvent) return;
    if (catalogEvent.type === "ready") {
      readyReceived = true;
      clearReadyFallback();
      callbacks.onReady();
      return;
    }
    callbacks.onCatalogUpdated(catalogEvent.payload);
  };

  source.onopen = revalidateAfterOpen;
  source.onerror = clearReadyFallback;
  // Support both named SSE events and the documented JSON `type` sent as a
  // standard message. Named frames do not reach onmessage in EventSource.
  source.addEventListener("message", handle);
  source.addEventListener("ready", handle);
  source.addEventListener("catalog.updated", handle);

  return () => {
    closed = true;
    clearReadyFallback();
    source.close();
  };
}

function catalogProcedure(queryKey: QueryKey): string | null {
  const path = queryKey[0];
  return Array.isArray(path) && path.every((segment) => typeof segment === "string")
    ? path.join(".")
    : null;
}

function catalogQueryInput(queryKey: QueryKey): UnknownRecord | null {
  const descriptor = queryKey[1];
  return isRecord(descriptor) && isRecord(descriptor.input) ? descriptor.input : null;
}

/**
 * Limits invalidation to tRPC catalogue procedures. A list result contains the
 * public menu of every matching restaurant, so every active list variant must
 * refresh. Detail and quote entries only refresh for the changed restaurant.
 */
export function matchesCatalogUpdateQuery(
  queryKey: QueryKey,
  payload?: Pick<CatalogUpdatePayload, "restaurantId" | "slug">,
): boolean {
  const procedure = catalogProcedure(queryKey);
  if (!procedure?.startsWith("catalog.") && procedure !== "order.quote") return false;

  const restaurantId = payload?.restaurantId;
  const slug = payload?.slug;
  // A removal or hidden restaurant can have no identifier. It is unsafe to
  // retain any cached catalogue record in that case.
  if (!restaurantId && !slug) return true;
  if (procedure === "catalog.list") return true;

  const input = catalogQueryInput(queryKey);
  const candidate = typeof input?.restaurantId === "string"
    ? input.restaurantId
    : typeof input?.id === "string"
      ? input.id
      : undefined;
  return candidate === restaurantId || candidate === slug;
}

export function invalidateCatalogQueries(
  queryClient: QueryClient,
  payload?: Pick<CatalogUpdatePayload, "restaurantId" | "slug">,
) {
  return queryClient.invalidateQueries({
    predicate: (query) => matchesCatalogUpdateQuery(query.queryKey, payload),
  });
}
