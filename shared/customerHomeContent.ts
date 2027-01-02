export const CUSTOMER_HOME_TITLE = "PIKI | Comida a domicilio en Xàtiva, Algemesí y Canals";
export const CUSTOMER_HOME_DESCRIPTION = "Tus restaurantes favoritos de Xàtiva, Algemesí y Canals. Comprueba tu dirección, descubre la carta y revisa el total antes de pagar en PIKI.";
export const CUSTOMER_HOME_HEADING = "Tus restaurantes favoritos de Xàtiva, Algemesí y Canals, sin pagar de más";
export const CUSTOMER_HOME_PROMOTION = "Gran Sorteo Doble iPhone + PS5 · Invita a un amigo y gana vales";

export const HOME_FOOD_CATEGORIES = [
  { key: "burgers", label: "Burgers", emoji: "🍔", image: "https://pikidelivery.com/images/home/burger-card.webp", pattern: /hamburgues|burger|smash/i },
  { key: "tacos", label: "Tacos", emoji: "🌮", image: "https://pikidelivery.com/images/home/tacos-card.webp", pattern: /taco|mexican|burrito|tex.?mex/i },
  { key: "sushi", label: "Sushi", emoji: "🍣", image: "https://pikidelivery.com/images/home/sushi-card.webp", pattern: /sushi|japon|nigiri|maki/i },
  { key: "pizza", label: "Pizza", emoji: "🍕", image: "https://pikidelivery.com/images/home/pizza-card.webp", pattern: /pizza|pizzer/i },
  { key: "kebab", label: "Kebab", emoji: "🥙", image: "https://pikidelivery.com/images/home/kebab-card.webp", pattern: /kebab|durum|döner|doner|shawarma/i },
  { key: "china", label: "China", emoji: "🥡", image: "https://pikidelivery.com/images/home/rooster-card.webp", pattern: /china|chino|asi[aá]tic/i },
  { key: "postres", label: "Postres", emoji: "🧁", image: "https://pikidelivery.com/images/home/pizza-card.webp", pattern: /postre|dulce|helado|tarta|pastel/i },
  { key: "entrantes", label: "Entrantes", emoji: "🍟", image: "https://pikidelivery.com/images/home/rooster-card.webp", pattern: /entrante|aperitivo|picoteo|patata|alita/i },
] as const;

/** Match published cuisine/category fields, not guessed opening hours or delivery coverage. */
export function matchesHomeFoodCategory(restaurant: { category?: string; cuisine?: string }, key: string): boolean {
  const category = HOME_FOOD_CATEGORIES.find(item => item.key === key);
  return !key || Boolean(category?.pattern.test([restaurant.category, restaurant.cuisine].filter(Boolean).join(" ")));
}
