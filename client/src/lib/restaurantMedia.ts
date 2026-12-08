export interface RestaurantMediaInput {
  name: string;
  slug?: string | null;
  cuisine?: string | null;
  category?: string | null;
  image?: string | null;
  logoUrl?: string | null;
}

export interface RestaurantCoverAsset {
  src: string;
  alt: string;
  source: "custom" | "store_editorial" | "category_editorial";
}

export interface RestaurantMonogram {
  initials: string;
  bg: string;
  fg: string;
  ring: string;
  label: string;
}

export const EDITORIAL_COVERS = {
  kebab: "https://pikidelivery.com/images/home/kebab-card.webp",
  mexicana: "https://pikidelivery.com/images/home/tacos-card.webp",
  japonesa: "https://pikidelivery.com/images/home/sushi-card.webp",
  hamburguesas: "https://pikidelivery.com/images/home/burger-card.webp",
  pollo: "https://pikidelivery.com/images/home/rooster-card.webp",
  pizza: "https://pikidelivery.com/images/home/pizza-card.webp",
  asiatica: "https://pikidelivery.com/images/home/asian-card.webp",
} as const;

const LEGACY_PLACEHOLDER_PATTERNS: readonly RegExp[] = [
  /ejIfwszsokEgFUXk/i, // Alibaba Kebab Xàtiva brown text placeholder ("KEBAB PIKI · Xàtiva")
  /CFyAzGJkUFVJdesN/i, // Kings Tacos Xàtiva brown text placeholder ("MEXICANA PIKI · Xàtiva")
  /qqnFaSIenuEDMive/i, // Legacy Eleven Burgers Xàtiva cover
  /PSnZzuCOslUOgNQN/i, // Legacy Mr Rooster Xàtiva cover
  /\/catalog\/kazoku\//i, // Blurry cropped menu brochure photo
  /^data:image\/svg\+xml/i, // Inline SVG text placeholder
  /placeholder/i,
  /\/restaurants\/covers\//i, // Previously curated editorial assets are not merchant photos.
  /\/images\/home\//i, // Home stock/editorial photography must retain its disclosure.
];

const GENERIC_PIKI_LOGO_PATTERNS: readonly RegExp[] = [
  /piki-official-mascot/i,
  /piki-mascot/i,
  /piki-delivery/i,
  /piki-favicon/i,
];

const LOCALITY_STOPWORDS = new Set([
  "xativa",
  "jativa",
  "algemesi",
  "alzira",
  "gandia",
  "ontinyent",
  "valencia",
  "canals",
  "alcudia",
  "carcaixent",
  "sueca",
  "cullera",
  "de",
  "del",
  "la",
  "las",
  "el",
  "los",
  "y",
  "i",
]);

interface PaletteSpec {
  bg: string;
  fg: string;
  ring: string;
}

const MONOGRAM_PALETTES: Record<string, PaletteSpec> = {
  kebab: { bg: "#2B1810", fg: "#F8D991", ring: "#5C3524" },
  mexicana: { bg: "#12352C", fg: "#F7D36A", ring: "#245C4D" },
  japonesa: { bg: "#18181B", fg: "#F4E3C1", ring: "#3F3F46" },
  hamburguesas: { bg: "#3B1117", fg: "#FFE29A", ring: "#6E232E" },
  pollo: { bg: "#3B200D", fg: "#FFD782", ring: "#6E3E1B" },
  pizza: { bg: "#421512", fg: "#FDE68A", ring: "#7A2B24" },
  asiatica: { bg: "#1B2432", fg: "#F5C97B", ring: "#35465E" },
};

const FALLBACK_PALETTES: readonly PaletteSpec[] = [
  { bg: "#1E293B", fg: "#F8FAFC", ring: "#334155" },
  { bg: "#292524", fg: "#FDE68A", ring: "#44403C" },
  { bg: "#1A2E25", fg: "#D9F99D", ring: "#2F5242" },
  { bg: "#311B2E", fg: "#FBCFE8", ring: "#582F52" },
  { bg: "#271F1A", fg: "#FED7AA", ring: "#4B3B31" },
];

function normalizeText(value: string | null | undefined): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function isLegacyPlaceholderCover(url: string | null | undefined): boolean {
  const trimmed = url?.trim();
  if (!trimmed) return true;
  return LEGACY_PLACEHOLDER_PATTERNS.some((pattern) => pattern.test(trimmed));
}

export function isGenericPikiLogo(url: string | null | undefined): boolean {
  const trimmed = url?.trim();
  if (!trimmed) return true;
  return GENERIC_PIKI_LOGO_PATTERNS.some((pattern) => pattern.test(trimmed));
}

type CuisineKey = keyof typeof EDITORIAL_COVERS;

