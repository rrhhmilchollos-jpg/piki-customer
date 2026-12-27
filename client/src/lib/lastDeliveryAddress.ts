import { isValidDeliveryPoint, type DeliveryPoint } from "./deliveryAddress";
import type { Municipality } from "./municipalities";

/**
 * Última dirección de entrega validada por Google Places en este dispositivo.
 *
 * Es una comodidad local para clientes sin cuenta: la próxima vez solo tienen
 * que pulsar «Usar esta dirección». Se guarda solo dirección, punto y municipio
 * (nunca coordenadas GPS ni instrucciones) y caduca a los 90 días. La dirección
 * habitual de una cuenta autenticada sigue guardándose en el servidor.
 */
export type LastDeliveryAddress = {
  address: string;
  point: DeliveryPoint;
  municipality: Municipality | null;
  savedAt: number;
};

export const LAST_DELIVERY_STORAGE_KEY = "piki-last-delivery-v1";
export const LAST_DELIVERY_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;

function storage(): Storage | null {
  try { return typeof window !== "undefined" ? window.localStorage : null; } catch { return null; }
}

function cleanMunicipality(value: unknown): Municipality | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const name = typeof record.name === "string" ? record.name.trim() : "";
  if (!name || name.length > 80) return null;
  const code = typeof record.code === "string" ? record.code : undefined;
  const province = typeof record.province === "string" ? record.province : undefined;
  return { name, ...(code ? { code } : {}), ...(province ? { province } : {}) };
}

export function readLastDeliveryAddress(now = Date.now()): LastDeliveryAddress | null {
  const store = storage();
  if (!store) return null;
  try {
    const raw = store.getItem(LAST_DELIVERY_STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<LastDeliveryAddress>;
    const address = typeof value.address === "string" ? value.address.trim() : "";
    const savedAt = Number(value.savedAt);
    if (address.length < 5 || address.length > 280 || !isValidDeliveryPoint(value.point as DeliveryPoint)) return null;
    if (!Number.isFinite(savedAt) || now - savedAt > LAST_DELIVERY_MAX_AGE_MS || savedAt > now + 60_000) return null;
    return { address, point: { latitude: Number((value.point as DeliveryPoint).latitude), longitude: Number((value.point as DeliveryPoint).longitude) }, municipality: cleanMunicipality(value.municipality), savedAt };
  } catch { return null; }
}

export function writeLastDeliveryAddress(input: { address: string; point: DeliveryPoint; municipality: Municipality | null }, now = Date.now()): void {
  const store = storage();
  const address = String(input.address || "").trim();
  if (!store || address.length < 5 || address.length > 280 || !isValidDeliveryPoint(input.point)) return;
  try {
    store.setItem(LAST_DELIVERY_STORAGE_KEY, JSON.stringify({ address, point: input.point, municipality: cleanMunicipality(input.municipality), savedAt: now }));
  } catch { /* almacenamiento lleno o bloqueado: la dirección se usa igual para este pedido */ }
}

export function clearLastDeliveryAddress(): void {
  try { storage()?.removeItem(LAST_DELIVERY_STORAGE_KEY); } catch { /* nada que hacer */ }
}
