import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { ProductCustomizer } from "../../client/src/components/ProductCustomizer";
import "../../client/src/index.css";
import type { MenuItem, ModifierSelection, Restaurant } from "../../server/catalog";

const options = [
  { id: "cola", name: "Coca-Cola", price: 0 },
  { id: "zero", name: "Coca-Cola Zero", price: 1 },
  { id: "fanta", name: "Fanta Naranja", price: 1 },
  { id: "nestea", name: "Nestea Limón", price: 1.5 },
  { id: "aquarius", name: "Aquarius", price: 1.5 },
  { id: "water", name: "Agua pequeña", price: 0 },
  { id: "paused", name: "Aquarius Naranja", price: 1, available: false },
];
const item: MenuItem = { id: "synthetic-menu", name: "Tu menú, a tu gusto", description: "Prueba local del personalizador. Producto sintético; no crea pedidos ni conecta con la API.", image: "/images/home/burger-hero.webp", price: 9.21, allergens: ["gluten", "leche", "sesamo"], modifierGroups: [
  { id: "drink", name: "Elige tu bebida", required: true, minSelections: 1, maxSelections: 1, options },
  { id: "extras", name: "¿Algo para acompañar?", minSelections: 0, maxSelections: 2, options: [{ id: "fries", name: "Patatas fritas", price: 2 }, { id: "mayo", name: "Mayonesa", price: 0 }, { id: "ketchup", name: "Salsa ketchup", price: 0.5 }] },
] };
const restaurant: Restaurant = { id: "synthetic", name: "PIKI · Partner de prueba local", menu: [item] };
function Fixture() {
  const [open, setOpen] = useState(true);
  const [saved, setSaved] = useState<{ selections: ModifierSelection[]; quantity: number; notes?: string } | null>(null);
  return <><button type="button" onClick={() => setOpen(true)}>Abrir producto de prueba</button><output data-testid="saved">{saved ? JSON.stringify(saved) : "Sin añadir"}</output>{open && <ProductCustomizer item={item} restaurant={restaurant} onClose={() => setOpen(false)} onAdd={(selections, quantity, notes) => { setSaved({ selections, quantity, notes }); setOpen(false); }} />}</>;
}
createRoot(document.getElementById("root")!).render(<Fixture />);
