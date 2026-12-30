import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as icons from "lucide-react";
import { JSDOM } from "jsdom";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import type { Restaurant } from "../../../server/catalog";
import { customerCatalogueUnavailableLabel } from "@/lib/customerCatalogueView";
import { hasPublishedOrderAvailability, publishedDeliveryEstimate } from "@/lib/customerCardSignals";
import { publishedClosingSoon, publishedHoursLabel, publishedWeeklyHoursLabel } from "@/lib/publishedOpeningHours";
import { CustomerImage } from "./CustomerImage";

// The production card is intentionally still inline in Home. Compile only that
// exact function, avoiding Home's unrelated checkout/auth effects and imports.
const homeSource = readFileSync(new URL("../pages/Home.tsx", import.meta.url), "utf8");
const cssSource = readFileSync(new URL("../index.css", import.meta.url), "utf8");
const cardStart = homeSource.indexOf("function RestaurantCard(");
const cardEnd = homeSource.indexOf("\nexport default function Home", cardStart);
if (cardStart < 0 || cardEnd < 0) throw new Error("Inline RestaurantCard source not found");
const cardSource = homeSource.slice(cardStart, cardEnd);
const compiled = ts.transpileModule(cardSource, {
  compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None },
}).outputText;
type CardProps = { restaurant: Restaurant; onOpen: (restaurant: Restaurant) => void; now: number };
const RestaurantCard = runInNewContext(`${compiled}\nRestaurantCard;`, {
  React, ...icons,
  CustomerImage,
  useFavoriteIds: () => [],
  toggleFavoriteId: vi.fn(),
  toast: { error: vi.fn(), success: vi.fn() },
  money: new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }),
  isRestaurantOrderable: hasPublishedOrderAvailability,
  hasPublishedOrderAvailability,
  publishedDeliveryEstimate,
  publishedClosingSoon,
  publishedHoursLabel,
  publishedWeeklyHoursLabel,
  restaurantUnavailableMessage: customerCatalogueUnavailableLabel,
}) as (props: CardProps) => React.ReactElement;

const now = Date.parse("2026-12-06T10:00:00+01:00");
const fixture = (extra: Partial<Restaurant> = {}): Restaurant => ({
  id: "merchant-closed", name: "Alibaba Kebab Xàtiva", locality: "Xàtiva", category: "Kebab",
  listingType: "official_partner", onboardingStatus: "approved", availabilityStatus: "available",
  isActive: true, canOrder: false, isOpen: false, withinHours: false, reason: "closed", reviews: 0,
  image: "/merchant-cover.webp", menu: [{ id: "dish", name: "Plato", description: "", price: 10 }],
  ...extra,
});
function renderCard(restaurant: Restaurant, viewport = 375) {
  const markup = renderToStaticMarkup(React.createElement(RestaurantCard, { restaurant, now, onOpen: () => {} }));
  // jsdom does not implement pixel layout; these tests enforce the DOM and CSS
  // constraints responsible for readable cards at both narrow viewport sizes.
  const dom = new JSDOM(`<main class="piki-app"><section id="restaurantes">${markup}</section></main>`);
  Object.defineProperty(dom.window, "innerWidth", { value: viewport });
  return dom.window.document;
}
function cssRule(selector: string) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const body = cssSource.match(new RegExp(`${escaped}\\s*\\{([^}]+)\\}`))?.[1];
  expect(body, `missing CSS rule: ${selector}`).toBeDefined();
  return body!;
}

