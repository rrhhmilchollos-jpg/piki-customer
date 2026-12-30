// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PartnerIncomingOrders } from "./Partners";
import { fixtureOrder, fixtureReservation } from "../lib/partnerTestFixtures";

type Props = Parameters<typeof PartnerIncomingOrders>[0];
let root: Root, container: HTMLDivElement;
let props: Props;
beforeEach(() => {
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div"); document.body.append(container); root = createRoot(container);
  props = { store: { name: "Local sintético" }, orders: [fixtureOrder()], reservations: [fixtureReservation()], loading: false, scheduledLoading: false, scheduledError: null, fresh: true, updating: false, canAccept: true, canPrepare: true, onAccept: vi.fn(), onSilence: vi.fn(), onPrint: vi.fn(), onReady: vi.fn() };
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("External I/O forbidden in Partner component test"); }));
});
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.unstubAllGlobals(); });
const render = async () => { await act(async () => root.render(createElement(PartnerIncomingOrders, props))); };
const button = (text: string) => Array.from(container.querySelectorAll("button")).find(node => node.textContent?.includes(text))!;
const click = async (text: string) => { await act(async () => button(text).click()); };

describe("Partner orders real presentation (polling + realtime revalidation)", () => {
  it("updates the displayed tray from a newer snapshot and clears it after authoritative [] ACK", async () => {
    await render(); expect(container.textContent).toContain("SYNTHETIC-ONLY"); expect(container.textContent).toContain("Cliente Sintético Completo"); expect(container.textContent).toContain("Dirección sintética completa"); expect(container.textContent).toContain("+34 600 111 222"); expect(container.textContent).toContain("AB23");
    props.orders = [fixtureOrder({ publicCode: "SYNTHETIC-NEW-SNAPSHOT", status: "accepted" })];
    await render();
    expect(container.textContent).toContain("SYNTHETIC-NEW-SNAPSHOT"); expect(container.textContent).not.toContain("SYNTHETIC-ONLY");
    props.orders = []; await render();
    expect(container.textContent).not.toContain("SYNTHETIC-NEW-SNAPSHOT"); expect(container.textContent).toContain("No hay pedidos liberados");
  });
  it("renders a read-only scheduled tab with API timezone and no early accept, ticket or ready controls", async () => {
    await render(); await click("Programados");
    expect(container.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe("Programados");
    expect(container.textContent).toContain("SYNTHETIC-RESERVATION"); expect(container.textContent).toContain("Europe/Madrid");
    expect(container.textContent).toContain("20:30");
    expect(button("Aceptar")).toBeUndefined(); expect(button("Ticket")).toBeUndefined(); expect(button("Marcar listo")).toBeUndefined();
    expect(props.onAccept).not.toHaveBeenCalled(); expect(props.onPrint).not.toHaveBeenCalled();
  });
  it("does not leak a held order into Inmediatos even if an API accidentally includes it there", async () => {
    props.orders = [fixtureOrder({ scheduledFor: "2020-01-01T12:00:00Z", kitchenReleasedAt: null })];
    await render(); expect(container.textContent).not.toContain("SYNTHETIC-ONLY"); expect(button("Aceptar")).toBeUndefined();
  });
  it("shows API reservation errors rather than claiming a successful empty schedule", async () => {
    props.scheduledError = "API contract pending";
    await render(); await click("Programados");
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("API contract pending");
    expect(container.textContent).not.toContain("No hay reservas en esta página confirmada");
  });
  it("dispatches acceptance only via its callback; an accepted ACK is required before a ticket exists", async () => {
    await render(); expect(button("Ticket")).toBeUndefined();
    await click("Aceptar"); expect(props.onAccept).toHaveBeenCalledExactlyOnceWith(props.orders[0]); expect(props.onPrint).not.toHaveBeenCalled();
    props.orders = [{ ...props.orders[0], status: "accepted", version: 4 }]; await render();
    await click("Ticket"); expect(props.onPrint).toHaveBeenCalledExactlyOnceWith(props.orders[0]);
    await click("Marcar listo"); expect(props.onReady).toHaveBeenCalledExactlyOnceWith(props.orders[0]);
  });
  it.each([{ fresh: false }, { canAccept: false }, { updating: true }])("disables acceptance when permissions/freshness do not permit it: %j", async patch => {
    Object.assign(props, patch); await render();
    expect(button("Aceptar").disabled).toBe(true); await click("Aceptar"); expect(props.onAccept).not.toHaveBeenCalled();
  });
  it("disables print and ready operations on a retained stale accepted tray", async () => {
    props.orders = [fixtureOrder({ status: "accepted" })]; props.fresh = false;
    await render(); expect(button("Ticket").disabled).toBe(true); expect(button("Marcar listo").disabled).toBe(true);
    await click("Ticket"); expect(props.onPrint).not.toHaveBeenCalled();
  });
});
