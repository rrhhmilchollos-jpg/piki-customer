import {
  normalizeMenuAllergens,
  PENDING_ALLERGEN_INFORMATION,
  type MenuAllergens,
} from "../../../shared/menuAllergens";

type ProductAllergensProps = {
  allergens?: MenuAllergens;
};

/** Allergen information is informational; it never changes orderability. */
export function ProductAllergens({ allergens }: ProductAllergensProps) {
  const declared = normalizeMenuAllergens(allergens);
  return (
    <p className="mt-2 text-xs leading-relaxed text-[#8a5a35]">
      {declared?.length ? (
        <><strong>Alérgenos declarados:</strong> {declared.join(" · ")}</>
      ) : (
        PENDING_ALLERGEN_INFORMATION
      )}
    </p>
  );
}
