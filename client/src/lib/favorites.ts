import { useSyncExternalStore } from "react";

/**
 * Favoritos del cliente: se guardan en este dispositivo y las tarjetas de restaurantes y la
 * sección «Favoritos» de la cuenta leen siempre la misma fuente, así el corazón se rellena al instante.
 */
export const FAVORITES_STORAGE_KEY = "piki-favorites";
export const FAVORITES_CHANGE_EVENT = "piki:favorites-changed";

const EMPTY: readonly string[] = Object.freeze([]);
let cachedRaw: string | null | undefined;
let cachedIds: readonly string[] = EMPTY;

type StorageLike = Pick<Storage, "getItem" | "setItem">;

function browserStorage(): StorageLike | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function parseFavoriteIds(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const data = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    return Array.from(new Set(data.filter((id): id is string => typeof id === "string" && id.length > 0 && id.length <= 80))).slice(0, 200);
  } catch {
    return [];
  }
}

export function readFavoriteIds(storage: StorageLike | null = browserStorage()): readonly string[] {
  let raw: string | null = null;
  try {
    raw = storage ? storage.getItem(FAVORITES_STORAGE_KEY) : null;
  } catch {
    raw = null;
  }
  if (raw === cachedRaw) return cachedIds;
  cachedRaw = raw;
  const ids = parseFavoriteIds(raw);
  cachedIds = ids.length ? ids : EMPTY;
  return cachedIds;
}

export function toggleFavoriteId(id: string, storage: StorageLike | null = browserStorage()): boolean {
  const current = [...readFavoriteIds(storage)];
  const isFavorite = current.includes(id);
  const next = isFavorite ? current.filter(item => item !== id) : [...current, id];
  try {
    storage?.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Almacenamiento bloqueado: el corazón no puede quedarse marcado, así que no se confirma el cambio.
    return isFavorite;
  }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(FAVORITES_CHANGE_EVENT));
  return !isFavorite;
}

function subscribe(listener: () => void) {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => { if (!event.key || event.key === FAVORITES_STORAGE_KEY) listener(); };
  window.addEventListener(FAVORITES_CHANGE_EVENT, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(FAVORITES_CHANGE_EVENT, listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useFavoriteIds(): readonly string[] {
  return useSyncExternalStore(subscribe, () => readFavoriteIds(), () => EMPTY);
}
