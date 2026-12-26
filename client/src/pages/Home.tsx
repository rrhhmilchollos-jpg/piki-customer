import React, { useState, useMemo } from "react";

// ==========================================
// TIPOS DE DATOS (Conectables a vuestra API)
// ==========================================
type Town = "Canals" | "Xàtiva" | "Algemesí";

interface ExtraOption {
  id: string;
  name: string;
  price: number;
}

interface MenuItem {
  id: string;
  category: string;
  name: string;
  description: string;
  price: number;
  image: string;
  requiredOptions?: ExtraOption[];
  optionalExtras?: ExtraOption[];
}

interface Restaurant {
  id: string;
  name: string;
  town: Town;
  category: string;
  rating: number;
  reviewsCount: number;
  deliveryTime: string;
  deliveryFee: number;
  minOrder: number;
  isOpen: boolean;
  isNew?: boolean;
  coverImage: string;
  menu: MenuItem[];
}

interface CartItem {
  cartId: string;
  restaurantId: string;
  item: MenuItem;
  quantity: number;
  selectedRequired?: ExtraOption;
  selectedExtras: ExtraOption[];
  notes: string;
  unitTotal: number;
}

// ==========================================
// CONFIGURACIÓN
// ==========================================
// true = no se envía nada al servidor. Poner a false cuando exista la API.
const DEMO_MODE = true;

// ==========================================
// DATOS DE EJEMPLO (Reemplazar por fetch a /api/v1/catalog/restaurants)
// Las imágenes vacías muestran un emoji; poned aquí URLs directas a las fotos.
// ==========================================
const MOCK_RESTAURANTS: Restaurant[] = [
  {
    id: "go-tacos-canals",
    name: "Go Tacos Canals",
    town: "Canals",
    category: "Tacos",
    rating: 4.8,
    reviewsCount: 124,
    deliveryTime: "20-30 min",
    deliveryFee: 2.5,
    minOrder: 10,
    isOpen: true,
    isNew: true,
    coverImage: "/piki/tacos.jpg",
    menu: [
      {
        id: "taco-birria",
        category: "Más pedidos",
        name: "Taco Birria Especial",
        description: "Ternera desmechada 12h, queso fundido, cilantro y consomé para dipear. Pack de 3 tacos.",
        price: 9.5,
        image: "",
        requiredOptions: [
          { id: "salsa-verde", name: "Salsa Verde Suave", price: 0 },
          { id: "salsa-roja", name: "Salsa Roja Picante", price: 0 },
          { id: "sin-salsa", name: "Sin salsa", price: 0 },
        ],
        optionalExtras: [
          { id: "extra-queso", name: "Extra Queso Fundido", price: 1.5 },
          { id: "extra-guac", name: "Guacamole Casero", price: 2 },
          { id: "extra-carne", name: "Carne Extra", price: 2.5 },
        ],
      },
      {
        id: "menu-trio",
        category: "Más pedidos",
        name: "Menú Trío Tacos",
        description: "3 tacos a elegir + patatas rústicas especiadas + bebida a elegir.",
        price: 12.9,
        image: "",
        requiredOptions: [
          { id: "salsa-verde", name: "Salsa Verde Suave", price: 0 },
          { id: "salsa-roja", name: "Salsa Roja Picante", price: 0 },
        ],
        optionalExtras: [{ id: "extra-queso", name: "Extra Queso Fundido", price: 1.5 }],
      },
      {
        id: "nachos-machos",
        category: "Nachos",
        name: "Nachos Machos Canals",
        description: "Totopos crujientes, guacamole casero, salsa cheddar fundido y pico de gallo.",
        price: 8.5,
        image: "",
      },
    ],
  },
  {
    id: "burger-house-canals",
    name: "Burger House Canals",
    town: "Canals",
    category: "Burgers",
    rating: 4.7,
    reviewsCount: 198,
    deliveryTime: "25-35 min",
    deliveryFee: 2.5,
    minOrder: 10,
    isOpen: true,
    coverImage: "/piki/burger.jpg",
    menu: [],
  },
  {
    id: "da-luigi-canals",
    name: "Pizzería Da Luigi",
    town: "Canals",
    category: "Pizza",
    rating: 4.9,
    reviewsCount: 240,
    deliveryTime: "30-40 min",
    deliveryFee: 2.5,
    minOrder: 10,
    isOpen: true,
    coverImage: "/piki/pizza.jpg",
    menu: [],
  },
  {
    id: "kazoku-canals",
    name: "Kazoku Sushi Canals",
    town: "Canals",
    category: "Sushi",
    rating: 4.8,
    reviewsCount: 112,
    deliveryTime: "25-35 min",
    deliveryFee: 2.5,
    minOrder: 12,
    isOpen: true,
    coverImage: "/piki/sushi.jpg",
    menu: [],
  },
];

