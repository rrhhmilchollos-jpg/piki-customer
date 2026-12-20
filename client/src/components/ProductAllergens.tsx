import {
  MENU_ALLERGENS,
  menuAllergenCode,
  normalizeMenuAllergens,
  PENDING_ALLERGEN_INFORMATION,
  type MenuAllergens,
  type MenuAllergenCode,
} from "../../../shared/menuAllergens";
import { Bean, Carrot, CircleDot, Egg, Fish, Flower2, Milk, Nut, Shell, Snail, Sprout, Vegan, Wheat, Wine } from "lucide-react";
import type { LucideIcon } from "lucide-react";

const icons: Record<MenuAllergenCode, LucideIcon> = {
  gluten: Wheat,
  crustaceos: Shell,
  huevo: Egg,
  pescado: Fish,
  cacahuete: Nut,
  soja: Bean,
  leche: Milk,
  frutos_de_cascara: Vegan,
  apio: Carrot,
  mostaza: Sprout,
  sesamo: CircleDot,
  sulfitos: Wine,
  altramuces: Flower2,
  moluscos: Snail,
};

type ProductAllergensProps = {
  allergens?: MenuAllergens;
  showPending?: boolean;
};

/** Allergen information is informational; it never changes orderability. */
export function ProductAllergens({ allergens, showPending = true }: ProductAllergensProps) {
  const declared = normalizeMenuAllergens(allergens);
  if (!declared?.length && !showPending) return null;
  return (
    <p className="mt-2 text-xs leading-relaxed text-[#8a5a35]">
      {declared?.length ? (
        <><strong>Alérgenos declarados:</strong>{" "}
          <span className="inline-flex flex-wrap gap-x-2 gap-y-1 align-middle">
            {declared.map((value, index) => {
              const code = menuAllergenCode(value);
              const definition = code ? MENU_ALLERGENS.find(entry => entry.code === code) : undefined;
              if (!code || !definition) return <span key={`${index}-${value}`}>{value}{index < declared.length - 1 ? " · " : ""}</span>;
              const Icon = icons[code];
              const display = value === code ? definition.label : value;
              return <span key={`${index}-${value}`} className="inline-flex items-center gap-1 rounded-md bg-[#fff4be] px-1.5 py-0.5" title={definition.label} aria-label={definition.label} data-allergen-code={code}>
                <Icon size={14} aria-hidden="true" />{display}{index < declared.length - 1 ? " · " : ""}
              </span>;
            })}
          </span>
        </>
      ) : (
        PENDING_ALLERGEN_INFORMATION
      )}
    </p>
  );
}
