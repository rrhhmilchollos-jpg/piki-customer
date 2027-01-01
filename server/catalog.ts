import {
  isRestaurantComingSoon,
  isRestaurantOrderable,
  type CatalogAvailabilityStatus,
  type CatalogOnboardingStatus,
} from "../shared/catalogAvailability";

import type { MenuAllergens } from "../shared/menuAllergens";

export { isRestaurantComingSoon, isRestaurantOrderable };

export type MenuModifierOption = {
  id: string;
  name: string;
  price: number;
  available?: boolean;
  description?: string;
  image?: string;
};

export type MenuModifierGroup = {
  id: string;
  name: string;
  description?: string;
  required?: boolean;
  minSelections?: number;
  maxSelections?: number;
  options: MenuModifierOption[];
};

export type MenuItem = {
  id: string;
  name: string;
  description: string;
  price: number;
  available?: boolean;
  orderable?: boolean;
  /** Producto de una ficha local: se solicita a PIKI y no promete precio fijo. */
  requestOnly?: boolean;
  category?: string;
  image?: string;
  /** Null/omitted means unknown; an empty declaration is not an allergen-free claim. */
  allergens?: MenuAllergens;
  vegetarian?: boolean;
  popular?: boolean;
  modifierGroups?: MenuModifierGroup[];
};

export type OpeningHourSlot = {
  open?: string;
  close?: string;
  closed?: boolean;
};

export type OpeningHoursDay = OpeningHourSlot & {
  morning?: OpeningHourSlot;
  afternoon?: OpeningHourSlot;
  evening?: OpeningHourSlot;
};

export type OpeningHoursInterval = { open: string; close: string; endsNextDay?: boolean };
export type OpeningHoursOverride = { date: string; endDate?: string; closed: boolean; intervals: OpeningHoursInterval[] };
export type PartnerOpeningHours = {
  openingHours?: Record<string, OpeningHoursDay>;
  timeZone?: string;
  regularHours?: Record<string, OpeningHoursInterval[]>;
  hourOverrides?: OpeningHoursOverride[];
  /** An upstream schedule contained unreadable data; derived signals must fail closed. */
  hasInvalidOpeningHours?: boolean;
  cashCardGuaranteeRequired?: boolean;
};

/** Public restaurant shape consumed by the cliente catalogue API. */
export type Restaurant = {
  id: string;
  name: string;
  slug?: string;
  localityCode?: string;
  provinceCode?: string;
  province?: string;
  priceIncludesCommission?: boolean;
  postalCode?: string;
  locality?: string;
  /** Public listing mode: transactional partner or local directory listing. */
  listingType?: string | null;
  fulfillmentMode?: "partner_delivery" | "assisted_purchase";
  fulfillmentModel?: "partner_managed" | "rider_purchase";
  /** Public capabilities, supplied by the central payment policy. */
  paymentMethods?: string[];
  allowedPaymentMethods?: string[];
  bizumOnly?: boolean;
  /** Explicit central policy; absent means card guarantee is still required. */
  cashCardGuaranteeRequired?: boolean;
  /** Reserved for the two founding Gold partners of PIKI. */
  goldFounder?: boolean;
  cuisine?: string;
  category?: string;
  tagline?: string;
  eta?: string;
  /** Canonical public ETA range in minutes, when published by the API. */
  etaMinutes?: [number, number] | null;
  fee?: number;
  /** Canonical public minimum order amount in cents. */
  minimumOrderCents?: number | null;
  rating?: number;
  reviews?: number;
  promoted?: boolean;
  image?: string;
  /** Public logo supplied by the canonical catalogue, when the partner has one. */
  logoUrl?: string;
  accent?: string;
  address?: string;
  phone?: string;
  /** Partner hours are published by the central catalogue; Cliente must not recreate them locally. */
  partnerProfile?: PartnerOpeningHours;
  /** Canonical operational availability published with the public catalogue. */
  isOpen?: boolean;
  withinHours?: boolean;
  canOrder?: boolean;
  reason?: string;
  /** Transitional API fields retained while older public catalogue records migrate. */
  orderable?: boolean;
  availabilityLabel?: string;
  menu: MenuItem[];
  /** Visible lifecycle signals from the canonical public catalogue. */
  availabilityStatus?: CatalogAvailabilityStatus;
  /** Public "coming soon" announcement from the canonical catalogue. */
  upcomingMessage?: string;
  isActive?: boolean;
  onboardingStatus?: CatalogOnboardingStatus;
  commissionRateBps?: number;
  goldenFounder?: boolean;
  goldenFounderLabel?: string;
  freeDeliveryEligible?: boolean;
  freeDeliveryOrdersRemaining?: number;
  /** Only PIKI can enable cash; absent or false means online payment only. */
  cashPaymentsEnabled?: boolean;
};

