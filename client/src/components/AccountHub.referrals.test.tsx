// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AccountHub from "./AccountHub";

const mocks = vi.hoisted(() => ({ user: null as any, register: vi.fn(), login: vi.fn(), me: vi.fn(), profile: vi.fn(), toastError: vi.fn(), toastSuccess: vi.fn(), request: vi.fn() }));
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: mocks.user, loading: false, isAuthenticated: Boolean(mocks.user), logout: vi.fn() }) }));
vi.mock("@trpc/react-query", () => ({ getQueryKey: () => [["auth", "me"], { type: "query" }] }));
vi.mock("@/lib/trpc", () => ({ trpc: {
  useUtils: () => ({ auth: { me: { fetch: mocks.me, setData: vi.fn() } }, customer: { profile: { get: { setData: vi.fn() } } } }),
  auth: { me: {}, login: { useMutation: () => ({ mutate: mocks.login, isPending: false }) }, register: { useMutation: () => ({ mutate: mocks.register, isPending: false }) }, markReferralShared: { useMutation: () => ({ mutate: vi.fn(), isPending: false }) } },
  customer: { profile: { get: { useQuery: () => ({}) }, update: { useMutation: () => ({ mutate: mocks.profile }) } } },
  catalog: { list: { useQuery: () => ({ data: [] }) } },
} }));
vi.mock("@/hooks/useVerifiedCustomerOrders", () => ({ useVerifiedCustomerOrders: () => ({ orders: [], isFetching: false, hasOrder: false }) }));
vi.mock("@/lib/favorites", () => ({ useFavoriteIds: () => [], toggleFavoriteId: vi.fn() }));
vi.mock("./CustomerAccountIdentity", () => ({ CustomerAccountIdentity: () => null }));
vi.mock("./RaffleCard", () => ({ default: () => null }));
vi.mock("@/components/Map", () => ({ MapView: () => null }));
vi.mock("@/components/CustomerSupport", () => ({ default: () => null }));
vi.mock("sonner", () => ({ toast: { error: mocks.toastError, success: mocks.toastSuccess } }));

const meKey = [["auth", "me"], { type: "query" }];
const code = "PIKI-A1B2C3D4";
let client: QueryClient;
let root: Root;
let host: HTMLDivElement;
let engagement: unknown;
async function render(initialView?: "auth") { await act(async () => root.render(<QueryClientProvider client={client}><AccountHub initialView={initialView} /></QueryClientProvider>)); }
async function click(label: string) {
  const button = Array.from(host.querySelectorAll("button")).find(element => element.textContent?.trim() === label);
  expect(button, label).toBeTruthy();
  await act(async () => button!.click());
}
async function input(selector: string, value: string) {
  const element = host.querySelector<HTMLInputElement>(selector)!;
  expect(element, selector).toBeTruthy();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
async function fillRegistration() {
  await click("Crear cuenta");
  await input('input[placeholder="Nombre completo"]', "Ana Cliente");
  await input('input[type="email"]', "ANA@example.test");
  await input('input[placeholder="Teléfono"]', "+34600123456");
  await input('input[placeholder="Dirección de entrega"]', "Calle Real 20");
  await input('input[placeholder="Localidad"]', "Xàtiva");
  await input('input[type="password"]', "password-test");
}
async function acknowledge(mutation: typeof mocks.register) {
  const callbacks = mutation.mock.calls.at(-1)![1];
  await act(async () => callbacks.onSuccess({ sessionToken: "token-A" }));
}
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.clearAllMocks(); mocks.user = null;
  localStorage.clear(); sessionStorage.clear(); window.history.replaceState({}, "", "/");
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  client.setQueryData(meKey, null);
  engagement = { coupons: [] };
  mocks.me.mockImplementation(async () => {
    mocks.user = { id: "A", name: "Ana Cliente", email: "ana@example.test", referralCode: "PIKI-OWNCODE" };
    client.setQueryData(meKey, mocks.user);
    return mocks.user;
  });
  mocks.request.mockImplementation(async (url, init) => {
    if (url === "/api/v1/customer/referrals/claim") return new Response(JSON.stringify({ referral: { _id: "r1", referralCode: JSON.parse(init.body).code, status: "pending" } }), { status: 201 });
    if (url === "/api/v1/customer/engagement") return new Response(JSON.stringify(engagement), { status: 200 });
    throw new Error(`Unexpected request ${url}`);
  });
  vi.stubGlobal("fetch", mocks.request);
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); client.clear(); host.remove(); vi.unstubAllGlobals(); });

