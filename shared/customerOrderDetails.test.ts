import { describe, expect, it } from "vitest";
import { parseCustomerOrderLines } from "./customerOrderDetails";

describe("parseCustomerOrderLines", () => {
  it("parses valid item ids, quantities and selections", () => {
    expect(parseCustomerOrderLines(JSON.stringify([{ id: "dish-1", quantity: 2, selections: [{ groupId: "extras", optionIds: ["extra"] }] }]))).toEqual([{ id: "dish-1", quantity: 2, selections: [{ groupId: "extras", optionIds: ["extra"] }] }]);
  });
  it("ignores malformed JSON and invalid rows", () => {
    expect(parseCustomerOrderLines("not json")).toEqual([]);
    expect(parseCustomerOrderLines(JSON.stringify([{ id: "", quantity: 1 }, { id: "a", quantity: 0 }, { id: "b", quantity: 1.5 }, null]))).toEqual([]);
  });
});