export type ModifierSelection = {
  groupId: string;
  optionIds: string[];
};

export type CheckoutLine = {
  id: string;
  quantity: number;
  selections?: ModifierSelection[];
};

export type QuotedSelection = {
  groupId: string;
  groupName: string;
  optionId: string;
  optionName: string;
  unitCents: number;
};

export type OrderQuote = {
  partnerSubtotalCents: number;
  commissionCents: number;
  subtotalCents: number;
  deliveryCents: number;
  serviceCents: number;
  totalCents: number;
  displayLines: Array<{
    itemId: string;
    name: string;
    quantity: number;
    partnerUnitCents: number;
    unitCents: number;
    selections: QuotedSelection[];
  }>;
};

const heroImage = "/manus-storage/mesago-hero_6c5f0245.jpg";
const bowlImage = "/manus-storage/mesago-bowl_0c8f947b.jpg";
const pizzaImage = "/manus-storage/mesago-pizza_52125c0e.jpg";

/**
 * Reference retail prices: the non-promotional Xàtiva Glovo menu checked on 2026-10-03.
 * These are configurable option prices, never client-provided amounts.
 */
const mealAddOns: MenuModifierGroup[] = [
  {
    id: "side",
    name: "Añade un complemento",
    description: "Opcional · puedes elegir uno",
    maxSelections: 1,
    options: [
      { id: "fries", name: "Patatas fritas con salsa", price: 2.7 },
      { id: "bravas", name: "Patatas bravas con salsa", price: 3.45 },
      { id: "deluxe", name: "Patatas deluxe con salsa", price: 3.45 },
      { id: "nuggets", name: "Nuggets de pollo (5 uds.)", price: 6.2 },
    ],
  },
  {
    id: "drink",
    name: "Añade una bebida",
    description: "Opcional · puedes elegir una",
    maxSelections: 1,
    options: [
      { id: "water-small", name: "Agua pequeña", price: 1.35 },
      { id: "coca-cola", name: "Coca-Cola", price: 2.1 },
      { id: "coca-cola-zero", name: "Coca-Cola Zero", price: 2.1 },
      { id: "fanta-orange", name: "Fanta Naranja", price: 2.1 },
      { id: "nestea-lemon", name: "Nestea Limón", price: 2.35 },
      { id: "aquarius", name: "Aquarius", price: 2.35 },
    ],
  },
];

