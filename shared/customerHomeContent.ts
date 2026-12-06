export const CUSTOMER_HOME_TITLE = "PIKI | Comida a domicilio en Xàtiva y Algemesí";
export const CUSTOMER_HOME_DESCRIPTION = "Tus restaurantes favoritos de Xàtiva y Algemesí, sin pagar de más. Comprueba tu dirección, descubre la carta y revisa el total antes de pagar en PIKI.";
export const CUSTOMER_HOME_HEADING = "Tus restaurantes favoritos de Xàtiva y Algemesí, sin pagar de más";
export const CUSTOMER_HOME_PROMOTION = "🎁 ¡Tu primer pedido con descuento! Usa el código BIENVENIDA al pagar";

export const HOME_FOOD_CATEGORIES = [
  { key: "burgers", label: "Burgers", emoji: "🍔", pattern: /hamburgues|burger|smash/i },
  { key: "sushi", label: "Sushi", emoji: "🍣", pattern: /sushi|japon|nigiri|maki/i },
  { key: "tacos", label: "Tacos", emoji: "🌮", pattern: /taco|mexican|burrito|tex.?mex/i },
  { key: "pizza", label: "Pizza", emoji: "🍕", pattern: /pizza|pizzer/i },
  { key: "kebab", label: "Kebab", emoji: "🥙", pattern: /kebab|durum|döner|doner|shawarma/i },
] as const;

/** Match published cuisine/category fields, not guessed opening hours or delivery coverage. */
export function matchesHomeFoodCategory(restaurant: { category?: string; cuisine?: string }, key: string): boolean {
  const category = HOME_FOOD_CATEGORIES.find(item => item.key === key);
  return !key || Boolean(category?.pattern.test([restaurant.category, restaurant.cuisine].filter(Boolean).join(" ")));
}
