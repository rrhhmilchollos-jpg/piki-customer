import React, { useState, useMemo, useEffect } from "react";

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
  restaurantName: string;
  deliveryFee: number;
  item: MenuItem;
  quantity: number;
  selectedRequired?: ExtraOption;
  selectedExtras: ExtraOption[];
  notes: string;
  unitTotal: number;
}

// ==========================================
// DATOS DE EJEMPLO (Reemplazar por fetch a /api/v1/catalog/restaurants)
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
    minOrder: 10.0,
    isOpen: true,
    isNew: true,
    coverImage: "https://unsplash.com",
    menu: [
      {
        id: "taco-birria",
        category: "Más pedidos",
        name: "Taco Birria Especial",
        description: "Ternera desmechada 12h, queso fundido, cilantro y consomé para dipear. Pack de 3 tacos.",
        price: 9.5,
        image: "https://unsplash.com",
        requiredOptions: [
          { id: "salsa-verde", name: "Salsa Verde Suave", price: 0 },
          { id: "salsa-roja", name: "Salsa Roja Picante", price: 0 },
          { id: "sin-salsa", name: "Sin salsa", price: 0 },
        ],
        optionalExtras: [
          { id: "extra-queso", name: "Extra Queso Fundido", price: 1.5 },
          { id: "extra-guac", name: "Guacamole Casero", price: 2.0 },
          { id: "extra-carne", name: "Carne Extra", price: 2.5 },
        ],
      },
      {
        id: "menu-trio",
        category: "Más pedidos",
        name: "Menú Trío Tacos",
        description: "3 tacos a elegir + patatas rústicas especiadas + bebida a elegir.",
        price: 12.9,
        image: "https://unsplash.com",
        requiredOptions: [
          { id: "salsa-verde", name: "Salsa Verde Suave", price: 0 },
          { id: "salsa-roja", name: "Salsa Roja Picante", price: 0 },
        ],
        optionalExtras: [
          { id: "extra-queso", name: "Extra Queso Fundido", price: 1.5 },
        ],
      },
      {
        id: "nachos-machos",
        category: "Nachos",
        name: "Nachos Machos Canals",
        description: "Totopos crujientes, guacamole casero, salsa cheddar fundido y pico de gallo.",
        price: 8.5,
        image: "https://unsplash.com",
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
    minOrder: 10.0,
    isOpen: true,
    coverImage: "https://unsplash.com",
    menu: [],
  },
  {
    id: "kazoku-xativa",
    name: "Kazoku Sushi Xàtiva",
    town: "Xàtiva",
    category: "Sushi",
    rating: 4.8,
    reviewsCount: 112,
    deliveryTime: "25-35 min",
    deliveryFee: 2.5,
    minOrder: 12.0,
    isOpen: true,
    coverImage: "https://unsplash.com",
    menu: [],
  },
];

const CATEGORIES = [
  { id: "Todas", label: "Todas", icon: "🔥" },
  { id: "Burgers", label: "Burgers", icon: "🍔" },
  { id: "Tacos", label: "Tacos", icon: "🌮" },
  { id: "Sushi", label: "Sushi", icon: "🍣" },
  { id: "Pizza", label: "Pizza", icon: "🍕" },
  { id: "Kebab", label: "Kebab", icon: "🥙" },
  { id: "Postres", label: "Postres", icon: "🧁" },
];

