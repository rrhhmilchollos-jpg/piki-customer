import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { captureReferralFromUrl, clearStoredReferralCode, getStoredReferralCode } from "./referral";
import { normalizeRaffleParticipation, raffleWhatsAppUrl } from "./raffle";

let storage: Map<string, string>;
beforeEach(() => {
  storage = new Map();
  vi.stubGlobal("localStorage", { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value), removeItem: (key: string) => storage.delete(key) });
  vi.stubGlobal("window", { location: { search: "" } });
});
afterEach(() => vi.unstubAllGlobals());

describe("invitaciones verificadas", () => {
  it("guarda solo códigos válidos, en mayúsculas", () => {
    window.location.search = "?ref=abc_12-xy"; captureReferralFromUrl();
    expect(getStoredReferralCode()).toBe("ABC_12-XY");
    for (const search of ["?ref=a", "?ref=bad!", "?ref=", "?ref=" + "a".repeat(33), "?other=abcd"]) {
      window.location.search = search; captureReferralFromUrl(); expect(getStoredReferralCode()).toBe("ABC_12-XY");
    }
  });
  it("conserva códigos heredados válidos para el registro", () => {
    storage.set("piki_referral_code", "A1B2C3");
    expect(getStoredReferralCode()).toBe("PIKI-A1B2C3");
    clearStoredReferralCode(); expect(getStoredReferralCode()).toBeNull();
  });
  it("tolera almacenamiento no disponible y ausencia de navegador", () => {
    vi.stubGlobal("localStorage", { setItem: () => { throw new Error("blocked"); }, getItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } });
    window.location.search = "?ref=abcd";
    expect(() => { captureReferralFromUrl(); clearStoredReferralCode(); }).not.toThrow(); expect(getStoredReferralCode()).toBeNull();
    vi.stubGlobal("window", undefined);
    expect(() => captureReferralFromUrl()).not.toThrow();
  });
});

describe("participaciones privadas", () => {
  it("normaliza totales y enlace del código del cliente", () => {
    expect(normalizeRaffleParticipation({ total: 7, orderEntries: 5, referralEntries: 2, referralCode: "PIKI-A1B2C3" })).toEqual({ total: 7, orderEntries: 5, referralEntries: 2, shareUrl: "https://pikidelivery.com/?ref=PIKI-A1B2C3" });
    expect(normalizeRaffleParticipation({ total: 0, orderEntries: 0, referralEntries: 0 })).toMatchObject({ total: 0, shareUrl: null });
  });
  it("rechaza respuestas incompletas o negativas", () => {
    expect(() => normalizeRaffleParticipation({ total: -1, orderEntries: 0, referralEntries: 0 })).toThrow();
    expect(() => normalizeRaffleParticipation({ total: 1.5, orderEntries: 0, referralEntries: 0 })).toThrow();
    expect(() => normalizeRaffleParticipation(null)).toThrow();
  });
  it("precarga exactamente el mensaje solicitado y escapa el enlace", () => {
    const url = new URL(raffleWhatsAppUrl("https://pikidelivery.com/?ref=ABC_1"));
    expect(url.origin).toBe("https://wa.me");
    expect(url.searchParams.get("text")).toBe("¡Pide comida a domicilio en PIKI Delivery y entramos en el sorteo de un iPhone Pro Max y una PlayStation 5! Pide desde mi enlace y suma participaciones: https://pikidelivery.com/?ref=ABC_1");
  });
});
import { readFileSync } from "node:fs";
import ts from "typescript";
import { QueryClient } from "@tanstack/react-query";
import { createCustomerIdentitySession, identitySafeFetch } from "./customerIdentitySession";

it("no conserva participaciones si la sesión cambia al recibir la respuesta", async () => {
  const source = readFileSync(new URL("./raffle.ts", import.meta.url), "utf8");
  const body = source.slice(source.indexOf("export function normalizeRaffleParticipation"), source.indexOf("export function useRaffleParticipation")).replace("export function", "function");
  const normalizer = new Function(`${ts.transpileModule(body, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText}\nreturn normalizeRaffleParticipation;`)();
  const client = new QueryClient();
  const key = [["auth", "me"], { type: "query" }];
  client.setQueryData(key, { id: "A" });
  let token = "A";
  const session = createCustomerIdentitySession(client, key, () => token);
  vi.stubGlobal("fetch", vi.fn(async () => {
    token = "B";
    return new Response(JSON.stringify({ total: 3, orderEntries: 3, referralEntries: 0 }));
  }));
  try {
    await expect(identitySafeFetch(session, "/api/v1/customer/raffle/me")).rejects.toThrow("La sesión ha cambiado");
    expect(normalizer({ total: 3, orderEntries: 3, referralEntries: 0 }).total).toBe(3);
  } finally { session.dispose(); client.clear(); }
});
