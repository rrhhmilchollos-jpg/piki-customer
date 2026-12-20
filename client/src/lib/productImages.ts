const root = "/images/customizer/";
const normalise = (name: string) => name.toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** Display-only enrichment, shared by every partner; never adds options or changes prices.
 * Match the actual product, not an ingredient in a dish, and decline unknown variants. */
export function commonProductImage(name: string): string | undefined {
  const text = normalise(name).replace(/^(lata de |botella de |refresco de |refresco )/, "");
  let file: string | undefined;
  if (/^(coca cola|cocacola|coke)(\s|$)/.test(text)) {
    if (/\b(light|cafeina|cherry|cereza|vainilla|vanilla|lima|limon)\b/.test(text)) return undefined;
    file = /\b(zero|cero|sin azucar)\b/.test(text) ? "coca-cola-zero" : "coca-cola";
  } else if (/^fanta(\s|$)/.test(text)) {
    if (/\b(zero|cero|sin azucar|sandia|exotic|frambuesa|fresa|pina|uva)\b/.test(text)) return undefined;
    file = /\blimon\b/.test(text) ? "fanta-limon" : "fanta-naranja";
  } else if (/^nestea(\s|$)/.test(text)) {
    if (/\b(zero|sin azucar|verde|maracuya|mango|melocoton|pina)\b/.test(text)) return undefined;
    file = "nestea-limon";
  } else if (/^aquarius(\s|$)/.test(text)) {
    if (/\b(zero|sin azucar|extra|melocoton|granada|kiwi|manzana)\b/.test(text)) return undefined;
    file = /\bnaranja\b/.test(text) ? "aquarius-naranja" : "aquarius-limon";
  } else if (/^(agua|agua mineral|agua pequena|agua natural|agua sin gas|water)(\s|$)/.test(text)) {
    if (/\b(con gas|sabor|limon)\b/.test(text)) return undefined;
    file = "agua";
  } else if (/^(patatas fritas|papas fritas|french fries|fries)(\s|$)/.test(text)) {
    file = "patatas";
  } else if (/^(salsa )?(mayonesa|mahonesa)(\s|$)/.test(text)) {
    file = "mayonesa";
  } else if (/^(salsa )?(ketchup|de tomate)(\s|$)/.test(text)) {
    file = "salsa";
  } else if (/^(salsa )?(picante|hot|chile|guindilla)(\s|$)/.test(text)) {
    file = "salsa-picante";
  } else if (/^(salsa )?(barbacoa|bbq)(\s|$)/.test(text)) {
    file = "salsa-barbacoa";
  } else if (/^(sin salsa|no salsa|sin ninguna salsa)(\s|$)/.test(text)) {
    file = "sin-salsa";
  } else if (/^(extra( de)? )?(queso|cheddar|queso extra)(\s|$)/.test(text)) {
    file = "extra-queso";
  } else if (/^(extra( de)? )?(carne|carne extra|ternera extra|pollo extra)(\s|$)/.test(text)) {
    file = "extra-carne";
  }
  if (!file) return undefined;
  const extension = ["salsa-picante", "salsa-barbacoa", "sin-salsa", "extra-queso", "extra-carne"].includes(file) ? "jpg" : "webp";
  return `${root}${file}.${extension}`;
}

/** These local option photos are generic references, not partner-owned dish photos. */
export function isIllustrativeCommonProductImage(path?: string): boolean {
  return Boolean(path && /\/(salsa-picante|salsa-barbacoa|sin-salsa|extra-queso|extra-carne)\.jpg$/.test(path));
}

/** Category reference only, displayed with an explicit illustrative-photo caption. */
export function illustrativeProductImage(name: string, description?: string, cuisine?: string): string | undefined {
  const text = normalise(`${name} ${description ?? ""} ${cuisine ?? ""}`);
  const categories: [RegExp, string][] = [
    [/\b(kebab|doner|durum|shawarma)\b/, "kebab-card"],
    [/\b(sushi|nigiri|maki|uramaki|japonesa)\b/, "sushi-card"],
    [/\b(pizza|pizzas|pizzeria)\b/, "pizza-card"],
    [/\b(taco|tacos|burrito|quesadilla|mexicana)\b/, "tacos-card"],
    [/\b(pollo|chicken)\b/, "rooster-card"],
    [/\b(hamburguesa|hamburguesas|burger|smash)\b/, "burger-card"],
    [/\b(wok|noodles|ramen|gyoza|asiatica)\b/, "asian-card"],
  ];
  const category = categories.find(([pattern]) => pattern.test(text));
  return category ? `/images/home/${category[1]}.webp` : undefined;
}