export const restaurants: Restaurant[] = [
  {

    id: "solera",
    name: "Solera Cocina Viva",
    cuisine: "Mediterránea · Tapas",
    category: "Mediterránea",
    tagline: "Producto local, fuego lento y mucho verde.",
    eta: "18–28 min",
    fee: 3.99,
    rating: 4.8,
    reviews: 182,
    promoted: true,
    image: heroImage,
    accent: "#315B3F",
    menu: [
      {
        id: "solera-1",
        name: "Berenjena ahumada",
        description: "Miel de romero, yogur cítrico y avellana.",
        price: 9.5,
        vegetarian: true,
        popular: true,
        modifierGroups: mealAddOns,
      },
      {
        id: "solera-2",
        name: "Pollo al limón",
        description: "Patatas bravas, alioli suave y hierbas frescas.",
        price: 13.9,
        modifierGroups: mealAddOns,
      },
      {
        id: "solera-3",
        name: "Ensalada de tomate",
        description: "Tomate de temporada, stracciatella y albahaca.",
        price: 10.5,
        vegetarian: true,
        modifierGroups: mealAddOns,
      },
      {
        id: "solera-4",
        name: "Tarta vasca",
        description: "Queso cremoso, sal marina y aceite de oliva.",
        price: 6.5,
        vegetarian: true,
        modifierGroups: mealAddOns,
      },
    ],
  },
  {
    id: "taller-verde",
    name: "Taller Verde",
    cuisine: "Vegana · Bowls",
    category: "Vegana",
    tagline: "Bowls que viajan bien y saben mejor.",
    eta: "22–32 min",
    fee: 3.99,
    rating: 4.9,
    reviews: 96,
    image: bowlImage,
    accent: "#5D7C3D",
    menu: [
      {
        id: "verde-1",
        name: "Bowl umami",
        description: "Arroz integral, shiitake, edamame y sésamo tostado.",
        price: 12.9,
        vegetarian: true,
        popular: true,
        modifierGroups: mealAddOns,
      },
      {
        id: "verde-2",
        name: "Bowl de temporada",
        description: "Verduras asadas, boniato y salsa tahini-limón.",
        price: 11.9,
        vegetarian: true,
        modifierGroups: mealAddOns,
      },
      {
        id: "verde-3",
        name: "Hummus de remolacha",
        description: "Pan plano tibio, crudités y za’atar.",
        price: 7.5,
        vegetarian: true,
        modifierGroups: mealAddOns,
      },
      {
        id: "verde-4",
        name: "Té melocotón",
        description: "Té negro infusionado con melocotón natural.",
        price: 3.2,
        vegetarian: true,
        modifierGroups: mealAddOns,
      },
    ],
  },
  {
    id: "forno-rossi",
    name: "Forno Rossi",
    cuisine: "Pizza · Italiana",
    category: "Pizza",
    tagline: "Masa de 48 horas, borde alto, sin prisa.",
    eta: "25–35 min",
    fee: 3.99,
    rating: 4.7,
    reviews: 241,
    promoted: true,
    image: pizzaImage,
    accent: "#B84A2F",
    menu: [
      {
        id: "rossi-1",
        name: "Margherita DOP",
        description: "Tomate San Marzano, fior di latte y albahaca.",
        price: 11.9,
        vegetarian: true,
        popular: true,
        modifierGroups: mealAddOns,
      },
      {
        id: "rossi-2",
        name: "Diavola",
        description: "Salami picante, mozzarella y miel de chile.",
        price: 13.5,
        modifierGroups: mealAddOns,
      },
      {
        id: "rossi-3",
        name: "Zucca",
        description: "Calabaza asada, gorgonzola y nuez.",
        price: 13.9,
        vegetarian: true,
        modifierGroups: mealAddOns,
      },
      {
        id: "rossi-4",
        name: "Tiramisú",
        description: "Mascarpone, café y cacao intenso.",
        price: 6.8,
        vegetarian: true,
        modifierGroups: mealAddOns,
      },
    ],
  },
  {
    id: "nori-club",
    name: "Nori Club",
    cuisine: "Japonesa · Sushi",
    category: "Japonesa",
    tagline: "Sushi diario, cortes limpios, sabores honestos.",
    eta: "28–38 min",
    fee: 3.99,
    rating: 4.8,
    reviews: 129,
    image: bowlImage,
    accent: "#213E45",
    menu: [
      {
        id: "nori-1",
        name: "Maki salmón",
        description: "8 piezas de salmón, aguacate y sésamo.",
        price: 10.9,
        popular: true,
        modifierGroups: mealAddOns,
      },
      {
        id: "nori-2",
        name: "Tartar de atún",
        description: "Atún, cítricos, pepino y crujiente de arroz.",
        price: 13.5,
        modifierGroups: mealAddOns,
      },
      {
        id: "nori-3",
        name: "Gyozas de verduras",
        description: "6 piezas, ponzu y aceite de cebollino.",
        price: 7.9,
        vegetarian: true,
        modifierGroups: mealAddOns,
      },
      {
        id: "nori-4",
        name: "Mochi de mango",
        description: "Dos piezas de helado cremoso de mango.",
        price: 5.9,
        vegetarian: true,
        modifierGroups: mealAddOns,
      },
    ],
  },
  {
    id: "brasa-callejera",
    name: "Brasa Callejera",
    cuisine: "Hamburguesas · Americana",
    category: "Hamburguesas",
    tagline: "Smash burgers y patatas para compartir.",
    eta: "16–26 min",
    fee: 3.99,
    rating: 4.6,
    reviews: 314,
    image: heroImage,
    accent: "#913D2B",
    menu: [
      {
        id: "brasa-1",
        name: "La Clásica",
        description: "Doble smash, cheddar, pepinillo y salsa de la casa.",
        price: 12.5,
        popular: true,
        modifierGroups: mealAddOns,
      },
      {
        id: "brasa-2",
        name: "Crispy chicken",
        description: "Pollo crujiente, coleslaw, encurtidos y mayo picante.",
        price: 11.9,
        modifierGroups: mealAddOns,
      },
      {
        id: "brasa-3",
        name: "Patatas con parmesano",
        description: "Patatas finas, parmesano, limón y perejil.",
        price: 5.5,
        vegetarian: true,
        modifierGroups: mealAddOns,
      },
      {
        id: "brasa-4",
        name: "Cookie caliente",
        description: "Chocolate negro y sal marina.",
        price: 4.9,
        vegetarian: true,
        modifierGroups: mealAddOns,
      },
    ],
  },
  {
    id: "miga-dulce",
    name: "Miga Dulce",
    cuisine: "Desayuno · Pastelería",
    category: "Desayuno",
    tagline: "Café de especialidad y bollería recién hecha.",
    eta: "14–24 min",
    fee: 3.99,
    rating: 4.9,
    reviews: 74,
    image: pizzaImage,
    accent: "#B36D35",
    menu: [
      {
        id: "miga-1",
        name: "Tostada de ricotta",
        description: "Ricotta batida, miel, pistacho y cítricos.",
        price: 7.9,
        vegetarian: true,
        popular: true,
        modifierGroups: mealAddOns,
      },
      {
        id: "miga-2",
        name: "Croissant de almendra",
        description: "Hojaldre, crema de almendra y azúcar glas.",
        price: 3.8,
        vegetarian: true,
        modifierGroups: mealAddOns,
      },
      {
        id: "miga-3",
        name: "Flat white",
        description: "Café de especialidad y leche texturizada.",
        price: 2.9,
        vegetarian: true,
        modifierGroups: mealAddOns,
      },
      {
        id: "miga-4",
        name: "Zumo de naranja",
        description: "Exprimido al momento.",
        price: 3.5,
        vegetarian: true,
        modifierGroups: mealAddOns,
      },
    ],
  },
  {
    id: "piki-market-xativa",
    name: "PIKI Market Xàtiva",
    cuisine: "Supermercado · Alimentación",
    category: "Supermercados",
    tagline: "Compra diaria, despensa y frescos en un solo pedido.",
    eta: "25–40 min",
    fee: 2.49,
    rating: 4.7,
    reviews: 58,
    promoted: true,
    image: bowlImage,
    accent: "#3E733C",
    menu: [
      { id: "market-1", name: "Cesta de fruta de temporada", description: "Selección aproximada de 1,5 kg según disponibilidad.", price: 7.95, vegetarian: true, popular: true },
      { id: "market-2", name: "Pack despensa esencial", description: "Leche, huevos, pasta, arroz y aceite de girasol.", price: 14.9 },
      { id: "market-3", name: "Agua mineral · 6 × 1,5 L", description: "Pack de agua mineral para el hogar.", price: 3.95 },
      { id: "market-4", name: "Pack limpieza hogar", description: "Lavavajillas, multiusos, bayetas y bolsas.", price: 11.5 },
    ],
  },
  {
    id: "parafarmacia-piki",
    name: "PIKI Parafarmacia",
    cuisine: "Farmacia · Parafarmacia sin receta",
    category: "Farmacias",
    tagline: "Cuidado personal y primeros auxilios sin subir documentación.",
    eta: "25–40 min",
    fee: 2.49,
    rating: 4.8,
    reviews: 41,
    image: heroImage,
    accent: "#246175",
    menu: [
      { id: "pharma-1", name: "Kit primeros auxilios", description: "Tiritas, gasas, desinfectante y esparadrapo.", price: 9.9, popular: true },
      { id: "pharma-2", name: "Protector solar SPF 50", description: "Protección facial y corporal de amplio espectro.", price: 13.95 },
      { id: "pharma-3", name: "Higiene y cuidado diario", description: "Gel, champú y pasta dental en pack.", price: 10.75 },
    ],
  },
  {
    id: "casa-obra-piki",
    name: "Casa & Obra PIKI",
    cuisine: "Ferretería · Hogar",
    category: "Ferretería y hogar",
    tagline: "Pequeñas reparaciones, herramientas y consumibles a domicilio.",
    eta: "35–55 min",
    fee: 3.49,
    rating: 4.6,
    reviews: 27,
    image: pizzaImage,
    accent: "#8A5A28",
    menu: [
      { id: "hardware-1", name: "Kit colgar y fijar", description: "Tacos, tornillos, ganchos y nivel mini.", price: 8.5, popular: true },
      { id: "hardware-2", name: "Caja de herramientas básica", description: "Destornilladores, alicates, cinta métrica y cúter.", price: 24.9 },
      { id: "hardware-3", name: "Bombilla LED · pack 2", description: "Luz cálida, bajo consumo y casquillo estándar.", price: 7.95 },
    ],
  },
  {
    id: "mundo-animal-piki",
    name: "Mundo Animal PIKI",
    cuisine: "Mascotas · Alimentación y accesorios",
    category: "Mascotas",
    tagline: "Lo que necesita tu perro, gato o pequeño compañero.",
    eta: "30–45 min",
    fee: 3.99,
    rating: 4.8,
    reviews: 36,
    image: bowlImage,
    accent: "#8B4D79",
    menu: [
      { id: "pet-1", name: "Pienso adulto · 3 kg", description: "Alimentación completa para perro adulto.", price: 18.9, popular: true },
      { id: "pet-2", name: "Arena aglomerante · 10 L", description: "Control de olores y fácil limpieza.", price: 9.95 },
      { id: "pet-3", name: "Pack paseo", description: "Bolsas, premios y juguete resistente.", price: 8.75 },
    ],
  },
  {
    id: "sport-piki",
    name: "PIKI Sport",
    cuisine: "Deporte · Equipamiento y nutrición",
    category: "Deporte",
    tagline: "Entrena hoy: accesorios y básicos deportivos cerca de ti.",
    eta: "35–55 min",
    fee: 3.49,
    rating: 4.7,
    reviews: 19,
    image: heroImage,
    accent: "#5C4B91",
    menu: [
      { id: "sport-1", name: "Pack entrenamiento en casa", description: "Bandas elásticas, cuerda y botella reutilizable.", price: 19.9, popular: true },
      { id: "sport-2", name: "Balón multiuso", description: "Balón para fútbol, patio y entrenamientos.", price: 12.5 },
      { id: "sport-3", name: "Accesorios de running", description: "Calcetines técnicos, luces y brazalete móvil.", price: 16.9 },
    ],
  },
  {
    id: "piki-b2b-suministros",
    name: "PIKI B2B Suministros",
    cuisine: "B2B · Oficina y hostelería",
    category: "B2B y logística",
    tagline: "Reposición urgente para comercios, oficinas y autónomos.",
    eta: "40–70 min",
    fee: 4.99,
    rating: 4.6,
    reviews: 12,
    image: pizzaImage,
    accent: "#3E5364",
    menu: [
      { id: "b2b-1", name: "Pack oficina esencial", description: "Papel, bolígrafos, etiquetas y material de archivo.", price: 22.9, popular: true },
      { id: "b2b-2", name: "Pack take away", description: "Envases, bolsas, servilletas y guantes desechables.", price: 34.5 },
      { id: "b2b-3", name: "Pack embalaje y expedición", description: "Cajas, cinta, relleno y etiquetas de envío.", price: 28.9 },
    ],
  },
];