describe("RestaurantCard · status and mobile identity", () => {
  it.each([
    ["closed", {}],
    ["closed Gold founder", { goldFounder: true }],
    ["closed golden founder", { goldenFounder: true }],
    ["closed with free delivery", { freeDeliveryEligible: true }],
    ["closed with both labels", { goldenFounder: true, freeDeliveryEligible: true }],
    ["closed without a cover", { image: undefined }],
  ] as const)("renders exactly one canonical closed status: %s", (_name, extra) => {
    const restaurant = fixture(extra);
    const snapshot = JSON.stringify(restaurant);
    const document = renderCard(restaurant);
    expect(document.body.textContent?.match(/Cerrado ahora/g)).toHaveLength(1);
    const statuses = document.querySelectorAll("[data-restaurant-status]");
    expect(statuses).toHaveLength(1);
    expect(statuses[0].textContent).toBe("Cerrado ahora");
    expect(statuses[0].closest(".restaurant-card__media")).toBeNull();
    expect(document.querySelector(".restaurant-card__media")?.textContent).not.toContain("Cerrado ahora");
    expect(document.body.textContent).not.toContain("Admite pedidos");
    expect(document.body.textContent).toContain("Consultar carta · programar");
    expect(JSON.stringify(restaurant)).toBe(snapshot);
  });

  it.each([
    ["paused", { reason: "paused" }, "Pedidos pausados"],
    ["unknown", { canOrder: undefined, isOpen: undefined, withinHours: undefined, reason: undefined }, "Disponibilidad por confirmar"],
  ] as const)("preserves the genuine %s signal instead of inventing an open/closed status", (_name, extra, label) => {
    const restaurant = fixture(extra);
    const snapshot = JSON.stringify(restaurant);
    const document = renderCard(restaurant);
    expect(document.querySelector("[data-restaurant-status]")?.textContent).toBe(label);
    expect(document.body.textContent).not.toContain("Cerrado ahora");
    expect(document.body.textContent).not.toContain("Admite pedidos");
    expect(JSON.stringify(restaurant)).toBe(snapshot);
  });

  it("does not label a genuinely open partner closed or mutate published orderability", () => {
    const restaurant = fixture({ canOrder: true, isOpen: true, withinHours: true, reason: "open", etaMinutes: [20, 30] });
    const snapshot = JSON.stringify(restaurant);
    const document = renderCard(restaurant);
    expect(document.querySelectorAll("[data-restaurant-status]")).toHaveLength(0);
    expect(document.body.textContent).not.toContain("Cerrado ahora");
    expect(document.body.textContent).toContain("Admite pedidos · confirma tu dirección");
    expect(document.body.textContent).toContain("20–30 min");
    expect(JSON.stringify(restaurant)).toBe(snapshot);
  });

  it("removes only the novelty labels while preserving the rating star and other card details", () => {
    const unrated = fixture({ canOrder: true, isOpen: true, withinHours: true, reason: "open", promoted: true, fee: 3.99, etaMinutes: [20, 35] });
    const unratedDocument = renderCard(unrated);
    expect(unratedDocument.body.textContent).not.toMatch(/nuevo/i);
    expect(unratedDocument.querySelector(".lucide-star")).not.toBeNull();
    expect(unratedDocument.querySelector(".restaurant-card__media")?.textContent).toContain("Destacado");
    expect(unratedDocument.querySelector(".restaurant-card__media")?.textContent).toContain("Abierto ahora");
    expect(unratedDocument.body.textContent).toContain("20–35 min");
    expect(unratedDocument.body.textContent).toMatch(/Envío\s+3,99\s+€/);

    const ratedDocument = renderCard(fixture({ canOrder: true, isOpen: true, withinHours: true, reason: "open", rating: 4.8, reviews: 16 }));
    expect(ratedDocument.body.textContent).not.toMatch(/nuevo/i);
    expect(ratedDocument.body.textContent).toContain("4.8 (16)");
    expect(ratedDocument.querySelector(".lucide-star")).not.toBeNull();
  });

  it.each([320, 375])("keeps the complete merchant heading and locality outside cropped media at %ipx", (viewport) => {
    const restaurant = fixture({
      name: "Restaurante Kazoku Xàtiva — especialidades japonesas y cocina de temporada",
      locality: "L’Alcúdia de Crespins — comarca de la Costera",
      logoUrl: "/merchant-logo.webp",
    });
    const document = renderCard(restaurant, viewport);
    const heading = document.querySelector("h3")!;
    const locality = document.querySelector(".restaurant-card__locality")!;
    const identity = document.querySelector(".restaurant-card__identity")!;
    const media = document.querySelector(".restaurant-card__media")!;
    expect(heading.textContent).toBe(restaurant.name);
    expect(locality.textContent).toBe(restaurant.locality);
    expect(identity.contains(heading)).toBe(true);
    expect(identity.contains(locality)).toBe(true);
    expect(identity.contains(document.querySelector(".restaurant-card__action"))).toBe(false);
    for (const node of [identity, heading, locality, locality.querySelector("span")!]) {
      expect(node.closest("button")).toBeNull();
      expect(media.contains(node)).toBe(false);
      expect(node.className).not.toMatch(/truncate|line-clamp|hidden|absolute|shrink-0|nowrap/);
    }
    expect(identity.className).toContain("w-full");
    expect(identity.className).toContain("min-w-0");
    expect(cssRule(".restaurant-card__identity")).toMatch(/display:\s*block/);
    expect(cssRule(".restaurant-card__identity")).toMatch(/width:\s*100%/);
    const textRules = cssRule(".restaurant-card__locality > span");
    expect(textRules).toMatch(/white-space:\s*normal/);
    expect(textRules).toMatch(/overflow-wrap:\s*anywhere/);
    expect(textRules).toMatch(/overflow:\s*visible/);
    expect(textRules).toMatch(/line-height:\s*1\.35/);
    expect(cssSource).toContain('.piki-app[data-native-customer="true"] #restaurantes .restaurant-card__body { padding: .85rem; padding-top: 2rem; }');
  });

  it("exposes the merchant as a semantic heading and labels independent card/favorite controls", () => {
    const restaurant = fixture();
    const document = renderCard(restaurant);
    const heading = document.querySelector("h3")!;
    const article = document.querySelector("article")!;
    const open = document.querySelector(".restaurant-card__open")!;
    expect(article.getAttribute("aria-labelledby")).toBe(heading.id);
    expect(heading.closest("button")).toBeNull();
    expect(open.getAttribute("aria-label")).toBe(`Ver carta de ${restaurant.name} · Xàtiva`);
    expect(document.getElementById(open.getAttribute("aria-describedby")!)?.textContent).toBe("Cerrado ahora");
    expect(document.querySelectorAll("button")).toHaveLength(2);
    expect(document.querySelector('button[aria-pressed="false"]')?.getAttribute("aria-label")).toBe(`Guardar ${restaurant.name} en favoritos`);
  });

  it("continues opening the original closed restaurant for menu/scheduling information", () => {
    const restaurant = fixture();
    const onOpen = vi.fn();
    const element = RestaurantCard({ restaurant, now, onOpen });
    const children = (element.props as { children: React.ReactNode[] }).children;
    const open = children.find(child => React.isValidElement(child) && (child.props as { className?: string }).className?.includes("restaurant-card__open")) as React.ReactElement<{ onClick: () => void }>;
    open.props.onClick();
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(restaurant);
    expect(restaurant.canOrder).toBe(false);
    expect(restaurant.reason).toBe("closed");
  });

  it("does not infer a missing locality from photography or a brand name", () => {
    const document = renderCard(fixture({ locality: undefined }));
    expect(document.querySelector(".restaurant-card__locality")?.textContent).toBe("Localidad por confirmar");
  });
});
