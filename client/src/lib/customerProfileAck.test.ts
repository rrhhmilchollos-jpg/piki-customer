import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { mergeCustomerProfile, normalizeCustomerProfileAck } from "./customerProfileAck";

const profile = { id: "A", name: "Ana Apellido Real", photoUrl: "https://photos.example/own.jpg" };
const account = { ...profile, name: "Ana", photoUrl: null as string | null, role: "customer", referralCode: "PIKI-ANA", referralSharedAt: 123, openId: "owner-a", email: "ana@example.test" };

describe("profile ACK compatibility", () => {
  it.each(["canonical", "local"])("normalizes %s ACK without replacing auth-only fields", kind => {
    const ack = kind === "canonical" ? { saved: true, profile } : profile;
    const updated = normalizeCustomerProfileAck(ack, account.id)!;
    expect(updated).toEqual(profile);
    const merged = mergeCustomerProfile(account, updated, account.id);
    expect(merged).toEqual({ ...account, ...profile });
    expect(merged).toMatchObject({ role: "customer", referralCode: "PIKI-ANA", referralSharedAt: 123, openId: "owner-a" });
    expect(merged).not.toHaveProperty("saved");
    expect(merged).not.toHaveProperty("profile");
  });
  it("keeps the verified account ID representation and explicit photo deletion", () => {
    const current = { id: 7, name: "Ana", photoUrl: "https://photos.example/own.jpg", role: "customer", referralCode: "PIKI-ANA" };
    const updated = normalizeCustomerProfileAck({ saved: true, profile: { id: "7", photoUrl: null, role: undefined, referralCode: undefined } }, current.id)!;
    expect(mergeCustomerProfile(current, updated, current.id)).toEqual({ ...current, photoUrl: null });
  });
  it.each([null, undefined, "", " ", "B"])("rejects an unverified/wrong account ID %s", id => {
    expect(normalizeCustomerProfileAck({ profile }, id)).toBeNull();
  });
  it.each([null, undefined, {}, { saved: true }, { saved: true, profile: { name: "Ana" } }, { profile: { id: "B" } }, { profile: { id: "" } }])("rejects missing/mismatched ACK identity %#", ack => {
    expect(normalizeCustomerProfileAck(ack as any, account.id)).toBeNull();
  });
  it("cannot resurrect a cleared account or apply A's ACK to B", () => {
    expect(mergeCustomerProfile(null, profile, "A")).toBeNull();
    expect(mergeCustomerProfile(undefined, profile, "A")).toBeUndefined();
    const b = { ...account, id: "B" };
    expect(mergeCustomerProfile(b, profile, "A")).toBe(b);
  });
  it("wires photo, registration and account save to verified normalization and epoch guarded merges", () => {
    const photo = readFileSync(new URL("../components/CustomerAccountIdentity.tsx", import.meta.url), "utf8");
    const hub = readFileSync(new URL("../components/AccountHub.tsx", import.meta.url), "utf8");
    expect(photo).toContain("normalizeCustomerProfileAck(ack, id)");
    expect(photo).toContain("current => session.current(scope) ? mergeCustomerProfile(current, updated, id) : current");
    expect(hub.match(/normalizeCustomerProfileAck\(ack, profileId\)/g)).toHaveLength(2);
    expect(hub.match(/current => identitySession.current\(profileScope\) \? mergeCustomerProfile\(current, updated, profileId\) : current/g)).toHaveLength(2);
    expect(hub).toContain("const authenticatedUser = await finishAuth(); const profileId = authenticatedUser.id;");
    expect(photo + hub).not.toContain("utils.auth.me.setData(undefined, updated)");
  });
});