export function findRestaurant(id: string, catalogue: Restaurant[] = restaurants) {
  return catalogue.find(restaurant => restaurant.id === id) ?? catalogue.find(restaurant => restaurant.slug === id);
}

function toCents(amount: number) {
  return Math.round(amount * 100);
}

function scheduledTimeWithinOpeningHours(restaurant: Restaurant, scheduledFor: Date) {
  const hours = restaurant.partnerProfile?.openingHours;
  if (!hours) return false;
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", weekday: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(scheduledFor);
  const weekday = parts.find(part => part.type === "weekday")?.value.toLocaleLowerCase("en-GB");
  const minute = Number(parts.find(part => part.type === "hour")?.value || 0) * 60 + Number(parts.find(part => part.type === "minute")?.value || 0);
  const aliases: Record<string, string[]> = { monday: ["lunes", "monday"], tuesday: ["martes", "tuesday"], wednesday: ["miércoles", "miercoles", "wednesday"], thursday: ["jueves", "thursday"], friday: ["viernes", "friday"], saturday: ["sábado", "sabado", "saturday"], sunday: ["domingo", "sunday"] };
  const day = Object.entries(hours).find(([key]) => aliases[weekday || ""]?.includes(key.toLocaleLowerCase("es-ES")))?.[1];
  if (!day) return false;
  const ranges = [day.morning, day.afternoon, day.evening, day].filter((slot, index, all) => slot && !slot.closed && slot.open && slot.close && all.indexOf(slot) === index);
  return ranges.some(range => {
    if (!range?.open || !range.close) return false;
    const open = Number(range.open.slice(0, 2)) * 60 + Number(range.open.slice(3, 5));
    const close = Number(range.close.slice(0, 2)) * 60 + Number(range.close.slice(3, 5));
    return open <= close ? minute >= open && minute < close : minute >= open || minute < close;
  });
}

