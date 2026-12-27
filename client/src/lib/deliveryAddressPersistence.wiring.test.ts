import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const home = read("../pages/Home.tsx");
const flow = read("../components/GoogleDeliveryAddressFlow.tsx");
const config = JSON.parse(read("../../../vercel.json"));

describe("dirección una sola vez · memoria y dirección alternativa (cableado)", () => {
  it("un invitado guarda la última dirección validada en el dispositivo, sin instrucciones", () => {
    const save = home.slice(home.indexOf("<GoogleDeliveryAddressFlow"), home.indexOf("/>}", home.indexOf("<GoogleDeliveryAddressFlow")));
    expect(save).toContain("const split = splitDeliveryInstructions(nextAddress)");
    expect(save).toContain("writeLastDeliveryAddress({ address: plainAddress, point, municipality })");
    expect(home).toContain("readLastDeliveryAddress()");
    expect(home).toContain("La recordaremos en este dispositivo para tu próximo pedido.");
  });
  it("la cuenta guarda solo la dirección sin indicaciones y la dirección alternativa no cambia el domicilio", () => {
    const save = home.slice(home.indexOf("<GoogleDeliveryAddressFlow"), home.indexOf("/>}", home.indexOf("<GoogleDeliveryAddressFlow")));
    expect(save).toContain("if (!options?.rememberAsDefault)");
    expect(save).toContain("saveDeliveryAddress.mutate({ address: plainAddress, deliveryLocation: point, deliveryCoordinateSource: coordinateSource })");
    expect(save).toContain("pendingFullAddress.current = nextAddress");
    expect(save).toContain("Tu dirección habitual no cambia.");
    expect(home).toContain("const fullAddress = pendingFullAddress.current || saved.address");
  });
  it("el diálogo recibe el punto ya validado y el domicilio habitual de la cuenta", () => {
    expect(home).toContain("initialPoint={!googleSeedAddress && deliveryLocation && isValidDeliveryPoint(deliveryLocation) ? deliveryLocation : null}");
    expect(home).toContain("savedDefaultAddress={savedDeliveryAddress.data?.saved ? savedDeliveryAddress.data.address ?? null : null}");
    expect(flow).toContain("applyCandidate(result, false, !result.numberMissing)");
    expect(flow).toContain("Ajustar el punto en el mapa");
  });
  it("el acceso invitado de un pedido en efectivo no se retira al cancelarse o entregarse", () => {
    expect(home).toContain('if (guestAccess?.id === liveTracking.id && liveTracking.paymentState === "paid") {');
  });
  it("/pedido/:id abre la app (sin 404) y no se indexa", () => {
    for (const source of ["/pedido/:id", "/pedido/:id/"]) {
      expect(config.rewrites.some((entry: { source: string; destination: string }) => entry.source === source && entry.destination === "/")).toBe(true);
      expect(config.headers.some((entry: { source: string; headers: { key: string; value: string }[] }) => entry.source === source && entry.headers.some(h => h.key === "X-Robots-Tag" && h.value === "noindex, nofollow"))).toBe(true);
    }
    expect(config.rewrites[0].source).toBe("/pedido/:id");
  });
});
