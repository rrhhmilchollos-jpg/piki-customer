import { createElement, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CustomerAccountIdentity, CustomerIdentityView } from "./CustomerAccountIdentity";
import { IdentityPhoto } from "./IdentityPhoto";
const mocks = vi.hoisted(() => ({ user: null as any, update: vi.fn(), me: vi.fn(), profile: vi.fn(), scope: 1, current: true, prepare: vi.fn() }));
vi.mock("react", async original => { const react = await original<typeof import("react")>(); return { ...react, useState: vi.fn(react.useState), useRef: vi.fn(() => ({ current: null })) }; });
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: mocks.user }) }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({}) }));
vi.mock("@trpc/react-query", () => ({ getQueryKey: () => [] }));
vi.mock("@/lib/customerIdentitySession", () => ({ customerIdentitySession: () => ({ scope: () => mocks.scope, current: () => mocks.current }) }));
vi.mock("@/lib/profilePhoto", () => ({ prepareProfilePhoto: (file: File) => mocks.prepare(file) }));
vi.mock("@/lib/trpc", () => ({ trpc: { auth: { me: {} }, useUtils: () => ({ auth: { me: { setData: mocks.me } }, customer: { profile: { get: { setData: mocks.profile } } } }), customer: { profile: { update: { useMutation: () => ({ mutateAsync: mocks.update, isPending: false }) } } } } }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
afterEach(() => { vi.mocked(useState).mockImplementation(vi.fn((initial: any) => [initial, vi.fn()]) as any); mocks.user = null; mocks.current = true; vi.clearAllMocks(); });
describe("customer identity renders with mocks (no browser/auth)", () => {
  it("shows the full real long name with wrapping at every breakpoint, not a labor/surface role", () => {
    const name = "María de los Ángeles Fernández García López de la Sierra";
    const html = renderToStaticMarkup(createElement(CustomerIdentityView, { name, photoUrl: null }));
    expect(html).toContain(name); expect(html).toContain("Mi cuenta · Cliente"); expect(html).toContain("break-words"); expect(html).toContain("whitespace-normal"); expect(html).not.toMatch(/sm:hidden|hidden sm:|primaryRole|fleet_manager|Customer Manager/);
    expect(html).toContain("Sin foto"); expect(html).not.toContain("<img");
  });
  it("renders a real raster photo with the same account name in its alt", () => {
    const html = renderToStaticMarkup(createElement(IdentityPhoto, { name: "Ana García Real", photoUrl: "https://photos.example/own.jpg" }));
    expect(html).toContain('alt="Foto de Ana García Real"'); expect(html).toContain("https://photos.example/own.jpg");
  });
  it("uses a neutral silhouette on broken photo, not initials or a fictitious face", () => {
    const url = "https://photos.example/broken.jpg";
    vi.mocked(useState).mockImplementationOnce((() => [url, vi.fn()]) as any);
    const html = renderToStaticMarkup(createElement(IdentityPhoto, { name: "Ana García", photoUrl: url }));
    expect(html).toContain("Sin foto"); expect(html).not.toContain("<img"); expect(html).toContain("lucide-user-round");
  });
  it("only exposes the file picker, with accessible own-photo action and no capture", () => {
    mocks.user = { id: "A", name: "Ana Nombre Apellido", photoUrl: null, role: "admin", jobRole: "operaciones", primaryRole: "surface-owner" };
    const html = renderToStaticMarkup(createElement(CustomerAccountIdentity));
    expect(html).toContain("Añadir foto propia"); expect(html).toContain('accept="image/jpeg,image/png,image/webp"'); expect(html).not.toContain("capture="); expect(html).not.toContain("surface-owner"); expect(html).not.toContain("operaciones");
  });
  it.each(["canonical", "local"])("sends only photoUrl and merges auth caches only after %s ACK", async kind => {
    mocks.user = { id: "A", name: "Ana García", photoUrl: null, role: "customer", referralCode: "PIKI-ANA" };
    const photoUrl = "data:image/jpeg;base64,/9j/AA==";
    mocks.prepare.mockResolvedValue(photoUrl);
    let resolve!: (value: unknown) => void;
    mocks.update.mockImplementation(() => new Promise(r => { resolve = r; }));
    const tree = CustomerAccountIdentity()!;
    const picker = (tree.props as any).children[1];
    picker.props.onChange({ currentTarget: { files: [new File(["own"], "own.jpg", { type: "image/jpeg" })], value: "own.jpg" } });
    await Promise.resolve(); await Promise.resolve();
    expect(mocks.update).toHaveBeenCalledWith({ photoUrl }); expect(mocks.me).not.toHaveBeenCalled();
    const updated = { id: "A", name: "Ana García", photoUrl };
    resolve(kind === "canonical" ? { saved: true, profile: updated } : updated);
    await Promise.resolve(); await Promise.resolve();
    expect(mocks.me).toHaveBeenCalledWith(undefined, expect.any(Function));
    const merge = mocks.me.mock.calls[0][1];
    expect(merge(mocks.user)).toEqual({ ...mocks.user, photoUrl });
    expect(merge({ ...mocks.user, referralCode: "PIKI-LATEST", referralSharedAt: 123 })).toMatchObject({ role: "customer", referralCode: "PIKI-LATEST", referralSharedAt: 123, photoUrl });
    expect(merge(null)).toBeNull();
    expect(merge({ id: "B" })).toEqual({ id: "B" });
    expect(mocks.profile).toHaveBeenCalledWith(undefined, updated);
    mocks.current = false;
    expect(merge(mocks.user)).toBe(mocks.user);
  });
  it("ignores photo ACK after session change", async () => {
    mocks.user = { id: "A", name: "Ana García", photoUrl: null };
    mocks.prepare.mockResolvedValue("data:image/jpeg;base64,/9j/AA==");
    let resolve!: (value: unknown) => void;
    mocks.update.mockImplementation(() => new Promise(r => { resolve = r; }));
    const tree = CustomerAccountIdentity()!;
    (tree.props as any).children[1].props.onChange({ currentTarget: { files: [new File(["own"], "own.jpg", { type: "image/jpeg" })], value: "" } });
    await Promise.resolve(); await Promise.resolve(); mocks.current = false;
    resolve({ ...mocks.user, photoUrl: "data:image/jpeg;base64,/9j/AA==" });
    await Promise.resolve(); await Promise.resolve(); expect(mocks.me).not.toHaveBeenCalled(); expect(mocks.profile).not.toHaveBeenCalled();
  });
  it.each([{ saved: true, profile: { id: "B", photoUrl: null } }, { saved: true }, { id: "B" }])("ignores a mismatched or missing profile ACK ID %#", async ack => {
    mocks.user = { id: "A", name: "Ana García", photoUrl: "https://photos.example/own.jpg" };
    mocks.update.mockResolvedValue(ack);
    const tree = CustomerAccountIdentity()!;
    await (tree.props as any).children[0].props.children[1].props.onClick();
    await Promise.resolve(); await Promise.resolve();
    expect(mocks.update).toHaveBeenCalledWith({ photoUrl: null });
    expect(mocks.me).not.toHaveBeenCalled(); expect(mocks.profile).not.toHaveBeenCalled();
  });
  it("renders no identity after logout/account clearing", () => expect(renderToStaticMarkup(createElement(CustomerAccountIdentity))).toBe(""));
});
