import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { z } from "zod";
import { loadOfficialMunicipalities, municipalityComboboxOptions, queryMunicipalities, searchMunicipalities } from "./municipalities";
import { mapPublicCataloguePayload } from "../../../server/publicCatalogAdapter";
import { addBasketItem, emptyBasket, reconcileBasket, selectionsAreValid } from "./customerBasket";
import { isMenuItemOrderable, selectionMaximum, selectionMinimum } from "./menu";
import type { MenuItem } from "../../../server/catalog";
function apiMenuModule() {
  const source = readFileSync(new URL("./helper/fixtures/menuModifiers.ts", import.meta.url), "utf8");
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports: any = {}; new Function("exports", js)(exports); return exports;
}
const apiMenu = apiMenuModule();
const contractSource = readFileSync(new URL("./helper/fixtures/menuContract.ts", import.meta.url), "utf8");
const contractJs = ts.transpileModule(contractSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const apiContract: any = {};
new Function("require", "exports", contractJs)((id: string) => { if (id === "zod") return { z }; throw new Error(`Unmocked dependency ${id}`); }, apiContract);
afterEach(() => vi.unstubAllGlobals());

describe("token aggregate search, validated API -> combobox and official fallback", () => {
  it.each([["xativa valencia", "46145"], ["xativa 46", "46145"], ["46145 valencia", "46145"], ["algemesi valencia", "46029"], ["madrid 28", "28079"], ["cabanes girona", "17030"], ["cabanes castellon", "12033"], ["cabanes 17", "17030"]])("preserves API result and fallback for %s", async (query, code) => {
    const all = await loadOfficialMunicipalities(); const item = all.find(p => p.code === code)!;
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ items: [item] }) })));
    const apiItems = await queryMunicipalities("https://api.example.test", query);
    expect(municipalityComboboxOptions(apiItems, [], query, query).map(p => p.code)).toContain(code);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline mocked"); }));
    const fallback = await queryMunicipalities("https://api.example.test", query);
    expect(fallback.map(p => p.code)).toContain(code);
    expect(municipalityComboboxOptions(fallback, [], query, query).map(p => p.code)).toContain(code);
  });
  it("matches tokens split between alias, name, province and code; preserves exact priorities", () => {
    const places = [{ code: "01001", name: "Villa", province: "Álava", aliases: ["Pueblo Viejo"] }, { code: "02001", name: "Villa", province: "Albacete" }, { code: "01002", name: "Villa Grande", province: "Álava" }];
    expect(searchMunicipalities(places, "viejo alava 01").map(p => p.code)).toEqual(["01001"]);
    expect(searchMunicipalities(places, "villa albacete").map(p => p.code)).toEqual(["02001"]);
    expect(searchMunicipalities(places, "villa")[0].name).toBe("Villa"); expect(searchMunicipalities(places, "01001")[0].code).toBe("01001");
  });
  it("does not incompatibly filter a valid API match even when server omits matching alias", async () => {
    const returned = [{ code: "46145", name: "Xàtiva", province: "Valencia" }];
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ items: returned }) })));
    const items = await queryMunicipalities("https://api.example.test", "jatiba valencia");
    expect(municipalityComboboxOptions(items, [], "jatiba valencia", "jatiba valencia")).toEqual(returned);
    expect(municipalityComboboxOptions(items, [], "madrid", "jatiba valencia")).toEqual([]);
  });
  it("invalid alias payload falls back instead of breaking aggregation", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ items: [{ code: "46145", name: "Xàtiva", province: "Valencia", aliases: [3] }] }) })));
    expect((await queryMunicipalities("https://api.example.test", "xativa valencia"))[0].code).toBe("46145");
  });
});
const rows = (available: boolean[], minimum = 2, maximum = 3) => [{ id: "r", name: "R", isActive: true, onboardingStatus: "approved", availabilityStatus: "available", canOrder: true, menu: [{ id: "p", name: "P", description: "", price: 10, modifiers: [{ id: "g", name: "Required", required: true, minSelections: minimum, maxSelections: maximum, optionItems: available.map((active, i) => ({ id: `o-${i}`, name: `O ${i}`, price: 0, available: active })) }] }] }];