describe("AccountHub registro/login/invitaciones · DOM con API simulada, no E2E", () => {
  it("precarga ?ref en el primer render y envía el código normalizado a auth.register", async () => {
    window.history.replaceState({}, "", `/?ref=${code.toLowerCase()}`);
    await render("auth"); await fillRegistration();
    expect(host.querySelector<HTMLInputElement>('input[placeholder="Código de invitación (opcional)"]')?.value).toBe(code);
    await click("Crear cuenta");
    expect(mocks.register).toHaveBeenCalledWith({ name: "Ana Cliente", email: "ana@example.test", password: "password-test", referralCode: code }, expect.any(Object));
    expect(mocks.request.mock.calls.filter(call => call[0].endsWith("/claim"))).toHaveLength(0);
    await acknowledge(mocks.register);
    const claim = mocks.request.mock.calls.find(call => call[0].endsWith("/claim"))!;
    expect(JSON.parse(claim[1].body)).toEqual({ code });
    expect(claim[1].headers["X-PIKI-Session"]).toBe("token-A");
    expect(mocks.me.mock.invocationCallOrder[0]).toBeLessThan(mocks.request.mock.invocationCallOrder[mocks.request.mock.calls.indexOf(claim)]);
    expect(localStorage.getItem("piki_referral_code")).toBeNull();
    expect(mocks.profile).toHaveBeenCalledOnce();
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Has iniciado sesión correctamente");
    expect(mocks.toastSuccess.mock.calls.flat().join(" ")).not.toMatch(/bono|20 €|recompensa/i);
  });
  it("sin referido registra sin enviar código ni claim", async () => {
    await render("auth"); await fillRegistration(); await click("Crear cuenta");
    expect(mocks.register.mock.calls[0][0]).not.toHaveProperty("referralCode");
    await acknowledge(mocks.register);
    expect(mocks.request.mock.calls.filter(call => call[0].endsWith("/claim"))).toHaveLength(0);
  });
  it("persiste el referido escrito manualmente antes del alta para recuperarlo si falla la verificación", async () => {
    await render("auth"); await fillRegistration();
    await input('input[placeholder="Código de invitación (opcional)"]', " piki-deadbeef ");
    await click("Crear cuenta");
    expect(mocks.register.mock.calls[0][0].referralCode).toBe("PIKI-DEADBEEF");
    mocks.me.mockResolvedValue(null); await acknowledge(mocks.register);
    expect(localStorage.getItem("piki_referral_code")).toBe("PIKI-DEADBEEF");
    expect(mocks.request).not.toHaveBeenCalled(); expect(mocks.profile).not.toHaveBeenCalled();
    expect(mocks.toastSuccess).not.toHaveBeenCalled();
    expect(mocks.toastError).toHaveBeenCalledWith("La cuenta se creó, pero la sesión no se ha podido verificar", expect.any(Object));
  });
  it("alta rechazada mantiene referido y no invoca claim ni muestra éxito", async () => {
    localStorage.setItem("piki_referral_code", code);
    await render("auth"); await fillRegistration(); await click("Crear cuenta");
    await act(async () => mocks.register.mock.calls[0][1].onError(new Error("Cuenta existente")));
    expect(localStorage.getItem("piki_referral_code")).toBe(code);
    expect(mocks.me).not.toHaveBeenCalled(); expect(mocks.request).not.toHaveBeenCalled(); expect(mocks.toastSuccess).not.toHaveBeenCalled();
  });
  it.each([400, 409, 500])("claim HTTP %i no borra código ni promete invitación/recompensa, aunque login sea válido", async status => {
    localStorage.setItem("piki_referral_code", code);
    await render("auth");
    await input('input[type="email"]', "ana@example.test"); await input('input[type="password"]', "password-test");
    await click("Iniciar sesión");
    const defaultRequest = mocks.request.getMockImplementation()!;
    mocks.request.mockImplementation(async (url, init) => url.endsWith("/claim") ? new Response(JSON.stringify({ error: status === 409 ? "REFERRAL_ALREADY_CLAIMED" : "INVALID_REFERRAL_CODE" }), { status }) : defaultRequest(url, init));
    await acknowledge(mocks.login);
    expect(localStorage.getItem("piki_referral_code")).toBe(code);
    expect(mocks.toastError).toHaveBeenCalledWith("Invitación no confirmada", expect.any(Object));
    expect(mocks.toastSuccess.mock.calls).toEqual([["Has iniciado sesión correctamente"]]);
  });
  it("login posterior recupera el código almacenado y reclama solo tras auth.me", async () => {
    localStorage.setItem("piki_referral_code", code);
    await render("auth"); await input('input[type="email"]', "ana@example.test"); await input('input[type="password"]', "password-test");
    await click("Iniciar sesión"); expect(mocks.request).not.toHaveBeenCalled();
    await acknowledge(mocks.login);
    expect(mocks.request.mock.calls.filter(call => call[0].endsWith("/claim"))).toHaveLength(1);
    expect(localStorage.getItem("piki_referral_code")).toBeNull();
  });
  it("un cambio de credenciales durante auth.me impide claim, perfil y éxito falso", async () => {
    localStorage.setItem("piki_referral_code", code);
    await render("auth"); await fillRegistration(); await click("Crear cuenta");
    mocks.me.mockImplementation(async () => { localStorage.setItem("piki-customer-session", "token-B"); return { id: "A" }; });
    await acknowledge(mocks.register);
    expect(mocks.request).not.toHaveBeenCalled(); expect(mocks.profile).not.toHaveBeenCalled(); expect(mocks.toastSuccess).not.toHaveBeenCalled();
    expect(localStorage.getItem("piki_referral_code")).toBe(code);
  });
  it.each(["network", "malformed", "missing_ack"])("el fallo de claim %s es independiente del acceso válido y no pierde la invitación", async failure => {
    localStorage.setItem("piki_referral_code", code);
    await render("auth"); await fillRegistration(); await click("Crear cuenta");
    const defaultRequest = mocks.request.getMockImplementation()!;
    mocks.request.mockImplementation(async (url, init) => {
      if (!url.endsWith("/claim")) return defaultRequest(url, init);
      if (failure === "network") throw new Error("offline");
      return new Response(failure === "malformed" ? "not-json" : "{}", { status: 201 });
    });
    await acknowledge(mocks.register);
    expect(localStorage.getItem("piki_referral_code")).toBe(code);
    expect(mocks.toastError).toHaveBeenCalledWith("Invitación no confirmada", expect.any(Object));
    expect(mocks.toastSuccess.mock.calls).toEqual([["Has iniciado sesión correctamente"]]);
  });
  it("cambiar credenciales durante el claim no muestra éxito de acceso ni guarda perfil en la nueva cuenta", async () => {
    localStorage.setItem("piki_referral_code", code);
    await render("auth"); await fillRegistration(); await click("Crear cuenta");
    const defaultRequest = mocks.request.getMockImplementation()!;
    mocks.request.mockImplementation(async (url, init) => {
      const response = await defaultRequest(url, init);
      if (url.endsWith("/claim")) localStorage.setItem("piki-customer-session", "token-B");
      return response;
    });
    await acknowledge(mocks.register);
    expect(mocks.toastSuccess).not.toHaveBeenCalled(); expect(mocks.profile).not.toHaveBeenCalled();
    expect(localStorage.getItem("piki_referral_code")).toBe(code);
  });
});

