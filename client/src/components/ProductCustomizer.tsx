import { getMenuItemUnitPrice, isMenuItemOrderable, selectionMaximum, selectionMinimum } from "@/lib/menu";
import { selectionsAreValid } from "@/lib/customerBasket";
import { commonProductImage, illustrativeProductImage, isIllustrativeCommonProductImage } from "@/lib/productImages";
import { RESTAURANT_NOTE_LABEL } from "@/lib/productNotes";
import { Check, ImageOff, Minus, Plus, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ProductAllergens } from "./ProductAllergens";
import "./ProductCustomizer.css";
import type { MenuItem, MenuModifierGroup, ModifierSelection, Restaurant } from "../../../server/catalog";

const money = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });

type ProductCustomizerProps = {
  item: MenuItem;
  restaurant: Restaurant;
  onClose: () => void;
  onAdd: (selections: ModifierSelection[], quantity: number, notes?: string) => void;
};

function groupHint(group: MenuModifierGroup, selectedCount: number) {
  const minimum = selectionMinimum(group);
  const maximum = selectionMaximum(group);
  if (selectedCount < minimum) {
    const missing = minimum - selectedCount;
    return `Falta${missing === 1 ? "" : "n"} ${missing} ${missing === 1 ? "selección" : "selecciones"}`;
  }
  if (minimum > 0 && maximum === minimum) return `Elige ${minimum} opción${minimum === 1 ? "" : "es"}`;
  return minimum > 0 ? `Mínimo ${minimum} · máximo ${maximum}` : `Opcional · máximo ${maximum}`;
}

/** Own photos win. A category reference is never presented as the actual merchant dish. */
function ProductPhoto({ name, image, hero = false, reference }: { name: string; image?: string; hero?: boolean; reference?: string }) {
  const automatic = commonProductImage(name);
  const [failed, setFailed] = useState<string[]>([]);
  const source = [image, automatic, reference].find(candidate => candidate && !failed.includes(candidate));
  const illustrative = Boolean(source && (source === reference || isIllustrativeCommonProductImage(source)));
  return (
    <span className={`product-customizer-photo ${hero ? "product-customizer-hero" : ""} ${illustrative || (hero && image === source) ? "is-food-photo" : ""}`}>
      {source ? <img src={source} alt={illustrative ? "Fotografía gastronómica ilustrativa" : hero ? `Imagen de ${name}` : ""} loading={hero ? "eager" : "lazy"} decoding="async" onError={() => setFailed(current => [...current, source])} /> : <span className="product-customizer-no-photo"><ImageOff aria-hidden="true" /><span>{hero ? "Fotografía no disponible" : ""}</span></span>}
      {illustrative && <span className="product-customizer-photo-caption">Fotografía ilustrativa</span>}
    </span>
  );
}

