import { describe, expect, it } from "vitest";
import { apiUrl, DOCUMENTATION_PATH } from "./RiderDocumentationPage";

describe("rider documentation public route", () => {
  it("builds the tokenized public API URL without exposing the token in a query string", () => {
    expect(DOCUMENTATION_PATH).toBe("/api/v1/public/rider-documentation");
    expect(apiUrl("abc/123?secret")).toContain("/api/v1/public/rider-documentation/abc%2F123%3Fsecret");
    expect(apiUrl("abc/123?secret")).not.toContain("?");
  });

  it("keeps document submission on the HTTPS public API surface", async () => {
    const source = await import("./RiderDocumentationPage?source-check");
    expect(source.ensureHttps).toBeTypeOf("function");
    expect(source.apiUrl("token")).toMatch(/^https:\/\/api\.pikidelivery\.com\/api\/v1\/public\/rider-documentation\/token$/);
  });
});