export default function PikiStorefront() {
  // Navegación entre vistas: 'home' | 'restaurant' | 'checkout' | 'success'
  const [view, setView] = useState<"home" | "restaurant" | "checkout" | "success">("home");
  const [selectedTown, setSelectedTown] = useState<Town>("Canals");
  const [selectedCategory, setSelectedCategory] = useState<string>("Todas");
  const [address, setAddress] = useState<string>("");
  const [activeRestaurant, setActiveRestaurant] = useState<Restaurant | null>(null);
  const [activeMenuTab, setActiveMenuTab] = useState<string>("Más pedidos");

  // Modal de personalización de plato
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [selectedRequired, setSelectedRequired] = useState<ExtraOption | undefined>(undefined);
  const [selectedExtras, setSelectedExtras] = useState<ExtraOption[]>([]);
  const [itemQuantity, setItemQuantity] = useState<number>(1);
  const [itemNotes, setItemNotes] = useState<string>("");

  // Carrito y Checkout
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerName, setCustomerName] = useState<string>("");
  const [customerPhone, setCustomerPhone] = useState<string>("");
  const [riderNotes, setRiderNotes] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<"card" | "cash">("card");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Filtrado instantáneo de restaurantes (sin latencia)
  const filteredRestaurants = useMemo(() => {
    return MOCK_RESTAURANTS.filter((r) => {
      const matchTown = r.town === selectedTown;
      const matchCat = selectedCategory === "Todas" || r.category === selectedCategory;
      return matchTown && matchCat;
    });
  }, [selectedTown, selectedCategory]);

  // Cálculos del carrito
  const cartSubtotal = useMemo(
    () => cart.reduce((acc, c) => acc + c.unitTotal * c.quantity, 0),
    [cart]
  );
  const cartCount = useMemo(
    () => cart.reduce((acc, c) => acc + c.quantity, 0),
    [cart]
  );
  const deliveryFee = cart.length > 0 ? cart[0].deliveryFee : 2.5;
  const orderTotal = cartSubtotal + deliveryFee;

  // Abrir modal de plato
  const openItemModal = (item: MenuItem) => {
    setCustomizingItem(item);
    setSelectedRequired(item.requiredOptions?.[0]);
    setSelectedExtras([]);
    setItemQuantity(1);
    setItemNotes("");
  };

  // Toggle de extra opcional
  const toggleExtra = (extra: ExtraOption) => {
    setSelectedExtras((prev) =>
      prev.some((e) => e.id === extra.id)
        ? prev.filter((e) => e.id !== extra.id)
        : [...prev, extra]
    );
  };

  // Precio dinámico del modal
  const currentModalPrice = useMemo(() => {
    if (!customizingItem) return 0;
    const reqPrice = selectedRequired?.price || 0;
    const extPrice = selectedExtras.reduce((sum, e) => sum + e.price, 0);
    return (customizingItem.price + reqPrice + extPrice) * itemQuantity;
  }, [customizingItem, selectedRequired, selectedExtras, itemQuantity]);

  // Añadir al carrito
  const handleAddToCart = () => {
    if (!customizingItem || !activeRestaurant) return;
    const unitTotal =
      customizingItem.price +
      (selectedRequired?.price || 0) +
      selectedExtras.reduce((sum, e) => sum + e.price, 0);

    const newEntry: CartItem = {
      cartId: `${customizingItem.id}-${Date.now()}`,
      restaurantId: activeRestaurant.id,
      restaurantName: activeRestaurant.name,
      deliveryFee: activeRestaurant.deliveryFee,
      item: customizingItem,
      quantity: itemQuantity,
      selectedRequired,
      selectedExtras,
      notes: itemNotes,
      unitTotal,
    };

    // Si cambia de restaurante, reemplaza carrito
    if (cart.length > 0 && cart[0].restaurantId !== activeRestaurant.id) {
      setCart([newEntry]);
    } else {
      setCart((prev) => [...prev, newEntry]);
    }
    setCustomizingItem(null);
  };

  // Enviar pedido real a la API de PIKI
  const handleConfirmOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !customerPhone.trim() || !address.trim()) {
      alert("Por favor completa tu dirección, nombre y teléfono para el rider.");
      return;
    }

    setIsSubmitting(true);
    try {
      // CONEXIÓN CON VUESTRO BACKEND REAL:
      // await fetch("/api/v1/orders", {
      //   method: "POST",
      //   headers: { "Content-Type": "application/json" },
      //   body: JSON.stringify({
      //     town: selectedTown,
      //     address,
      //     riderNotes,
      //     customer: { name: customerName, phone: customerPhone },
      //     paymentMethod,
      //     items: cart,
      //     total: orderTotal,
      //   }),
      // });
      setTimeout(() => {
        setIsSubmitting(false);
        setCart([]);
        setView("success");
      }, 600);
    } catch (err) {
      setIsSubmitting(false);
      alert("Error al procesar el pedido. Inténtalo de nuevo.");
    }
  };

  return (
    <div className="min-h-screen bg-[#0F1012] text-white font-sans selection:bg-[#F5A623] selection:text-[#0F1012] pb-28">
      {/* ==========================================
          HEADER SUPERIOR FIJO
      ========================================== */}
      <header className="sticky top-0 z-40 bg-[#0F1012]/95 backdrop-blur-md border-b border-[#2A2D35]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
