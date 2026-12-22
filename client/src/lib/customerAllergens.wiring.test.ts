import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("Customer product allergen wiring · offline", () => {
  it("uses the shared display for each Home product instead of hiding null/empty arrays", () => {
    const home = read("../pages/Home.tsx");
    expect(home).toContain('import { ProductAllergens } from "@/components/ProductAllergens";');
    const product = home.slice(home.indexOf("{section.items.map((item: MenuItem) => {"), home.indexOf("{addressOpen &&"));
    expect(product).toContain("<ProductAllergens allergens={item.allergens} showPending={false} />");
    expect(home).toContain("{PENDING_ALLERGEN_INFORMATION}");
    expect(product).not.toContain("item.allergens?.length");
    expect(product).not.toContain("Puede contener trazas");
    expect(product.indexOf("<ProductAllergens")).toBeLessThan(product.indexOf("setCustomizing({ restaurant: selectedRestaurant, item })"));
  });
  it("keeps the same shared display visible in the customizer before modifier controls", () => {
    const source = read("../components/ProductCustomizer.tsx");
    expect(source).toContain("<ProductAllergens allergens={item.allergens} />");
    expect(source.indexOf("<ProductAllergens")).toBeLessThan(source.indexOf("{groups.map(group =>"));
    expect(source).toContain("const unitPrice = getMenuItemUnitPrice(item, selections);");
    expect(source).toContain("const isValid = priceValid && selectionsAreValid(item, selections);");
    expect(source).toContain("disabled={!isValid}");
    // The click must revalidate as well as disable the button; expecting the old
    // unguarded handler would reject the intentional catalogue-safety protection.
    expect(source).toContain("onClick={() => { if (isValid && selectionsAreValid(item, selections)) onAdd(selections, quantity, notes.trim()); }}");
  });
});
