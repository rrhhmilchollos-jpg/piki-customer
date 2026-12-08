import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RestaurantAvatar } from "@/components/RestaurantAvatar";
import {
  EDITORIAL_COVERS,
  buildRestaurantMonogram,
  computeRestaurantInitials,
  isGenericPikiLogo,
  isLegacyPlaceholderCover,
  resolveRestaurantCoverImage,
  resolveRestaurantLogoUrl,
} from "./restaurantMedia";

describe("restaurantMedia editorial covers and avatars", () => {
  it("ships every editorial cover image asset in client/public", () => {
    for (const coverPath of Object.values(EDITORIAL_COVERS)) {
      const assetPath = coverPath.startsWith("http://") || coverPath.startsWith("https://") ? new URL(coverPath).pathname : coverPath;
      const diskPath = resolve(process.cwd(), "client/public", assetPath.replace(/^\//, ""));
      expect(existsSync(diskPath), `missing editorial asset: ${coverPath}`).toBe(true);
    }
  });

  it("replaces legacy brown text placeholders and Kazoku menu crops with editorial photography", () => {
    const alibaba = resolveRestaurantCoverImage({
      name: "Alibaba Kebab Xàtiva",
      slug: "alibaba-kebab-xativa",
      cuisine: "Kebab",
      category: "Kebab",
      image: "https://files.manuscdn.com/user_upload_by_module/session_file/310519663930818102/ejIfwszsokEgFUXk.jpg",
    });
    expect(alibaba.src).toBe("https://pikidelivery.com/images/home/kebab-card.webp");
    expect(alibaba.source).toBe("store_editorial");

    const kingsTacos = resolveRestaurantCoverImage({
      name: "Kings Tacos Xàtiva",
      slug: "kings-tacos-xativa",
      cuisine: "Mexicana",
      category: "Mexicana",
      image: "https://files.manuscdn.com/user_upload_by_module/session_file/310519663930818102/CFyAzGJkUFVJdesN.jpg",
    });
    expect(kingsTacos.src).toBe("https://pikidelivery.com/images/home/tacos-card.webp");
    expect(kingsTacos.source).toBe("store_editorial");

    const kazokuXativa = resolveRestaurantCoverImage({
      name: "Kazoku Xàtiva",
      slug: "kazoku-xativa-mwbj9yzr",
      cuisine: "Japonesa y asiática",
      category: "Restaurante japonés",
      image: "/catalog/kazoku/v20261112/kazoku-01.jpg",
    });
    expect(kazokuXativa.src).toBe("https://pikidelivery.com/images/home/sushi-card.webp");
    expect(kazokuXativa.source).toBe("store_editorial");

    const elevenBurgers = resolveRestaurantCoverImage({
      name: "Eleven Burgers Xàtiva",
      slug: "eleven-burgers-xativa",
      cuisine: "Hamburguesas",
      category: "Hamburguesas",
      image: "https://files.manuscdn.com/user_upload_by_module/session_file/310519663972831320/qqnFaSIenuEDMive.jpg",
    });
    expect(elevenBurgers.src).toBe("https://pikidelivery.com/images/home/burger-card.webp");

    const mrRooster = resolveRestaurantCoverImage({
      name: "Mr Rooster Xàtiva",
      slug: "rooster-kebab-xativa",
      cuisine: "Kebab",
      category: "Kebab",
      image: "https://files.manuscdn.com/user_upload_by_module/session_file/310519663931061405/PSnZzuCOslUOgNQN.jpg",
    });
    expect(mrRooster.src).toBe("https://pikidelivery.com/images/home/rooster-card.webp");
  });

  it("assigns verified cuisine covers when a new restaurant has no uploaded photo", () => {
    expect(
      resolveRestaurantCoverImage({
        name: "Taquería El Sol",
        slug: "taqueria-el-sol",
        cuisine: "Mexicana",
        category: "Tacos",
        image: "",
      }).src,
    ).toBe(EDITORIAL_COVERS.mexicana);

    expect(
      resolveRestaurantCoverImage({
        name: "Asador La Brasa",
        slug: "asador-la-brasa",
        cuisine: "Pollo asado",
        category: "Asador",
        image: "",
      }).src,
    ).toBe(EDITORIAL_COVERS.pollo);

    expect(
      resolveRestaurantCoverImage({
        name: "Kazoku Algemesí",
        slug: "kazoku-algemesi-mwdjf1zd",
        cuisine: "Japonesa",
        category: "Restaurante",
        image: "",
      }).src,
    ).toBe(EDITORIAL_COVERS.japonesa);

    expect(
      resolveRestaurantCoverImage({
        name: "Pizzería Vesuvio",
        slug: "pizzeria-vesuvio",
        cuisine: "Italiana",
        category: "Pizzería",
        image: "",
      }).src,
    ).toBe(EDITORIAL_COVERS.pizza);

    expect(
      resolveRestaurantCoverImage({
        name: "Wok Dragón",
        slug: "wok-dragon",
        cuisine: "Comida asiática",
        category: "Wok y noodles",
        image: "",
      }).src,
    ).toBe(EDITORIAL_COVERS.asiatica);
  });

  it("preserves a genuine custom photo uploaded by a merchant", () => {
    const custom = resolveRestaurantCoverImage({
      name: "Alibaba Kebab Xàtiva",
      slug: "alibaba-kebab-xativa",
      cuisine: "Kebab",
      category: "Kebab",
      image: "https://api.pikidelivery.com/api/v1/catalog/assets/alibaba-real-photo-2026.jpg",
    });
    expect(custom.src).toBe("https://api.pikidelivery.com/api/v1/catalog/assets/alibaba-real-photo-2026.jpg");
    expect(custom.source).toBe("custom");
    expect(isLegacyPlaceholderCover(custom.src)).toBe(false);
  });

  it("never renders the generic yellow PIKI mascot as a restaurant avatar and computes clean brand monograms", () => {
    expect(computeRestaurantInitials("Alibaba Kebab Xàtiva")).toBe("AK");
    expect(computeRestaurantInitials("Kings Tacos Xàtiva")).toBe("KT");
    expect(computeRestaurantInitials("Kazoku Xàtiva")).toBe("KZ");
    expect(computeRestaurantInitials("Eleven Burgers Xàtiva")).toBe("EB");
    expect(computeRestaurantInitials("Mr Rooster Xàtiva")).toBe("MR");

    expect(isGenericPikiLogo("/piki-official-mascot-192.png")).toBe(true);
    expect(resolveRestaurantLogoUrl({ logoUrl: "/piki-official-mascot-192.png" })).toBeNull();
    expect(resolveRestaurantLogoUrl({ logoUrl: "https://cdn.example.com/kazoku-logo.png" })).toBe(
      "https://cdn.example.com/kazoku-logo.png",
    );

    const monogramHtml = renderToStaticMarkup(
      createElement(RestaurantAvatar, {
        restaurant: {
          name: "Alibaba Kebab Xàtiva",
          slug: "alibaba-kebab-xativa",
          cuisine: "Kebab",
          category: "Kebab",
          logoUrl: null,
        },
      }),
    );
    expect(monogramHtml).toContain("AK");
    expect(monogramHtml).not.toContain("piki-official-mascot");
    expect(monogramHtml).not.toContain("#FFD72E");

    const logoHtml = renderToStaticMarkup(
      createElement(RestaurantAvatar, {
        restaurant: {
          name: "Kazoku Xàtiva",
          slug: "kazoku-xativa-mwbj9yzr",
          cuisine: "Japonesa",
          category: "Restaurante japonés",
          logoUrl: "https://cdn.example.com/kazoku-logo.png",
        },
      }),
    );
    expect(logoHtml).toContain("https://cdn.example.com/kazoku-logo.png");
    expect(logoHtml).toContain('alt="Logo de Kazoku Xàtiva"');

    const monogram = buildRestaurantMonogram({
      name: "Kings Tacos Xàtiva",
      slug: "kings-tacos-xativa",
      cuisine: "Mexicana",
      category: "Mexicana",
    });
    expect(monogram.initials).toBe("KT");
    expect(monogram.bg).not.toBe("#FFD72E");
  });
});
