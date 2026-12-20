// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useRestaurantLink } from "./useRestaurantLink";

let root: Root; let host: HTMLDivElement;
function Harness() { const { request, open } = useRestaurantLink(); return <><output>{JSON.stringify(request)}</output><button onClick={() => open("go-tacos-mxdfk0db-c7c253")}>Go Tacos</button></>; }
const state = () => JSON.parse(host.querySelector("output")!.textContent!);
beforeEach(() => { (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true; host = document.createElement("div"); document.body.append(host); root = createRoot(host); localStorage.clear(); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); history.replaceState(null, "", "/"); vi.restoreAllMocks(); });

describe("entrada a carta sin cambiar navegación de compra", () => {
  it("reads ?restaurant at first load, preserves the full URL and stored basket/address", async () => {
    history.replaceState(null, "", "/?restaurant=kazoku-algemesi-mwdjf1zd&category=sushi#restaurantes");
    localStorage.setItem("piki-basket-v1", "fixture-basket"); localStorage.setItem("fixture-address", "fixture-point");
    const replace = vi.spyOn(history, "replaceState"); const push = vi.spyOn(history, "pushState");
    await act(async () => root.render(<Harness />));
    expect(state().identifier).toBe("kazoku-algemesi-mwdjf1zd");
    await act(async () => host.querySelector("button")!.click());
    expect(state().identifier).toBe("go-tacos-mxdfk0db-c7c253");
    expect(localStorage.getItem("piki-basket-v1")).toBe("fixture-basket");
    expect(localStorage.getItem("fixture-address")).toBe("fixture-point");
    expect(replace).not.toHaveBeenCalled(); expect(push).not.toHaveBeenCalled();
    expect(window.location.search).toContain("restaurant=kazoku-algemesi-mwdjf1zd");
  });
  it("supports id/slug events and repeated opening without needing the municipal list", async () => {
    history.replaceState(null, "", "/"); await act(async () => root.render(<Harness />)); expect(state().identifier).toBeNull();
    const dispatch = async (detail: object) => act(async () => { window.dispatchEvent(new CustomEvent("piki:open-restaurant", { detail })); });
    await dispatch({ id: "6b16d1cf367d11fe992221d6" }); expect(state()).toEqual({ identifier: "6b16d1cf367d11fe992221d6", version: 1 });
    await dispatch({ id: "6b16d1cf367d11fe992221d6" }); expect(state().version).toBe(2);
    await dispatch({ slug: "kazoku-xativa-mwbj9yzr" }); expect(state().identifier).toBe("kazoku-xativa-mwbj9yzr");
    await dispatch({ id: "../private" }); expect(state().identifier).toBe("kazoku-xativa-mwbj9yzr");
  });
  it("reacts to browser history and does not treat an invalid query as a restaurant", async () => {
    history.replaceState(null, "", "/?restaurant=..%2Fprivate"); await act(async () => root.render(<Harness />)); expect(state().identifier).toBeNull();
    history.replaceState(null, "", "/?restaurant=go-tacos-mxdfk0db-c7c253");
    await act(async () => window.dispatchEvent(new PopStateEvent("popstate")));
    expect(state().identifier).toBe("go-tacos-mxdfk0db-c7c253");
  });
});
