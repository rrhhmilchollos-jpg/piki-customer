import type { ModifierSelection, Restaurant } from "../../../server/catalog";
import { emptyBasket, selectionsAreValid, type CartLine, type CustomerBasket } from "./customerBasket";
import { getMenuItemUnitPrice, normaliseSelections } from "./menu";
import { basketLineKey, normaliseProductNotes } from "./productNotes";

/**
 * La cesta del cliente sobrevive a recargas, al segundo plano y a reinicios de la app.
 * Solo se guardan identificadores, cantidades y notas: los precios y la disponibilidad se
 * vuelven a leer siempre del catálogo actual, nunca de lo que había guardado.
 */
export const BASKET_STORAGE_KEY = "piki-basket-v1";
export const BASKET_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export type StoredBasket = {
  version: 1;
  savedAt: number;
  restaurantId: string;
  lines: Array<{ itemId: string; selections: ModifierSelection[]; quantity: number; notes?: string }>;
};

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStorage(): StorageLike | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function serializeBasket(basket: CustomerBasket, now = Date.now()): StoredBasket | null {
  if (!basket.restaurant || !basket.lines.length) return null;
  return {
    version: 1,
    savedAt: now,
    restaurantId: basket.restaurant.id,
    lines: basket.lines.map(line => ({ itemId: line.item.id, selections: normaliseSelections(line.selections), quantity: line.quantity, ...(normaliseProductNotes(line.notes) ? { notes: normaliseProductNotes(line.notes) } : {}) })),
  };
}

function parseSelections(value: unknown): ModifierSelection[] | null {
  if (!Array.isArray(value)) return null;
  const selections: ModifierSelection[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") return null;
    const { groupId, optionIds } = entry as { groupId?: unknown; optionIds?: unknown };
    if (typeof groupId !== "string" || !Array.isArray(optionIds) || !optionIds.every(id => typeof id === "string")) return null;
    selections.push({ groupId, optionIds: optionIds as string[] });
  }
  return selections;
}

export function parseStoredBasket(raw: string | null, now = Date.now()): StoredBasket | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as Partial<StoredBasket>;
    if (data?.version !== 1 || typeof data.restaurantId !== "string" || !data.restaurantId) return null;
    if (typeof data.savedAt !== "number" || now - data.savedAt > BASKET_MAX_AGE_MS || data.savedAt - now > 60_000) return null;
    if (!Array.isArray(data.lines) || !data.lines.length || data.lines.length > 60) return null;
    const lines: StoredBasket["lines"] = [];
    for (const line of data.lines) {
      const selections = parseSelections(line?.selections);
      if (!line || typeof line.itemId !== "string" || !selections || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 20) return null;
      if (line.notes !== undefined && (typeof line.notes !== "string" || line.notes.length > 500)) return null;
      const notes = normaliseProductNotes(line.notes);
      lines.push({ itemId: line.itemId, selections, quantity: line.quantity, ...(notes ? { notes } : {}) });
    }
    return { version: 1, savedAt: data.savedAt, restaurantId: data.restaurantId, lines };
  } catch {
    return null;
  }
}

export function readStoredBasket(storage: StorageLike | null = browserStorage(), now = Date.now()): StoredBasket | null {
  if (!storage) return null;
  try {
    const stored = parseStoredBasket(storage.getItem(BASKET_STORAGE_KEY), now);
    if (!stored && storage.getItem(BASKET_STORAGE_KEY)) storage.removeItem(BASKET_STORAGE_KEY);
    return stored;
  } catch {
    return null;
  }
}

export function writeStoredBasket(basket: CustomerBasket, storage: StorageLike | null = browserStorage(), now = Date.now()) {
  if (!storage) return;
  try {
    const stored = serializeBasket(basket, now);
    if (stored) storage.setItem(BASKET_STORAGE_KEY, JSON.stringify(stored));
    else storage.removeItem(BASKET_STORAGE_KEY);
  } catch {
    // Navegación privada o almacenamiento lleno: la cesta sigue funcionando en memoria.
  }
}

export type RestoredBasket =
  | { status: "restored"; basket: CustomerBasket }
  | { status: "empty" }
  | { status: "waiting" };

/**
 * Reconstruye la cesta con el catálogo actual. Si el restaurante aún no está en la lista
 * (por ejemplo, el catálogo se filtró por zona) devuelve «waiting» para reintentarlo después.
 * Los productos retirados o con opciones que ya no existen se descartan; los precios son los vigentes.
 */
export function restoreStoredBasket(stored: StoredBasket, published: readonly Restaurant[]): RestoredBasket {
  const restaurant = published.find(candidate => candidate.id === stored.restaurantId);
  if (!restaurant) return { status: "waiting" };
  const lines: CartLine[] = [];
  for (const saved of stored.lines) {
    const item = restaurant.menu.find(candidate => candidate.id === saved.itemId);
    if (!item || !selectionsAreValid(item, saved.selections)) continue;
    const unitPrice = getMenuItemUnitPrice(item, saved.selections);
    if (!Number.isFinite(unitPrice) || unitPrice < 0) continue;
    const notes = normaliseProductNotes(saved.notes);
    const key = basketLineKey(item.id, saved.selections, notes);
    const existing = lines.find(line => line.key === key);
    if (existing) { existing.quantity = Math.min(20, existing.quantity + saved.quantity); continue; }
    lines.push({ key, item, selections: normaliseSelections(saved.selections), quantity: saved.quantity, unitPrice, ...(notes ? { notes } : {}) });
  }
  return lines.length ? { status: "restored", basket: { restaurant, lines } } : { status: "empty" };
}

export { emptyBasket };
