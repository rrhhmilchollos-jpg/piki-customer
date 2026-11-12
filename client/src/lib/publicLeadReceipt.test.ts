import { describe, expect, it } from "vitest";
import { parsePublicLeadReceipt } from "./publicLeadReceipt";

describe("public lead receipt", () => {
  it("confirms only a response containing the recorded lead identity and state", () => {
    expect(parsePublicLeadReceipt({ lead: { id: "record-1", status: "new" }, message: "Solicitud recibida" }, true)).toEqual({ lead: { id: "record-1", status: "new" }, message: "Solicitud recibida" });
  });
  it("does not show success for HTML, null or an empty 2xx response", () => {
    for (const payload of [null, "<html>Proxy</html>", {}, { message: "OK" }, { lead: { id: "", status: "new" } }, { lead: { id: "record-1" } }]) {
      expect(() => parsePublicLeadReceipt(payload, true)).toThrow("confirmar la recepción");
    }
  });
  it("preserves duplicate/validation errors instead of claiming an application was recorded", () => {
    expect(() => parsePublicLeadReceipt({ message: "Ya existe una solicitud activa con este correo." }, false)).toThrow("Ya existe");
    expect(() => parsePublicLeadReceipt({ error: "INVALID_RECRUITMENT_AREA" }, false)).toThrow("INVALID_RECRUITMENT_AREA");
  });
});
