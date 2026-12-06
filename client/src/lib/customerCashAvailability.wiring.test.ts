import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import { basketQuoteInput } from "./customerBasket";
import { customerCashWithoutCardAvailable, selectCustomerPaymentMethod } from "./customerPaymentMethods";

const source = readFileSync(new URL("../pages/Home.tsx", import.meta.url), "utf8");
const ast = ts.createSourceFile("Home.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let effectiveSource = ""; let selectionEffect = "";
function visit(node: ts.Node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(ast) === "effectivePaymentMethod") effectiveSource = node.initializer!.getText(ast);
  if (ts.isCallExpression(node) && node.expression.getText(ast) === "useEffect" && node.arguments[0]?.getText(ast).includes("setPaymentMethod(effectivePaymentMethod)")) selectionEffect = node.arguments[0].getText(ast);
  ts.forEachChild(node, visit);
}
visit(ast);
function evaluate(expression: string, context: Record<string, any>) {
  const js = ts.transpileModule(`const result = ${expression};`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  return new Function(...Object.keys(context), `${js}\nreturn result;`)(...Object.values(context));
}
const restaurant = { id: "mock", name: "Mock", menu: [], paymentMethods: ["stripe", "cash"], cashPaymentsEnabled: true, cashCardGuaranteeRequired: false };

describe("Home cash availability revocation (real AST; offline, no DOM/E2E)", () => {
  it.each([
    { ...restaurant, cashPaymentsEnabled: false },
    { ...restaurant, paymentMethods: ["stripe", "bizum"] },
    { ...restaurant, allowedPaymentMethods: ["stripe"] },
  ])("revocation %j blocks quotes and never auto-selects card/Bizum", revoked => {
    expect(effectiveSource).not.toBe(""); expect(selectionEffect).not.toBe("");
    const cashPaymentsEnabled = revoked.cashPaymentsEnabled === true;
    const cashWithoutCardAvailable = customerCashWithoutCardAvailable(revoked, cashPaymentsEnabled);
    const context = { isAuthenticated: true, guestPaymentAllowed: true, paymentMethod: "cash", paymentRestaurant: revoked, cashPaymentsEnabled, cashWithoutCardAvailable, selectCustomerPaymentMethod };
    const effectivePaymentMethod = evaluate(effectiveSource, context);
    expect(effectivePaymentMethod).toBeNull();
    expect(basketQuoteInput({ restaurant: revoked, lines: [] }, null, effectivePaymentMethod).paymentMethod).toBeUndefined();
    const setPaymentMethod = vi.fn();
    evaluate(selectionEffect, { ...context, effectivePaymentMethod, setPaymentMethod })();
    expect(setPaymentMethod).not.toHaveBeenCalled();
    const explicitlyChosen = evaluate(effectiveSource, { ...context, paymentMethod: "stripe" });
    expect(explicitlyChosen).toBe("stripe");
    expect(source).toContain("Elige explícitamente otro método publicado para continuar; conservamos tu cesta.");
  });
  it("still allows explicitly approved cash without selecting a card", () => {
    const effective = evaluate(effectiveSource, { isAuthenticated: true, guestPaymentAllowed: true, paymentMethod: "cash", paymentRestaurant: restaurant, cashPaymentsEnabled: true, cashWithoutCardAvailable: true, selectCustomerPaymentMethod });
    expect(effective).toBe("cash");
    expect(basketQuoteInput({ restaurant, lines: [] }, null, effective).paymentMethod).toBe("cash");
  });
  it("does not switch an unavailable online choice to cash; guest can explicitly choose cash", () => {
    const paymentRestaurant = { ...restaurant, paymentMethods: ["cash", "bizum"] };
    const effective = evaluate(effectiveSource, { isAuthenticated: false, guestPaymentAllowed: true, paymentMethod: "stripe", paymentRestaurant, allowedPaymentMethods: ["cash", "bizum"], cashPaymentsEnabled: true, cashWithoutCardAvailable: true, selectCustomerPaymentMethod });
    expect(effective).toBe("bizum");
    const explicit = evaluate(effectiveSource, { isAuthenticated: false, guestPaymentAllowed: true, paymentMethod: "cash", paymentRestaurant, cashPaymentsEnabled: true, cashWithoutCardAvailable: true, selectCustomerPaymentMethod });
    expect(explicit).toBe("cash");
  });
});