function resolveSelections(
  item: MenuItem,
  selections: ModifierSelection[] = []
): QuotedSelection[] {
  const groups = item.modifierGroups ?? [];
  const receivedGroups = new Set<string>();
  const resolved: QuotedSelection[] = [];

  for (const selection of selections) {
    if (receivedGroups.has(selection.groupId))
      throw new Error("Grupo de opciones repetido");
    receivedGroups.add(selection.groupId);

    const group = groups.find(candidate => candidate.id === selection.groupId);
    if (!group)
      throw new Error("Grupo de opciones no válido para este producto");

    const optionIds = selection.optionIds ?? [];
    if (new Set(optionIds).size !== optionIds.length)
      throw new Error("Opción repetida");
    const maximum = group.maxSelections ?? group.options.length;
    if (optionIds.length > maximum)
      throw new Error(
        `Puedes elegir hasta ${maximum} opción${maximum === 1 ? "" : "es"} en ${group.name}`
      );

    for (const optionId of optionIds) {
      const option = group.options.find(candidate => candidate.id === optionId);
      if (!option || option.available === false) throw new Error("Opción no válida para este producto");
      resolved.push({
        groupId: group.id,
        groupName: group.name,
        optionId: option.id,
        optionName: option.name,
        unitCents: toCents(option.price),
      });
    }
  }

  for (const group of groups) {
    const selectedCount = resolved.filter(
      selection => selection.groupId === group.id
    ).length;
    const minimum = Math.max(group.minSelections ?? 0, group.required ? 1 : 0);
    const maximum = group.maxSelections ?? group.options.length;
    if (selectedCount < minimum)
      throw new Error(
        `Selecciona al menos ${minimum} opción${minimum === 1 ? "" : "es"} en ${group.name}`
      );
    if (selectedCount > maximum)
      throw new Error(
        `Puedes elegir hasta ${maximum} opción${maximum === 1 ? "" : "es"} en ${group.name}`
      );
  }

  return resolved;
}