export function ProductCustomizer({ item, restaurant, onClose, onAdd }: ProductCustomizerProps) {
  const [selected, setSelected] = useState<Record<string, string[]>>({});
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState("");
  const dialog = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const id = useId();
  const groups = item.modifierGroups ?? [];
  const selections = useMemo<ModifierSelection[]>(() => groups.map(group => ({ groupId: group.id, optionIds: selected[group.id] ?? [] })), [groups, selected]);
  const unitPrice = getMenuItemUnitPrice(item, selections);
  const totalPrice = Math.round(unitPrice * 100) * quantity / 100;
  const priceValid = Number.isFinite(unitPrice) && unitPrice >= 0;
  const isValid = priceValid && selectionsAreValid(item, selections);
  const orderable = isMenuItemOrderable(item);
  const invalidGroups = groups.filter(group => !selectionsAreValid({ ...item, modifierGroups: [group] }, [{ groupId: group.id, optionIds: selected[group.id] ?? [] }]));
  const validationMessage = !orderable ? "Este producto no está disponible actualmente."
    : !priceValid ? "No se pudo confirmar el precio. Revisa la carta antes de añadirlo."
      : `Revisa las opciones de ${invalidGroups.map(group => group.name).join(", ") || "este producto"} para continuar.`;

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement as HTMLElement | null;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); onClose(); }
      if (event.key !== "Tab") return;
      const controls = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), a[href]') ?? []);
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.body.style.overflow = "hidden";
    closeButton.current?.focus({ preventScroll: true });
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, [onClose]);

  const setOption = (group: MenuModifierGroup, optionId: string) => {
    if (!isMenuItemOrderable(item) || !group.options.some(option => option.id === optionId && option.available !== false)) return;
    const maximum = selectionMaximum(group);
    setSelected(current => {
      const ids = current[group.id] ?? [];
      if (ids.includes(optionId)) {
        if (maximum === 1 && selectionMinimum(group) > 0) return current;
        return { ...current, [group.id]: ids.filter(value => value !== optionId) };
      }
      if (maximum === 1) return { ...current, [group.id]: [optionId] };
      return ids.length < maximum ? { ...current, [group.id]: [...ids, optionId] } : current;
    });
  };

  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="product-customizer-overlay" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={dialog} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} className="product-customizer-dialog">
        <header className="product-customizer-header">
          <div><span className="product-customizer-brand">PIKI</span><span className="product-customizer-eyebrow">A tu gusto</span></div>
          <button ref={closeButton} type="button" onClick={onClose} aria-label="Cerrar configurador" className="product-customizer-close"><X aria-hidden="true" size={21} /></button>
        </header>
        <div className="product-customizer-body">
          <div className="product-customizer-scroll">
            <div className="product-customizer-intro">
              <ProductPhoto key={`${item.id}:${item.image ?? ""}`} name={item.name} image={item.image} hero reference={illustrativeProductImage(item.name, item.description, restaurant.cuisine)} />
              <div className="product-customizer-description">
                <p className="product-customizer-restaurant">{restaurant.name}</p>
                <h2 id={`${id}-title`}>{item.name}</h2>
                {item.description && <p className="product-customizer-copy">{item.description}</p>}
                <p className="product-customizer-base">{money.format(item.price)} <span>precio base</span></p>
                <ProductAllergens allergens={item.allergens} />
              </div>
            </div>
            <main className="product-customizer-options">
              {groups.map(group => {
                const chosen = selected[group.id] ?? [];
                const maximum = selectionMaximum(group);
                const minimum = selectionMinimum(group);
                const singleChoice = maximum === 1;
                const hintId = `${id}-${group.id}-hint`;
                const staleSelection = chosen.some(optionId => !group.options.some(option => option.id === optionId && option.available !== false));
                return <fieldset key={group.id} className="product-customizer-group" aria-describedby={hintId}>
                  <legend><span>{group.name}</span><span className={`product-customizer-badge ${minimum > 0 ? "is-required" : ""}`}>{minimum > 0 ? "Obligatorio" : "Opcional"}</span></legend>
                  {group.description && <p className="product-customizer-group-description">{group.description}</p>}
                  <p id={hintId} className={`product-customizer-hint ${staleSelection || chosen.length < minimum ? "is-missing" : ""}`}>{staleSelection ? "Una opción seleccionada ya no está disponible. Elige de nuevo." : groupHint(group, chosen.length)} · {chosen.length} seleccionada{chosen.length === 1 ? "" : "s"}</p>
                  <div className="product-customizer-rows">
                    {minimum === 0 && <label className={`product-customizer-option is-empty ${chosen.length === 0 ? "is-selected" : ""}`}>
                      <span className="product-customizer-option-copy"><strong>Sin extras</strong><span>Gratis</span></span>
                      <input type={singleChoice ? "radio" : "checkbox"} name={`${id}-${group.id}`} checked={chosen.length === 0} disabled={!orderable} onChange={() => setSelected(current => ({ ...current, [group.id]: [] }))} />
                    </label>}
                    {group.options.map(option => {
                      const active = chosen.includes(option.id);
                      const unavailable = option.available === false;
                      const atMaximum = !singleChoice && !active && chosen.length >= maximum;
                      return <label key={option.id} className={`product-customizer-option ${active ? "is-selected" : ""} ${unavailable || atMaximum || !orderable ? "is-disabled" : ""}`}>
                        <ProductPhoto key={`${option.id}:${option.image ?? ""}`} name={option.name} image={option.image} />
                        <span className="product-customizer-option-copy"><strong>{option.name}</strong>{option.description && <span className="product-customizer-option-description">{option.description}</span>}<span className={unavailable ? "is-unavailable" : "product-customizer-supplement"}>{unavailable ? "No disponible" : option.price ? `+${money.format(option.price)}` : "Gratis"}</span></span>
                        <input type={singleChoice ? "radio" : "checkbox"} name={`${id}-${group.id}`} value={option.id} checked={active} disabled={unavailable || !orderable || atMaximum} onChange={() => setOption(group, option.id)} />
                        {active && <Check className="product-customizer-selected-check" size={13} aria-hidden="true" />}
                      </label>;
                    })}
                  </div>
                </fieldset>;
              })}
              <label className="product-customizer-notes" htmlFor={`${id}-notes`}><span>{RESTAURANT_NOTE_LABEL}</span><textarea id={`${id}-notes`} value={notes} onChange={event => setNotes(event.target.value)} maxLength={500} rows={3} placeholder="Escribe aquí tus indicaciones (opcional)" /><small>{notes.length}/500 · Sujeto a las posibilidades del restaurante.</small></label>
              <a className="product-customizer-credits" href="/images/customizer/sources.html" target="_blank" rel="noreferrer">Créditos de las fotografías de referencia</a>
            </main>
          </div>
        </div>
        <footer className="product-customizer-footer">
          {!isValid && <p className="product-customizer-validation" role="status">{validationMessage}</p>}
          <div className="product-customizer-actions">
            <div className="product-customizer-quantity" role="group" aria-label="Cantidad">
              <button type="button" aria-label="Restar cantidad" disabled={quantity <= 1} onClick={() => setQuantity(value => Math.max(1, value - 1))}><Minus size={17} aria-hidden="true" /></button>
              <output aria-live="polite" aria-label="Unidades">{quantity}</output>
              <button type="button" aria-label="Sumar cantidad" disabled={quantity >= 20} onClick={() => setQuantity(value => Math.min(20, value + 1))}><Plus size={17} aria-hidden="true" /></button>
            </div>
            <button type="button" className="product-customizer-add" disabled={!isValid} onClick={() => { if (isValid && selectionsAreValid(item, selections)) onAdd(selections, quantity, notes.trim()); }}><span aria-live="polite">{priceValid ? `Añadir · ${money.format(totalPrice)}` : "Precio no disponible"}</span></button>
          </div>
        </footer>
      </section>
    </div>, document.body
  );
}