describe("API menu contract: pause does not lower contractual limits", () => {
  it.each([[true, true, true], [true, true, false], [true, false, false], [false, false, false]])("API helper and Customer preserve min2/max3 with active=%j", (...active) => {
    const payload = rows(active);
    const before = JSON.stringify(payload);
    payload[0].menu = apiContract.normalizePartnerMenuItems(apiContract.partnerMenuItemsSchema.parse(payload[0].menu));
    const rawItem = payload[0].menu[0]; const apiGroups = apiMenu.modifierGroupsForItem(rawItem);
    expect(rawItem.modifiers[0].optionItems.map(option => option.available)).toEqual(active);
    expect(JSON.stringify(rows(active))).toBe(before);
    expect(apiGroups[0].minSelections).toBe(2); expect(apiGroups[0].maxSelections).toBe(3);
    const catalogue = mapPublicCataloguePayload(payload)!;
    if (active.filter(Boolean).length < 2) {
      expect(catalogue).toEqual([]); expect(() => apiMenu.quoteMenuItem(rawItem, [], false)).toThrow();
      expect(addBasketItem(emptyBasket, { ...payload[0], menu: [] } as any, rawItem as any, [])).toBe(emptyBasket);
    } else {
      const item = catalogue[0].menu[0];
      expect(item.modifierGroups?.[0].minSelections).toBe(2); expect(item.modifierGroups?.[0].maxSelections).toBe(3);
      const selections = [{ groupId: "g", optionIds: ["o-0", "o-1"] }];
      expect(selectionsAreValid(item, selections)).toBe(true); expect(apiMenu.quoteMenuItem(rawItem, selections, false).unitPriceCents).toBe(1000);
    }
  });
  it("pause total/partial/reactivation preserves input/history and invalidates rather than removes basket", () => {
    const input = rows([true, true, true]); const snapshot = JSON.stringify(input);
    const original = mapPublicCataloguePayload(input)![0]; const basket = addBasketItem(emptyBasket, original, original.menu[0], [{ groupId: "g", optionIds: ["o-0", "o-1"] }]);
    const paused = mapPublicCataloguePayload(rows([true, false, false]))!; const invalid = reconcileBasket(basket, paused);
    expect(invalid.invalidReason).toBeTruthy(); expect(invalid.lines).toHaveLength(1);
    const restored = reconcileBasket(invalid, [mapPublicCataloguePayload(rows([true, true, true]))![0]]);
    expect(restored.invalidReason).toBeUndefined(); expect(restored.lines[0].item.modifierGroups?.[0].minSelections).toBe(2); expect(restored.lines[0].item.modifierGroups?.[0].maxSelections).toBe(3);
    expect(JSON.stringify(input)).toBe(snapshot);
  });
  it("scheduled reservation accepts a future-slot basket while restaurant is closed, but immediate ordering remains blocked", () => {
    const open = mapPublicCataloguePayload(rows([true, true, true]))![0];
    const closed = { ...open, canOrder: false };
    const selections = [{ groupId: "g", optionIds: ["o-0", "o-1"] }];
    expect(addBasketItem(emptyBasket, closed, closed.menu[0], selections)).toBe(emptyBasket);
    const scheduled = addBasketItem(emptyBasket, closed, closed.menu[0], selections, 1, true);
    expect(scheduled.lines).toHaveLength(1);
    expect(reconcileBasket(scheduled, [{ ...closed }]).invalidReason).toBeTruthy();
    const refreshed = reconcileBasket(scheduled, [{ ...closed }], true);
    expect(refreshed.invalidReason).toBeUndefined();
    expect(refreshed.lines).toHaveLength(1);
  });
  it("a scheduled reservation still rejects paused products and inactive restaurants", () => {
    const restaurant = mapPublicCataloguePayload(rows([true, true, true]))![0];
    const selections = [{ groupId: "g", optionIds: ["o-0", "o-1"] }];
    const scheduled = addBasketItem(emptyBasket, { ...restaurant, canOrder: false }, restaurant.menu[0], selections, 1, true);
    const paused = { ...restaurant, canOrder: false, menu: restaurant.menu.map(item => ({ ...item, available: false })) };
    expect(reconcileBasket(scheduled, [paused], true).invalidReason).toContain("producto");
    const inactive = { ...restaurant, availabilityStatus: "inactive" } as any;
    expect(addBasketItem(emptyBasket, inactive, inactive.menu[0], selections, 1, true)).toBe(emptyBasket);
  });
  it("required legacy min omitted/zero remains required; API absent/vetoed product cannot be selected", () => {
    const raw: any = rows([false], 0, 1); delete raw[0].menu[0].modifiers[0].minSelections;
    expect(mapPublicCataloguePayload(raw)).toEqual([]);
    expect(apiMenu.modifierGroupsForItem(raw[0].menu[0])[0].minSelections).toBe(1);
    const item: MenuItem = { id: "p", name: "P", description: "", price: 10, modifierGroups: [{ id: "g", name: "G", required: true, options: [] }] };
    expect(selectionsAreValid(item, [])).toBe(false); expect(selectionMinimum(item.modifierGroups![0])).toBe(1); expect(isMenuItemOrderable(undefined)).toBe(false);
    expect(selectionsAreValid({ ...item, orderable: false, modifierGroups: [] }, [])).toBe(false);
    expect(mapPublicCataloguePayload([{ ...rows([true])[0], menu: [{ ...item, orderable: false }] }])).toEqual([]);
  });
  it("does not clamp max or raise invalid max below min; paused optional options stay unselectable", () => {
    const item: MenuItem = { id: "p", name: "P", description: "", price: 10, modifierGroups: [{ id: "g", name: "G", minSelections: 2, maxSelections: 3, options: [{ id: "a", name: "A", price: 0 }, { id: "b", name: "B", price: 0 }] }] };
    expect(selectionMaximum(item.modifierGroups![0])).toBe(3); expect(isMenuItemOrderable(item)).toBe(true);
    item.modifierGroups![0].maxSelections = 1; expect(isMenuItemOrderable(item)).toBe(false);
    expect(mapPublicCataloguePayload(rows([true, true], 2, 1))).toEqual([]);
  });
});
