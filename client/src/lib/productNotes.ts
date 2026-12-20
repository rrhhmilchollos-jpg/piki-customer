import type { ModifierSelection } from "../../../server/catalog";
import { selectionKey } from "./menu";

export const RESTAURANT_NOTE_LABEL = "¿Alguna instrucción para el restaurante? (ej. sin cebolla, salsa aparte...)";
export function normaliseProductNotes(value: unknown): string {
  return typeof value === "string" ? value.trim().slice(0, 500) : "";
}
export function basketLineKey(itemId: string, selections: ModifierSelection[], notes?: string) {
  const clean = normaliseProductNotes(notes);
  const key = selectionKey(itemId, selections);
  return clean ? `${key}:notes:${JSON.stringify(clean)}` : key;
}
