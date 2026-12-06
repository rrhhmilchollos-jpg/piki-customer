import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { customerQuoteExpectationSchema } from "../../../shared/customerQuoteInput";

const source = readFileSync(new URL("../../../server/routers.ts", import.meta.url), "utf8");
const ast = ts.createSourceFile("routers.ts", source, ts.ScriptTarget.Latest, true);
let basket = "", quote = "", checkout = "";
function visit(node: ts.Node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(ast) === "basketInput") basket = node.initializer!.getText(ast);
  if (ts.isPropertyAssignment(node) && node.name.getText(ast) === "order" && ts.isCallExpression(node.initializer)) {
    const object = node.initializer.arguments[0];
    if (ts.isObjectLiteralExpression(object)) for (const entry of object.properties) if (ts.isPropertyAssignment(entry)) {
      if (entry.name.getText(ast) === "quote") quote = entry.initializer.getText(ast);
      if (entry.name.getText(ast) === "checkout") checkout = entry.initializer.getText(ast);
    }
  }
  ts.forEachChild(node, visit);
}
visit(ast);
const effects = vi.fn(() => { throw new Error("Forbidden legacy effect"); });
const procedure = { input(schema: z.ZodType) {
  return { query(handler: any) { return (input: unknown) => handler({ input: schema.parse(input), ctx: {} }); },
    mutation(handler: any) { return async (input: unknown) => handler({ input: schema.parse(input), ctx: {} }); } };
} };
const js = ts.transpileModule(`const basketInput = ${basket}; const quote = ${quote}; const checkout = ${checkout};`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
const handlers = new Function("z", "customerQuoteExpectationSchema", "modifierSelectionInput", "publicProcedure", "protectedProcedure", "TRPCError", "trustedCheckoutOrigin", "createOrderRecord", "createCheckoutSession", "assertLocalOrderWritesEnabled", `${js}\nreturn {quote, checkout};`)(z, customerQuoteExpectationSchema, z.object({ groupId: z.string(), optionIds: z.array(z.string()) }), procedure, procedure, TRPCError, effects, effects, effects, () => { throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "El ciclo de pedidos local está desactivado." }); });
const amounts = { subtotalCents: 1000, deliveryFeeCents: 299, serviceFeeCents: 50, creditAppliedCents: 300, totalCents: 1049 };
const input = { restaurantId: "r", address: "Calle test 1", customerEmail: "cliente@example.test", items: [{ id: "p", quantity: 1 }], deliveryLocation: { latitude: 39, longitude: -0.5 }, paymentMethod: "stripe", expectation: { ...amounts, quoteToken: "a".repeat(64) } };

describe("AppRouter contract only, no invented SQL quote/fallback", () => {
  it.each(["bizum", "cash"])("local %s quote remains central-only before all effects", paymentMethod => {
    expect(() => handlers.quote({ ...input, paymentMethod })).toThrow("La cotización debe realizarse en la API central");
  });
  it("canonical Bizum without an expectation never silently turns into legacy card checkout", async () => {
    effects.mockClear(); const { expectation, ...legacy } = input;
    await expect(handlers.checkout({ ...legacy, paymentMethod: "bizum" })).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    expect(effects).not.toHaveBeenCalled();
  });
  it("local quote fails closed with both explicit Stripe and omitted legacy method", () => {
    expect(() => handlers.quote(input)).toThrow("La cotización debe realizarse en la API central");
    const { paymentMethod, ...legacy } = input; expect(() => handlers.quote(legacy)).toThrow("La cotización debe realizarse en la API central");
  });
  it("new exact expectation refuses SQL checkout before legacy origin/order/Stripe effects", async () => {
    effects.mockClear(); await expect(handlers.checkout(input)).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" }); expect(effects).not.toHaveBeenCalled();
  });
  it.each([{ quoteToken: "F".repeat(64) }, { totalCents: 1.2 }, { creditAppliedCents: -1 }, { injected: 1 }])("strict malformed expectation rejects before effects: %j", async changes => {
    effects.mockClear(); await expect(handlers.checkout({ ...input, expectation: { ...input.expectation, ...changes } })).rejects.toThrow(); expect(effects).not.toHaveBeenCalled();
  });
  it("net-zero new expectation remains accepted by schema then blocked locally; legacy total zero is rejected", async () => {
    effects.mockClear(); await expect(handlers.checkout({ ...input, total: 0, expectation: { ...input.expectation, creditAppliedCents: 1349, totalCents: 0 } })).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    expect(effects).not.toHaveBeenCalled(); const { expectation, ...legacy } = input; await expect(handlers.checkout({ ...legacy, total: 0 })).rejects.toThrow("legacy debe ser positivo");
  });
});