/** Server-only quote calculation. Client totals and option prices are intentionally ignored. */
export function buildOrderQuote(
  restaurantId: string,
  items: CheckoutLine[],
  catalogue: Restaurant[] = restaurants,
  scheduledFor?: Date,
): { restaurant: Restaurant; quote: OrderQuote } {
  const restaurant = findRestaurant(restaurantId, catalogue);
  if (!restaurant) throw new Error("Restaurante no encontrado");
  if (!isRestaurantOrderable(restaurant)) {
    if (!scheduledFor || !Number.isFinite(scheduledFor.getTime()) || scheduledFor.getTime() <= Date.now() || !scheduledTimeWithinOpeningHours(restaurant, scheduledFor)) throw new Error("Selecciona una franja futura dentro del horario del establecimiento.");
    const schedule = restaurant.partnerProfile?.openingHours;
    if (!schedule) throw new Error("Este establecimiento no tiene un horario programable publicado.");
  }
  if (typeof restaurant.fee !== "number" || !Number.isFinite(restaurant.fee))
    throw new Error("El coste de entrega de este establecimiento no está disponible.");
  if (!items.length) throw new Error("La cesta está vacía");
  const commissionRate = Number.isInteger(restaurant.commissionRateBps)
    ? Math.max(0, Math.min(1, Number(restaurant.commissionRateBps) / 10_000))
    : 0.18;
  const markupMultiplier = 1 + commissionRate;

  const displayLines = items.map(line => {
    if (
      !Number.isInteger(line.quantity) ||
      line.quantity < 1 ||
      line.quantity > 20
    )
      throw new Error("Cantidad no válida");
    const item = restaurant.menu.find(menuItem => menuItem.id === line.id);
    if (!item || item.available === false || item.orderable === false) throw new Error("Producto no válido para este restaurante");

    const selections = resolveSelections(item, line.selections);
    const partnerUnitCents =
      toCents(item.price) +
      selections.reduce((sum, selection) => sum + selection.unitCents, 0);
    const unitCents = Math.ceil(partnerUnitCents * markupMultiplier);
    const optionSummary = selections
      .map(selection => selection.optionName)
      .join(" · ");

    return {
      itemId: item.id,
      name: optionSummary ? `${item.name} · ${optionSummary}` : item.name,
      quantity: line.quantity,
      partnerUnitCents,
      unitCents,
      selections,
    };
  });

  const subtotalCents = displayLines.reduce(
    (sum, line) => sum + line.unitCents * line.quantity,
    0
  );
  const partnerSubtotalCents = displayLines.reduce(
    (sum, line) => sum + Math.round(line.partnerUnitCents) * line.quantity,
    0
  );
  const commissionCents = subtotalCents - partnerSubtotalCents;
  // Tarifa operativa única: las promociones o créditos se aplican aparte
  // en el checkout; el precio estándar nunca depende del partner.
  // Envío gratis solo si el subtotal supera 20,00 €; la tasa de servicio
  // (10 %, mínimo 0,99 €, máximo 2,99 €) se cobra siempre. El mínimo de
  // pedido de 8,00 € se valida en la API canónica, no aquí.
  const deliveryCents = subtotalCents > 2_000 ? 0 : 399;
  const serviceCents = Math.min(299, Math.max(99, Math.round(subtotalCents * 0.1)));

  return {
    restaurant,
    quote: {
      partnerSubtotalCents,
      commissionCents,
      subtotalCents,
      deliveryCents,
      serviceCents,
      totalCents: subtotalCents + deliveryCents + serviceCents,
      displayLines,
    },
  };
}
