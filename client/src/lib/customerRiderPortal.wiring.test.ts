import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const appSource = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");
const redirectSource = readFileSync(new URL("../pages/RiderPortalRedirect.tsx", import.meta.url), "utf8");
const legacySource = readFileSync(new URL("../pages/Riders.tsx", import.meta.url), "utf8");

const portalUrl = "https://rider.pikidelivery.com/";

describe("customer no expone portales internos", () => {
  it("no monta el portal Rider operativo ni la UI legacy", () => {
    expect(appSource).not.toContain('import RiderPortalRedirect from "./pages/RiderPortalRedirect"');
    expect(appSource).not.toContain('<Route path="/riders" component={RiderPortalRedirect} />');
    expect(appSource).not.toContain('<Route path="/admin"');
    expect(appSource).not.toContain('<Route path="/partners"');
    expect(appSource).not.toContain('lazy(() => import("./pages/Riders"))');
    expect(appSource).not.toContain("component={Riders}");
  });

  it("mantiene el redirector legacy fuera del router por compatibilidad de código", () => {
    expect(redirectSource).toContain(`export const RIDER_PORTAL_URL = "${portalUrl}"`);
    expect(redirectSource).toContain("window.location.replace(RIDER_PORTAL_URL)");
    expect(redirectSource).toContain("}, []);");
    expect(redirectSource).not.toContain("window.location.assign");
    expect(redirectSource).not.toContain("window.location.reload");
    expect(redirectSource).not.toContain("window.location.pathname");
  });

  it("no transfiere query, token, pedido ni datos personales", () => {
    expect(redirectSource).not.toContain("window.location.search");
    expect(redirectSource).not.toContain("window.location.hash");
    expect(redirectSource).not.toContain("window.location.href");
    expect(redirectSource).not.toMatch(/(?:token|order|orderId|pii|personal|query|searchParams)/i);
    expect(redirectSource).toContain(`href={RIDER_PORTAL_URL}`);
  });

  it("conserva un fallback de navegación accesible si el redirect es impedido", () => {
    expect(redirectSource).toContain("<main");
    expect(redirectSource).toContain("<h1");
    expect(redirectSource).toContain('href={RIDER_PORTAL_URL}');
    expect(redirectSource).toContain("Abrir portal Rider");
  });

  it("no cambia la captación B2B de /repartidores ni el contrato legacy no montado", () => {
    expect(appSource).toContain('<Route path="/repartidores" component={RiderRecruitmentLanding} />');
    expect(legacySource).toContain("trpc.rider");
  });
});
