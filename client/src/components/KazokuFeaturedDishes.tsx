import { Plus, Store } from "lucide-react";
import type { MenuItem, Restaurant } from "../../../server/catalog";
import { getRestaurantUnavailableLabel, isRestaurantOrderable } from "@shared/catalogAvailability";
import { isMenuItemOrderable } from "@/lib/menu";

const KAZOKU_XATIVA_ID = "6af3dac6508226eb18543af6";
const KAZOKU_HIGHLIGHT_IDS = [
  "kazoku-102", // Mango y aguacate: uramaki de fruta
  "kazoku-11",  // Tempura de gambas
  "kazoku-104", // Tempura de gamba, cebolla frita y queso
  "kazoku-109", // Rollo frito de tempura de gamba y aguacate
  "kazoku-110", // Rollo de tempura de gamba, aguacate y queso
  "kazoku-116", // Aguacate y tempura de gambas
] as const;

function normalized(value: string | undefined) {
  return (value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleLowerCase("es-ES");
}

export function kazokuProductPhoto(item: MenuItem) {
  if (item.image?.trim()) return item.image;
  const sourceCode = item.id.match(/^kazoku-(\d+)$/)?.[1];
  return sourceCode ? `/catalog/kazoku/v20261112/kazoku-${sourceCode}.jpg` : undefined;
}

export function selectKazokuFeaturedDishes(restaurants: readonly Restaurant[]) {
  const restaurant = restaurants.find(candidate =>
    candidate.id === KAZOKU_XATIVA_ID &&
    normalized(candidate.name).includes("kazoku") &&
    normalized(candidate.locality) === "xativa"
  );
  if (!restaurant) return null;

  const itemsById = new Map(restaurant.menu.map(item => [item.id, item]));
  const items = KAZOKU_HIGHLIGHT_IDS.flatMap(id => {
    const item = itemsById.get(id);
    return item && isMenuItemOrderable(item) && !item.modifierGroups?.length && kazokuProductPhoto(item)
      ? [item]
      : [];
  });
  return items.length ? { restaurant, items } : null;
}

export function KazokuFeaturedDishes({
  restaurants,
  onAdd,
}: {
  restaurants: readonly Restaurant[];
  onAdd: (restaurant: Restaurant, item: MenuItem) => void;
}) {
  const selection = selectKazokuFeaturedDishes(restaurants);
  if (!selection) return null;

  const { restaurant, items } = selection;
  const orderable = isRestaurantOrderable(restaurant);
  const money = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

  return (
    <section aria-labelledby="kazoku-featured-title" className="mt-10 rounded-[1.8rem] border border-[#eadfce] bg-[#fffaf0] p-4 sm:p-6">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-1 inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.16em] text-[#bd4f2e]"><Store className="h-3.5 w-3.5" aria-hidden="true" /> Kazoku Xàtiva</p>
          <h2 id="kazoku-featured-title" className="font-display text-2xl font-semibold tracking-[-0.04em] text-[#171715] sm:text-3xl">Sushi de fruta y tempuras</h2>
          <p className="mt-1 text-sm text-[#68746a]">Platos seleccionados de la carta publicada de Kazoku.</p>
        </div>
        {!orderable && <p role="status" className="max-w-lg rounded-xl bg-white px-3 py-2 text-xs font-semibold text-[#79533a]">La carta y las fotos están publicadas, pero Kazoku no admite pedidos ahora. Añadir se habilitará cuando el catálogo operativo confirme la compra.</p>}
      </div>
      <div className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 pb-2 sm:grid sm:grid-cols-2 sm:overflow-visible lg:grid-cols-3">
        {items.map(item => {
          const image = kazokuProductPhoto(item)!;
          const canAdd = orderable && isMenuItemOrderable(item);
          return (
            <article key={item.id} className="w-[76vw] max-w-[290px] shrink-0 snap-start overflow-hidden rounded-2xl border border-[#e9dfd5] bg-white shadow-[0_8px_20px_rgba(54,42,31,.05)] sm:w-auto sm:max-w-none">
              <img src={image} alt={item.name} className="h-40 w-full object-cover" loading="lazy" decoding="async" />
              <div className="p-4">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#b15b37]">{item.category || "Kazoku"}</p>
                <h3 className="mt-1 min-h-10 text-sm font-extrabold leading-snug text-[#263229]">{item.name}</h3>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-[#263229]">{money.format(item.price)}</span>
                  <button
                    type="button"
                    disabled={!canAdd}
                    onClick={() => onAdd(restaurant, item)}
                    aria-label={canAdd ? `Añadir ${item.name} de Kazoku Xàtiva` : `Pedidos no disponibles de Kazoku Xàtiva`}
                    title={!canAdd ? getRestaurantUnavailableLabel(restaurant) : undefined}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#FFD72E] px-3 py-2 text-xs font-extrabold text-[#171715] transition hover:bg-[#E8C600] disabled:cursor-not-allowed disabled:bg-[#ebe6dc] disabled:text-[#77746d]"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Añadir
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