describe("AccountHub cupones de engagement · DOM offline", () => {
  async function openPromos() {
    mocks.user = { id: "A", name: "Ana Cliente", referralCode: "PIKI-OWNCODE" }; client.setQueryData(meKey, mocks.user);
    await render();
    await act(async () => window.dispatchEvent(new CustomEvent("piki:open-customer-profile")));
    await click("Promociones PIKI");
  }
  it("muestra bonos de 5 € y mínimo 15 € devueltos por engagement y no inventa otros", async () => {
    const coupon = { id: "c1", code: "REF-ABC-1", amount: 5, minSubtotal: 15, label: "Referidos PIKI · Vale 1/4", expiresAt: null };
    engagement = { coupons: [coupon, { ...coupon, id: "c2", code: null }, { ...coupon, id: "c3", code: "REF-EXPIRED", expiresAt: "2020-01-01" }, { ...coupon, id: "c4", code: "REF-WRONG", amount: 20 }] };
    await openPromos();
    expect(host.textContent).toContain("REF-ABC-1"); expect(host.textContent).toContain("Tus bonos disponibles");
    expect(host.textContent).toContain("Introduce un código al pagar; puedes usar un bono por pedido con al menos 15 € en productos.");
    expect(host.textContent).not.toMatch(/REF-EXPIRED|REF-WRONG/);
    expect(host.querySelectorAll("code")).toHaveLength(1);
  });
  it("fallo de engagement no se presenta como ausencia de bonos", async () => {
    mocks.request.mockResolvedValue(new Response(JSON.stringify({ error: "unavailable" }), { status: 503 }));
    await openPromos();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("No significa que no tengas bonos disponibles");
    expect(host.textContent).not.toContain("Tus bonos disponibles");
  });
  it("solo cupones inválidos no generan una lista vacía de bonos disponibles", async () => {
    engagement = { coupons: [{ id: "bad", code: " ", amount: 5, minSubtotal: 15 }] };
    await openPromos(); expect(host.textContent).not.toContain("Tus bonos disponibles");
  });
});