function detectStoreEditorialKey(restaurant: Pick<RestaurantMediaInput, "name" | "slug">): CuisineKey | null {
  const slug = normalizeText(restaurant.slug);
  const name = normalizeText(restaurant.name);
  const combined = `${slug} ${name}`;

  if (combined.includes("alibaba")) return "kebab";
  if (combined.includes("kings tacos") || combined.includes("kings-tacos")) return "mexicana";
  if (combined.includes("kazoku")) return "japonesa";
  if (combined.includes("eleven burgers") || combined.includes("eleven-burgers")) return "hamburguesas";
  if (combined.includes("rooster")) return "pollo";
  return null;
}

export function detectCuisineKey(
  restaurant: Pick<RestaurantMediaInput, "name" | "slug" | "cuisine" | "category">,
): CuisineKey {
  const storeKey = detectStoreEditorialKey(restaurant);
  if (storeKey) return storeKey;

  const haystack = normalizeText(
    [restaurant.cuisine, restaurant.category, restaurant.name, restaurant.slug].filter(Boolean).join(" "),
  );

  if (/(pollo|rooster|asador|brocheta|brasa|parrilla|chicken|rotisserie)/.test(haystack)) {
    return "pollo";
  }
  if (/(kebab|durum|doner|shawarma|turc)/.test(haystack)) {
    return "kebab";
  }
  if (/(mexican|taco|burrito|quesadilla|nachos|tex-mex|texmex)/.test(haystack)) {
    return "mexicana";
  }
  if (/(pizza|pizzer|italian|pasta|trattoria|napoletan|napolitan)/.test(haystack)) {
    return "pizza";
  }
  if (/(japon|sushi|nigiri|maki|uramaki|poke)/.test(haystack)) {
    return "japonesa";
  }
  if (/(asiatic|chin|thai|tailand|wok|ramen|gyoza|noodle|dim sum|vietnam|corean)/.test(haystack)) {
    return "asiatica";
  }
  if (/(hamburgues|burger|smash|american)/.test(haystack)) {
    return "hamburguesas";
  }

  return "hamburguesas";
}

export function resolveRestaurantCoverImage(
  restaurant: Pick<RestaurantMediaInput, "name" | "slug" | "cuisine" | "category" | "image">,
): RestaurantCoverAsset {
  const rawImage = restaurant.image?.trim() || "";
  const storeKey = detectStoreEditorialKey(restaurant);

  // If the restaurant uploaded a genuine custom cover photo (not empty and not a legacy placeholder/menu crop),
  // respect it. Otherwise assign the curated high-resolution editorial photography.
  if (rawImage && !isLegacyPlaceholderCover(rawImage)) {
    return {
      src: rawImage,
      alt: `Especialidades de ${restaurant.name}`,
      source: "custom",
    };
  }

  if (storeKey) {
    return {
      src: EDITORIAL_COVERS[storeKey],
      alt: `Foto ilustrativa de cocina ${storeKey}`,
      source: "store_editorial",
    };
  }

  const cuisineKey = detectCuisineKey(restaurant);
  return {
    src: EDITORIAL_COVERS[cuisineKey],
    alt: `Foto ilustrativa de cocina ${cuisineKey}`,
    source: "category_editorial",
  };
}

export function resolveRestaurantLogoUrl(
  restaurant: Pick<RestaurantMediaInput, "logoUrl">,
): string | null {
  const trimmed = restaurant.logoUrl?.trim();
  if (!trimmed || isGenericPikiLogo(trimmed)) {
    return null;
  }
  return trimmed;
}

function hashString(input: string): number {
  let hash = 0;
  for (let index = 0; index < input.length; index += 1) {
    hash = (hash * 31 + input.charCodeAt(index)) >>> 0;
  }
  return hash;
}

export function computeRestaurantInitials(name: string): string {
  const cleanedTokens = name
    .trim()
    .split(/[\s·\-_/]+/)
    .map((token) => token.replace(/[^A-Za-zÀ-ÿ0-9]/g, ""))
    .filter(Boolean);

  const brandTokens = cleanedTokens.filter((token) => !LOCALITY_STOPWORDS.has(normalizeText(token)));
  const tokens = brandTokens.length ? brandTokens : cleanedTokens;

  if (!tokens.length) return "RS";

  if (tokens.length >= 2) {
    return `${tokens[0][0]}${tokens[1][0]}`.toUpperCase();
  }

  const single = tokens[0];
  if (normalizeText(single) === "kazoku") return "KZ";
  if (single.length >= 2) {
    return single.slice(0, 2).toUpperCase();
  }
  return single.toUpperCase();
}

export function buildRestaurantMonogram(
  restaurant: Pick<RestaurantMediaInput, "name" | "slug" | "cuisine" | "category">,
): RestaurantMonogram {
  const initials = computeRestaurantInitials(restaurant.name);
  const storeKey = detectStoreEditorialKey(restaurant);
  const palette = storeKey
    ? MONOGRAM_PALETTES[storeKey]
    : MONOGRAM_PALETTES[detectCuisineKey(restaurant)] ||
      FALLBACK_PALETTES[hashString(normalizeText(restaurant.name)) % FALLBACK_PALETTES.length];

  return {
    initials,
    bg: palette.bg,
    fg: palette.fg,
    ring: palette.ring,
    label: `Monograma de ${restaurant.name}`,
  };
}