const TOWNS: Town[] = ["Canals", "Xàtiva", "Algemesí"];

const CATEGORIES = [
  { id: "Burgers", label: "Burgers", icon: "🍔" },
  { id: "Tacos", label: "Tacos", icon: "🌮" },
  { id: "Sushi", label: "Sushi", icon: "🍣" },
  { id: "Pizza", label: "Pizza", icon: "🍕" },
  { id: "Kebab", label: "Kebab", icon: "🥙" },
  { id: "Postres", label: "Postres", icon: "🧁" },
  { id: "Entrantes", label: "Entrantes", icon: "🍟" },
];

const euro = (n: number) =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(n);

const unitPrice = (item: MenuItem, required: ExtraOption | undefined, extras: ExtraOption[]) =>
  item.price + (required?.price ?? 0) + extras.reduce((sum, e) => sum + e.price, 0);

const inputClass =
  "w-full rounded-xl bg-[#1A1C21] border border-[#2A2D35] px-4 py-3 text-base outline-none focus:border-[#F5A623]";
const primaryClass =
  "w-full rounded-xl bg-[#F5A623] text-[#0F1012] font-bold py-3 px-4 disabled:opacity-40 disabled:cursor-not-allowed";

function Cover({ src, alt, icon, className }: { src: string; alt: string; icon: string; className: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div aria-hidden="true" className={`${className} flex items-center justify-center bg-[#23262E] text-4xl`}>
        {icon}
      </div>
    );
  }
  return <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} className={`${className} object-cover`} />;
}

const PATHS = {
  pin: "M12 21s7-6.2 7-11.500a7 7 0 1 0-14 0C5 14.800 12 21 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4",
  cart: "M3 4h2l2.500 11h10l2.500-8H6M9 20h.01M17 20h.01",
  check: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6",
};

function Icon({ name, className = "h-4 w-4" }: { name: keyof typeof PATHS; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`${className} shrink-0`}>
      <path d={PATHS[name]} />
    </svg>
  );
}

const iconFor = (category: string) => CATEGORIES.find((c) => c.id === category)?.icon ?? "🍽️";

