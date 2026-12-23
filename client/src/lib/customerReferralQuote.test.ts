import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { withReferralPromoCode } from "./referralCoupons";

const source = readFileSync(new URL("../pages/Home.tsx", import.meta.url), "utf8");
const ast = ts.createSourceFile("Home.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const expressions: Record<string, string> = {};
function visit(node: ts.Node) {
  if (ts.isVariableDeclaration(node) && ["quoteInput", "promoCode"].includes(node.name.getText(ast))) expressions[node.name.getText(ast)] = node.initializer!.getText(ast);
  ts.forEachChild(node, visit);
}
visit(ast);
function evaluate(name: string, context: Record<string, unknown>) {
  const js = ts.transpileModule(`const result = ${expressions[name]};`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  return new Function(...Object.keys(context), `${js}\nreturn result;`)(...Object.values(context));
}

describe("Home quote con bono · expresiones de producción con dependencias simuladas", () => {
  it.each(["stripe", "bizum", "cash"])("incluye promoCode en la quote real de %s y conserva horario y cesta", paymentMethod => {
    const baseQuoteInput = { restaurantId: "r", items: [{ id: "p", quantity: 2 }], paymentMethod, deliveryLocation: { latitude: 39, longitude: -0.5 } };
    const result = evaluate("quoteInput", { useMemo: (factory: () => unknown) => factory(), hasValidScheduledSlot: () => true, paymentRestaurant: {}, baseQuoteInput, scheduledFor: "2099-01-01T12:00:00Z", promoCode: " ref-abc-1 ", isAuthenticated: true, withReferralPromoCode });
    expect(result).toEqual({ ...baseQuoteInput, scheduledFor: "2099-01-01T12:00:00Z", promoCode: "REF-ABC-1" });
  });
  it("no envía bono de cuenta en quote invitada ni introduce campos cuando no se usa bono", () => {
    for (const [isAuthenticated, promoCode] of [[false, "REF-ABC-1"], [true, ""]]) {
      const baseQuoteInput = { restaurantId: "r", items: [], paymentMethod: "stripe" };
      const result = evaluate("quoteInput", { useMemo: (factory: () => unknown) => factory(), hasValidScheduledSlot: () => false, paymentRestaurant: {}, baseQuoteInput, scheduledFor: null, promoCode, isAuthenticated, withReferralPromoCode });
      expect(result).toBe(baseQuoteInput); expect(result).not.toHaveProperty("promoCode");
    }
  });
  it.each([
    { isAuthenticated: true, id: "A", same: true, expected: "REF-ABC-1" },
    { isAuthenticated: false, id: undefined, same: true, expected: "" },
    { isAuthenticated: true, id: "B", same: true, expected: "" },
    { isAuthenticated: true, id: "A", same: false, expected: "" },
  ])("no conserva el bono de otra cuenta/época: %j", ({ isAuthenticated, id, same, expected }) => {
    expect(evaluate("promoCode", { isAuthenticated, user: id ? { id } : null, referralPromo: { accountId: "A", scope: 1, code: "REF-ABC-1" }, trackingSession: { sameRequest: () => same } })).toBe(expected);
  });
});
