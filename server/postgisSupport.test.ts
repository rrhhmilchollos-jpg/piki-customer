import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { supportCanPerform, supportRoleOf, supportTicketPriority, supportZoneFilter } from "./postgisSupportHttp";

describe("PIKI Support authorization and controls", () => {
  it("accepts only the intended support roles and keeps supervisor actions restricted", () => {
    expect(supportRoleOf({ openId: "a", role: "agent_live_ops" })).toBe("agent_live_ops");
    expect(supportRoleOf({ openId: "s", role: "supervisor_admin" })).toBe("supervisor_admin");
    expect(supportRoleOf({ openId: "x", role: "partner" })).toBeNull();
    expect(supportCanPerform("agent_live_ops", "agent_live_ops")).toBe(true);
    expect(supportCanPerform("agent_live_ops", "supervisor_admin")).toBe(false);
    expect(supportCanPerform("supervisor_admin", "supervisor_admin")).toBe(true);
    expect(supportCanPerform("admin", "supervisor_admin")).toBe(false);
    expect(supportCanPerform("admin", "supervisor_admin", "rrhh.milchollos@gmail.com")).toBe(true);
  });

  it("normalizes valid zone filters and rejects unknown values", () => {
    expect(supportZoneFilter(undefined)).toBe("ALL");
    expect(supportZoneFilter("costera-corredor")).toBe("COSTERA-CORREDOR");
    expect(supportZoneFilter("ALGEMESI")).toBe("ALGEMESI");
    expect(supportZoneFilter("Valencia")).toBeNull();
  });

  it("prioritizes red incidents before yellow and normal tickets", () => {
    expect(["green", "yellow", "red"].sort((a, b) => supportTicketPriority(a) - supportTicketPriority(b))).toEqual(["red", "yellow", "green"]);
  });

  it("wires the private route, support manifest, supervisor controls and pending actions", () => {
    const app = fs.readFileSync(path.join(process.cwd(), "client/src/App.tsx"), "utf8");
    const manifest = JSON.parse(fs.readFileSync(path.join(process.cwd(), "client/public/manus-routes.json"), "utf8")) as { routes: Array<{ path: string }> };
    const api = fs.readFileSync(path.join(process.cwd(), "server/postgisSupportHttp.ts"), "utf8");
    expect(app).toContain('path="/support"');
    expect(manifest.routes.some((route) => route.path === "/support")).toBe(true);
    expect(api).toContain('app.post("/api/v1/support/zone"');
    expect(api).toContain('app.post("/api/v1/support/refund"');
    expect(api).toContain('app.post("/api/v1/support/coupon"');
    expect(api).toContain("INSERT INTO delivery.coupons");
    expect(api).toContain("coupon_issued");
    const extras = fs.readFileSync(path.join(process.cwd(), "client/src/components/SupportExtras.tsx"), "utf8");
    expect(extras).toContain("https://wa.me/");
    expect(extras).toContain("tel:");
  });
});