export default function Home() {
  const [view, setView] = useState<"home" | "restaurant" | "checkout" | "success">("home");
  const [selectedTown, setSelectedTown] = useState<Town>("Canals");
  const [selectedCategory, setSelectedCategory] = useState("Todas");
  const [address, setAddress] = useState("");
  const [activeRestaurant, setActiveRestaurant] = useState<Restaurant | null>(null);
  const [activeMenuTab, setActiveMenuTab] = useState("");

  // Modal de personalización de plato
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [selectedRequired, setSelectedRequired] = useState<ExtraOption | undefined>();
  const [selectedExtras, setSelectedExtras] = useState<ExtraOption[]>([]);
  const [itemQuantity, setItemQuantity] = useState(1);
  const [itemNotes, setItemNotes] = useState("");

  // Carrito y Checkout
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [riderNotes, setRiderNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"card" | "cash">("card");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const filteredRestaurants = useMemo(
    () =>
      MOCK_RESTAURANTS.filter(
        (r) =>
          r.town === selectedTown &&
          r.isOpen &&
          (selectedCategory === "Todas" || r.category === selectedCategory) &&
          r.name.toLowerCase().includes(search.trim().toLowerCase())
      ),
    [selectedTown, selectedCategory, search]
  );
  const visibleRestaurants = showAll ? filteredRestaurants : filteredRestaurants.slice(0, 4);

  const changeTown = (town: Town) => {
    setSelectedTown(town);
    setSelectedCategory("Todas");
    setShowAll(false);
    goTo("home");
  };

  const scrollToResults = () => document.getElementById("restaurantes")?.scrollIntoView({ behavior: "smooth" });

  // El restaurante del carrito manda en gastos de envío, pedido mínimo y pueblo
  const cartRestaurant = MOCK_RESTAURANTS.find((r) => r.id === cart[0]?.restaurantId);
  const cartSubtotal = cart.reduce((acc, c) => acc + c.unitTotal * c.quantity, 0);
  const cartCount = cart.reduce((acc, c) => acc + c.quantity, 0);
  const deliveryFee = cartRestaurant?.deliveryFee ?? 0;
  const orderTotal = cartSubtotal + deliveryFee;
  // Se compara en céntimos para evitar errores de decimales
  const missingForMin = cartRestaurant
    ? Math.max(0, Math.round((cartRestaurant.minOrder - cartSubtotal) * 100) / 100)
    : 0;

  const menuTabs = Array.from(new Set(activeRestaurant?.menu.map((m) => m.category) ?? []));

  const goTo = (next: typeof view) => {
    setError("");
    setView(next);
    window.scrollTo(0, 0);
  };

  const openRestaurant = (r: Restaurant) => {
    setActiveRestaurant(r);
    setActiveMenuTab(r.menu[0]?.category ?? "");
    goTo("restaurant");
  };

  const openItemModal = (item: MenuItem) => {
    setCustomizingItem(item);
    setSelectedRequired(item.requiredOptions?.[0]);
    setSelectedExtras([]);
    setItemQuantity(1);
    setItemNotes("");
  };

  const toggleExtra = (extra: ExtraOption) =>
    setSelectedExtras((prev) =>
      prev.some((e) => e.id === extra.id) ? prev.filter((e) => e.id !== extra.id) : [...prev, extra]
    );

  const handleAddToCart = () => {
    if (!customizingItem || !activeRestaurant) return;

    const otherRestaurant = cart.length > 0 && cart[0].restaurantId !== activeRestaurant.id;
    if (otherRestaurant && !window.confirm("Tu carrito es de otro restaurante. ¿Quieres vaciarlo y empezar uno nuevo?")) {
      return;
    }

    const entry: CartItem = {
      cartId: `${customizingItem.id}-${Date.now()}`,
      restaurantId: activeRestaurant.id,
      item: customizingItem,
      quantity: itemQuantity,
      selectedRequired,
      selectedExtras,
      notes: itemNotes.trim(),
      unitTotal: unitPrice(customizingItem, selectedRequired, selectedExtras),
    };

    setCart((prev) => (otherRestaurant ? [entry] : [...prev, entry]));
    setCustomizingItem(null);
  };

  const removeFromCart = (cartId: string) => setCart((prev) => prev.filter((c) => c.cartId !== cartId));

  const handleConfirmOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !cartRestaurant || missingForMin > 0) return;
    if (!customerName.trim() || !address.trim()) {
      setError("Completa tu nombre y tu dirección.");
      return;
    }
    if (!/^(\+34)?[6789]\d{8}$/.test(customerPhone.replace(/[\s-]/g, ""))) {
      setError("Escribe un teléfono español válido (9 cifras).");
      return;
    }

    setError("");
    setIsSubmitting(true);
    try {
      if (!DEMO_MODE) {
        const res = await fetch("/api/v1/orders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            restaurantId: cartRestaurant.id,
            town: cartRestaurant.town,
            address: address.trim(),
            riderNotes: riderNotes.trim(),
            customer: { name: customerName.trim(), phone: customerPhone.trim() },
            paymentMethod,
            // Solo IDs: el servidor debe calcular los precios y el total
            items: cart.map((c) => ({
              itemId: c.item.id,
              quantity: c.quantity,
              requiredOptionId: c.selectedRequired?.id,
              extraIds: c.selectedExtras.map((x) => x.id),
              notes: c.notes,
            })),
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
      }
      setCart([]);
      goTo("success");
    } catch {
      setError("No se ha podido enviar el pedido. Inténtalo de nuevo.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0F1012] text-white font-[Inter,system-ui,sans-serif] selection:bg-[#F5A623] selection:text-[#0F1012] pb-28 overflow-x-clip">
      <style>{`@import url("https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap");`}</style>

      {/* HEADER */}
      <header className="sticky top-0 z-40 bg-[#16181D] border-b border-[#2A2D35]">
        <div className="max-w-[1104px] mx-auto px-4 lg:px-0 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 sm:gap-6">
            <button type="button" onClick={() => goTo("home")} className="flex items-center gap-2 text-2xl sm:text-[28px] font-black text-[#F5A623]">
              <img src="/piki/logo.png" alt="" className="h-8 w-8" />PIKI
            </button>
            <label className="flex items-center gap-1 text-sm">
              <Icon name="pin" className="h-4 w-4 text-[#F5A623]" />
              <select aria-label="Población" value={selectedTown} onChange={(e) => changeTown(e.target.value as Town)} style={{ width: `${selectedTown.length + 1}ch` }} className="appearance-none bg-[#16181D] cursor-pointer">
                {TOWNS.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
              <span aria-hidden="true" className="pointer-events-none text-[10px]">▼</span>
            </label>
          </div>
          <div className="flex items-center gap-2 sm:gap-5 text-sm">
            {/* Cambiad /riders por vuestra página de registro */}
            <a href="/riders" className="hidden md:inline">¿Quieres ser rider?</a>
            <a href="/riders" className="hidden sm:inline">Hazte rider</a>
            <button type="button" aria-label="Buscar restaurante" onClick={() => { setShowSearch((v) => !v); setSearch(""); goTo("home"); }} className="text-lg">
              <Icon name="search" className="h-5 w-5" />
            </button>
            <button type="button" onClick={() => goTo("checkout")} className="flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#F5A623] text-[#0F1012] font-semibold px-3 py-2">
              <Icon name="cart" />Carrito ({cartCount}){cartCount > 0 && <span className="hidden sm:inline"> · {euro(cartSubtotal)}</span>}
            </button>
          </div>
        </div>
        {showSearch && (
          <div className="max-w-[1104px] mx-auto px-4 lg:px-0 pb-3">
            <input autoFocus className={inputClass} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Busca un restaurante" aria-label="Busca un restaurante" />
          </div>
        )}
      </header>

      <main className={`max-w-[1104px] mx-auto px-4 lg:px-0 ${view === "home" ? "" : "py-6"}`}>
        {/* HOME */}
        {view === "home" && (
          <div>
            <section className="relative lg:h-[340px]">
              {/* El collage ocupa la mitad derecha hasta el borde de la pantalla */}
              <img
                src="/piki/hero.jpg"
                alt=""
                className="hidden lg:block absolute top-0 right-[calc(50%-50vw)] h-[300px] w-[calc(50vw+2px)] object-cover [mask-image:linear-gradient(to_right,transparent,black_12%)]"
              />
              <div className="relative max-w-[546px] pt-12">
                <h1 className="text-3xl sm:text-[31px] sm:leading-10 font-extrabold">
                  ¿Qué cenamos hoy en
                  <span className="block text-[#F5A623]">Xàtiva, Canals o Algemesí?</span>
                </h1>
                <p className="mt-3 text-[13.5px] leading-5 text-gray-400 max-w-[440px]">
                  Tus restaurantes locales favoritos, directos a casa en minutos. <br className="hidden sm:block" />Sin sobrecostes.
                </p>
                <div className="mt-5 flex flex-wrap gap-2.5">
                  {TOWNS.map((t) => (
                    <button
                      type="button"
                      key={t}
                      onClick={() => changeTown(t)}
                      aria-pressed={selectedTown === t}
                      className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] ${
                        selectedTown === t ? "bg-[#F5A623] border-[#F5A623] text-[#0F1012] font-semibold" : "bg-[#1A1C21] border-[#3A3D45]"
                      }`}
                    >
                      {selectedTown === t && <Icon name="check" className="h-3.5 w-3.5" />}{t}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={(e) => { e.preventDefault(); scrollToResults(); }}
                  className="mt-7 flex items-center gap-2 rounded-xl border border-[#2A2D35] bg-[#1A1C21] p-2.5 pl-4"
                >
                  <Icon name="pin" className="h-5 w-5 text-[#F5A623]" />
                  <input
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder={`Introduce tu calle y número en ${selectedTown}...`}
                    aria-label="Dirección de entrega"
                    autoComplete="street-address"
                    className="min-w-0 flex-1 bg-transparent text-sm py-2 outline-none"
                  />
                  <button type="submit" className="shrink-0 rounded-lg bg-[#F5A623] text-[#0F1012] text-sm font-semibold px-3.5 py-2">
                    Buscar cena →
                  </button>
                </form>
              </div>
            </section>

            <nav aria-label="Categorías" className="mt-6 lg:mt-0 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3.5">
              {CATEGORIES.map((cat) => (
                <button
                  type="button"
                  key={cat.id}
                  onClick={() => { setSelectedCategory(selectedCategory === cat.id ? "Todas" : cat.id); setShowAll(false); }}
                  aria-pressed={selectedCategory === cat.id}
                  className={`flex items-center gap-2.5 rounded-xl border bg-[#1A1C21] px-3 h-[52px] text-sm font-medium ${
                    selectedCategory === cat.id ? "border-[#F5A623]" : "border-[#2A2D35]"
                  }`}
                >
                  <img src={`/piki/cat-${cat.id.toLowerCase()}.png`} alt="" className="h-8 w-8 object-contain" />
                  {cat.label}
                </button>
              ))}
            </nav>

            <section id="restaurantes" className="mt-7 scroll-mt-20">
              <h2 className="flex items-center gap-2 text-base font-bold mb-4">
                <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                Abierto ahora en {selectedTown}
              </h2>
              {visibleRestaurants.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-[#2A2D35] p-8 text-center text-gray-400">
                  Todavía no hay restaurantes abiertos aquí. Prueba otra categoría o población.
                </p>
              ) : (
                <div className="grid gap-[21px] sm:grid-cols-2 lg:grid-cols-4">
                  {visibleRestaurants.map((r) => (
                    <button
                      type="button"
                      key={r.id}
                      onClick={() => openRestaurant(r)}
                      className="relative text-left overflow-hidden rounded-xl bg-[#1A1C21] border border-[#2A2D35] hover:border-[#F5A623]"
                    >
                      <Cover src={r.coverImage} alt={r.name} icon={iconFor(r.category)} className="aspect-[259/136] w-full" />
                      {r.isNew && (
                        <span className="absolute top-2 left-2 rounded-full bg-[#F5A623] text-[#0F1012] text-[11px] font-semibold px-2.5 py-0.5">
                          Nuevo · {r.name.replace(` ${r.town}`, "")}
                        </span>
                      )}
                      <span className="absolute top-2 right-2 rounded-full bg-emerald-600 text-[11px] font-semibold px-2 py-0.5">Abierto ahora</span>
                      <div className="p-3">
                        <h3 className="text-sm font-semibold">{r.name}</h3>
                        <p className="mt-1 text-xs text-gray-400">
                          <span className="text-[#F5A623]">★</span> <b className="text-white">{r.rating}</b> ({r.reviewsCount}) · {r.deliveryTime} · Envío {euro(r.deliveryFee)}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
              {!showAll && filteredRestaurants.length > 4 && (
                <button type="button" onClick={() => setShowAll(true)} className="mx-auto mt-5 block text-sm text-gray-400">
                  Ver más restaurantes ({filteredRestaurants.length}) →
                </button>
              )}
            </section>
          </div>
        )}

        {/* RESTAURANTE */}
        {view === "restaurant" && activeRestaurant && (
          <div className="space-y-5">
            <button type="button" onClick={() => goTo("home")} className="text-[#F5A623]">← Volver</button>
            <h1 className="text-2xl font-black">{activeRestaurant.name}</h1>
            {menuTabs.length === 0 && <p className="text-gray-400">La carta estará disponible pronto.</p>}
            <div className="flex gap-2 overflow-x-auto">
              {menuTabs.map((tab) => (
                <button
                  type="button"
                  key={tab}
                  onClick={() => setActiveMenuTab(tab)}
                  className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${
                    activeMenuTab === tab ? "bg-[#F5A623] text-[#0F1012]" : "bg-[#1A1C21]"
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {activeRestaurant.menu
                .filter((m) => m.category === activeMenuTab)
                .map((m) => (
                  <button
                    type="button"
                    key={m.id}
                    onClick={() => openItemModal(m)}
                    className="flex gap-3 text-left rounded-2xl bg-[#1A1C21] border border-[#2A2D35] p-3"
                  >
                    <Cover src={m.image} alt={m.name} icon={iconFor(activeRestaurant.category)} className="h-24 w-24 shrink-0 rounded-xl" />
                    <span className="block">
                      <span className="block font-bold">{m.name}</span>
                      <span className="block text-sm text-gray-400">{m.description}</span>
                      <span className="block mt-1 font-semibold text-[#F5A623]">{euro(m.price)}</span>
                    </span>
                  </button>
                ))}
            </div>
          </div>
        )}

        {/* CHECKOUT */}
        {view === "checkout" && (
          <div className="max-w-xl mx-auto space-y-5">
            <button type="button" onClick={() => goTo("home")} className="text-[#F5A623]">← Seguir mirando</button>
            {!cartRestaurant ? (
              <p className="text-gray-400">Tu carrito está vacío.</p>
            ) : (
              <>
                <h1 className="text-2xl font-black">Tu pedido en {cartRestaurant.name}</h1>
                <ul className="space-y-3">
                  {cart.map((c) => (
                    <li key={c.cartId} className="flex justify-between gap-3 rounded-xl bg-[#1A1C21] p-3">
                      <div>
                        <p className="font-semibold">{c.quantity} × {c.item.name}</p>
                        <p className="text-sm text-gray-400">
                          {[c.selectedRequired?.name, ...c.selectedExtras.map((x) => x.name), c.notes].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p>{euro(c.unitTotal * c.quantity)}</p>
                        <button type="button" onClick={() => removeFromCart(c.cartId)} className="text-sm text-red-400">Quitar</button>
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="space-y-1 text-sm">
                  <p className="flex justify-between"><span>Subtotal</span><span>{euro(cartSubtotal)}</span></p>
                  <p className="flex justify-between"><span>Envío</span><span>{euro(deliveryFee)}</span></p>
                  <p className="flex justify-between text-lg font-bold"><span>Total</span><span>{euro(orderTotal)}</span></p>
                </div>
                <form onSubmit={handleConfirmOrder} className="space-y-3">
                  <input className={inputClass} value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Nombre" aria-label="Nombre" autoComplete="name" required />
                  <input className={inputClass} value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="Teléfono" aria-label="Teléfono" type="tel" autoComplete="tel" required />
                  <input className={inputClass} value={address} onChange={(e) => setAddress(e.target.value)} placeholder={`Dirección en ${cartRestaurant.town}`} aria-label="Dirección" autoComplete="street-address" required />
                  <textarea className={inputClass} value={riderNotes} onChange={(e) => setRiderNotes(e.target.value)} placeholder="Notas para el rider" aria-label="Notas para el rider" />
                  <div className="flex gap-4">
                    {(["card", "cash"] as const).map((p) => (
                      <label key={p} className="flex items-center gap-2">
                        <input type="radio" name="payment" checked={paymentMethod === p} onChange={() => setPaymentMethod(p)} />
                        {p === "card" ? "Tarjeta" : "Efectivo"}
                      </label>
                    ))}
                  </div>
                  {missingForMin > 0 && <p className="text-[#F5A623]">Te faltan {euro(missingForMin)} para el pedido mínimo.</p>}
                  {error && <p role="alert" className="text-red-400">{error}</p>}
                  <button type="submit" disabled={isSubmitting || missingForMin > 0} className={primaryClass}>
                    {isSubmitting ? "Enviando..." : `Confirmar pedido · ${euro(orderTotal)}`}
                  </button>
                </form>
              </>
            )}
          </div>
        )}

        {/* CONFIRMACIÓN */}
        {view === "success" && (
          <div className="text-center space-y-4 py-16">
            <p className="text-6xl">{DEMO_MODE ? "🧪" : "🛵"}</p>
            <h1 className="text-2xl font-black">{DEMO_MODE ? "Pedido de prueba" : "¡Pedido recibido!"}</h1>
            <p className="text-gray-400">
              {DEMO_MODE ? "Modo demo: no se ha enviado ningún pedido." : "Te llamaremos si el rider necesita algo."}
            </p>
            <button type="button" onClick={() => goTo("home")} className="text-[#F5A623] font-semibold">Volver al inicio</button>
          </div>
        )}
      </main>

      {/* BARRA DE CARRITO */}
      {cartCount > 0 && (view === "home" || view === "restaurant") && (
        <div className={`fixed bottom-0 inset-x-0 z-30 p-4 ${view === "home" ? "sm:hidden" : ""}`}>
          <button type="button" onClick={() => goTo("checkout")} className={`${primaryClass} max-w-xl mx-auto block shadow-xl`}>
            Ver pedido ({cartCount}) · {euro(orderTotal)}
          </button>
        </div>
      )}

      {/* MODAL DE PLATO */}
      {customizingItem && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70" onClick={() => setCustomizingItem(null)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={customizingItem.name}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#1A1C21] p-5 space-y-4"
          >
            <div className="flex justify-between gap-3">
              <h2 className="text-xl font-bold">{customizingItem.name}</h2>
              <button type="button" onClick={() => setCustomizingItem(null)} aria-label="Cerrar">✕</button>
            </div>
            {customizingItem.requiredOptions && (
              <fieldset className="space-y-2">
                <legend className="font-semibold mb-2">Elige tu salsa</legend>
                {customizingItem.requiredOptions.map((o) => (
                  <label key={o.id} className="flex items-center gap-3">
                    <input type="radio" name="required" checked={selectedRequired?.id === o.id} onChange={() => setSelectedRequired(o)} />
                    {o.name}
                  </label>
                ))}
              </fieldset>
            )}
            {customizingItem.optionalExtras && (
              <fieldset className="space-y-2">
                <legend className="font-semibold mb-2">Extras</legend>
                {customizingItem.optionalExtras.map((o) => (
                  <label key={o.id} className="flex items-center gap-3">
                    <input type="checkbox" checked={selectedExtras.some((x) => x.id === o.id)} onChange={() => toggleExtra(o)} />
                    <span className="flex-1">{o.name}</span>
                    <span>+{euro(o.price)}</span>
                  </label>
                ))}
              </fieldset>
            )}
            <textarea className={inputClass} value={itemNotes} onChange={(e) => setItemNotes(e.target.value)} placeholder="Notas: alergias, sin cebolla..." aria-label="Notas del plato" />
            <div className="flex items-center justify-center gap-5">
              <button type="button" onClick={() => setItemQuantity((q) => Math.max(1, q - 1))} aria-label="Quitar uno" className="h-10 w-10 rounded-full bg-[#2A2D35]">−</button>
              <span className="text-lg font-bold">{itemQuantity}</span>
              <button type="button" onClick={() => setItemQuantity((q) => q + 1)} aria-label="Añadir uno" className="h-10 w-10 rounded-full bg-[#2A2D35]">+</button>
            </div>
            <button type="button" onClick={handleAddToCart} className={primaryClass}>
              Añadir · {euro(unitPrice(customizingItem, selectedRequired, selectedExtras) * itemQuantity)}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
