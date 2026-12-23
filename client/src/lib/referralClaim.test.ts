import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { createCustomerIdentitySession } from "./customerIdentitySession";
import { claimCustomerReferral, getStoredReferralCode, initialReferralCode, storeReferralCode } from "./referral";

const code = "PIKI-A1B2C3D4";
const meKey = [["auth", "me"], { type: "query" }];
let storage: Map<string, string>;
let client: QueryClient;
let session: ReturnType<typeof createCustomerIdentitySession>;
function ack(overrides = {}) { return { referral: { _id: "referral-1", referralCode: code, status: "pending", ...overrides } }; }
function response(body: unknown, status = 201) { return new Response(JSON.stringify(body), { status }); }
beforeEach(() => {
  storage = new Map([["piki-customer-session", "token-A"]]);
  vi.stubGlobal("localStorage", { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value), removeItem: (key: string) => storage.delete(key) });
  vi.stubGlobal("sessionStorage", { getItem: () => null });
  vi.stubGlobal("window", { location: { search: "" } });
  client = new QueryClient(); client.setQueryData(meKey, { id: "A" });
  session = createCustomerIdentitySession(client, meKey);
  storeReferralCode(code);
});
afterEach(() => { session.dispose(); client.clear(); vi.unstubAllGlobals(); });

describe("referral claim REST · offline behavioral contract", () => {
  it("captura el enlace antes del primer render, persiste y sobrevive a la navegación sin ref", () => {
    window.location.search = "?ref=piki-deadbeef";
    expect(initialReferralCode()).toBe("PIKI-DEADBEEF");
    window.location.search = "";
    expect(initialReferralCode()).toBe("PIKI-DEADBEEF");
  });
  it("permite precargar el campo desde URL aunque el almacenamiento esté bloqueado", () => {
    vi.stubGlobal("localStorage", { setItem: () => { throw new Error("blocked"); }, getItem: () => { throw new Error("blocked"); } });
    window.location.search = "?ref=piki-deadbeef";
    expect(initialReferralCode()).toBe("PIKI-DEADBEEF");
  });
  it("envía POST JSON normalizado con las credenciales existentes y limpia solo tras 201 pending", async () => {
    const request = vi.fn().mockResolvedValue(response(ack())); vi.stubGlobal("fetch", request);
    await claimCustomerReferral(session, ` ${code.toLowerCase()} `, session.scope());
    expect(request).toHaveBeenCalledWith("/api/v1/customer/referrals/claim", expect.objectContaining({ method: "POST", credentials: "include", body: JSON.stringify({ code }), headers: expect.objectContaining({ "Content-Type": "application/json", "X-PIKI-Session": "token-A", "X-PIKI-Surface": "customer" }) }));
    expect(getStoredReferralCode()).toBeNull();
  });
  it.each([
    [400, "INVALID_REFERRAL_CODE"], [401, "AUTH_REQUIRED"], [409, "REFERRAL_ALREADY_CLAIMED"],
    [409, "REFERRAL_SUSPECTED"], [409, "INVITER_REWARD_LIMIT_REACHED"], [500, "INTERNAL_ERROR"],
  ])("no declara éxito ni pierde código ante HTTP %i %s", async (status, error) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ error }, status)));
    await expect(claimCustomerReferral(session, code, session.scope())).rejects.toThrow();
    expect(getStoredReferralCode()).toBe(code);
  });
  it.each([[200, ack()], [201, {}], [201, ack({ status: "earned" })], [201, ack({ referralCode: "PIKI-OTHER" })], [201, ack({ _id: null })]])("rechaza ACK ausente, ambiguo o de otro código %#", async (status, body) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(body, status as number)));
    await expect(claimCustomerReferral(session, code, session.scope())).rejects.toThrow();
    expect(getStoredReferralCode()).toBe(code);
  });
  it.each(["network", "json"])("conserva invitación si falla %s", async failure => {
    vi.stubGlobal("fetch", failure === "network" ? vi.fn().mockRejectedValue(new Error("offline")) : vi.fn().mockResolvedValue(new Response("invalid", { status: 201 })));
    await expect(claimCustomerReferral(session, code, session.scope())).rejects.toThrow();
    expect(getStoredReferralCode()).toBe(code);
  });
  it("no envía el claim si ya cambió la identidad desde la verificación", async () => {
    const scope = session.scope(); storage.set("piki-customer-session", "token-B");
    const request = vi.fn(); vi.stubGlobal("fetch", request);
    await expect(claimCustomerReferral(session, code, scope)).rejects.toThrow();
    expect(request).not.toHaveBeenCalled(); expect(getStoredReferralCode()).toBe(code);
  });
  it("ignora la respuesta si cambian credenciales durante el claim", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { storage.set("piki-customer-session", "token-B"); return response(ack()); }));
    await expect(claimCustomerReferral(session, code, session.scope())).rejects.toThrow("La sesión ha cambiado");
    expect(getStoredReferralCode()).toBe(code);
  });
  it("un ACK anterior no borra una invitación nueva capturada durante la solicitud", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { storeReferralCode("PIKI-NEWCODE"); return response(ack()); }));
    await claimCustomerReferral(session, code, session.scope());
    expect(getStoredReferralCode()).toBe("PIKI-NEWCODE");
  });
});
