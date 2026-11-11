/**
 * Only an actual declaration may supply allergen names. `null` is unknown;
 * legacy DTOs may omit the field. An empty list is not a safety guarantee.
 */
export type MenuAllergens = string[] | null;

export const PENDING_ALLERGEN_INFORMATION =
  "Información de alérgenos pendiente: consulta con el restaurante antes de pedir.";

/**
 * Preserve declared names, order and duplicates exactly, without inferring from
 * descriptions, ingredients, categories or modifiers. Missing/invalid data is
 * unknown, never an invented empty declaration or a partially filtered list.
 */
export function normalizeMenuAllergens(value: unknown): MenuAllergens {
  if (
    !Array.isArray(value) ||
    !value.every(name => typeof name === "string" && name.trim().length > 0)
  ) {
    return null;
  }
  return [...value];
}
