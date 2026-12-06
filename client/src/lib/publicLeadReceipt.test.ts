import { describe, expect, it } from "vitest";
import { parsePublicLeadReceipt } from "./publicLeadReceipt";

const application = { id: "application-fixture", status: "pending_review", applicationCode: "PIKI-R-0123456789ABCDEF01234567", requestedZoneSlug: "costera", contractStatus: "pending_configuration", signatureProvider: "docusign", operationalAccess: false };
const message = "Solicitud recibida. El envío del contrato está pendiente de configuración (pending_configuration). No se ha activado una cuenta ni el acceso operativo.";

describe("public lead receipt", () => {
  it("confirms only a response containing the recorded lead identity and state", () => {
    expect(parsePublicLeadReceipt({ lead: { id: "record-1", status: "new" }, message: "Solicitud recibida" }, true)).toEqual({ lead: { id: "record-1", status: "new" }, message: "Solicitud recibida" });
  });
  it.each(["application", "lead"])("normalizes the provider/legacy %s envelope without losing pending_configuration or the application code", envelope => {
    expect(parsePublicLeadReceipt({ [envelope]: application, message }, true)).toEqual({ lead: { id: application.id, status: application.status, applicationCode: application.applicationCode }, message });
  });
  it("does not show success for HTML, null or an empty 2xx response", () => {
    for (const payload of [null, [], "<html>Proxy</html>", {}, { message: "OK" }, { lead: { id: "", status: "new" } }, { lead: { id: "record-1" } }]) {
      expect(() => parsePublicLeadReceipt(payload, true)).toThrow("confirmar la recepción");
    }
  });
  it.each([
    null, [], "application", {}, { ...application, id: " " }, { ...application, id: 42 },
    { ...application, status: "" }, { ...application, status: false },
    { ...application, applicationCode: undefined }, { ...application, applicationCode: "PIKI-R-123" },
    { ...application, applicationCode: "PIKI-R-0123456789abcdef01234567" },
  ])("rejects a malformed application, even if another envelope looks valid: %j", invalid => {
    expect(() => parsePublicLeadReceipt({ application: invalid, lead: { id: "legacy", status: "new" }, message }, true)).toThrow("confirmar la recepción");
  });
  it("rejects a supplied malformed application code in a lead receipt", () => {
    expect(() => parsePublicLeadReceipt({ lead: { id: "record-1", status: "new", applicationCode: "invalid" } }, true)).toThrow("confirmar la recepción");
  });
  it("preserves duplicate/validation errors instead of claiming an application was recorded", () => {
    expect(() => parsePublicLeadReceipt({ message: "Ya existe una solicitud activa con este correo." }, false)).toThrow("Ya existe");
    expect(() => parsePublicLeadReceipt({ error: "INVALID_RECRUITMENT_AREA" }, false)).toThrow("INVALID_RECRUITMENT_AREA");
    expect(() => parsePublicLeadReceipt({ application, message: "Solicitud rechazada" }, false)).toThrow("Solicitud rechazada");
  });
});
