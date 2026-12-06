import { describe, expect, it } from "vitest";
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { assertCustomerHomeRuntime, customerBuiltShell, CUSTOMER_SHELL_ASSETS, finalizeCustomerRelease } from "./customer-release-validation.mjs";

const homeSource = `import { CUSTOMER_HOME_HEADING } from "@shared/customerHomeContent";
export default function Home() { return <main data-home-hero><h1>{CUSTOMER_HOME_HEADING}</h1><img src="/images/home/burger-hero.webp" /></main>; }`;
const appSource = `import Home from "./pages/Home"; function App() { return <Route path="/" component={Home} />; }`;

describe("customer release runtime/static parity", () => {
  it("accepts the current hero bound to the actual root Route", () => {
    expect(() => assertCustomerHomeRuntime({ homeSource, appSource })).not.toThrow();
  });
  it("rejects old mounted yellow Home even if static SEO HTML is current", () => {
    const legacy = `export default function Home() { return <ExpansionSearch />; }`;
    expect(() => assertCustomerHomeRuntime({ homeSource: legacy, appSource })).toThrow(/legacy runtime/);
  });
  it("does not accept hero signatures in comments or string literals", () => {
    const fake = `// ${homeSource}\n export default function Home() { return <ExpansionSearch />; }`;
    expect(() => assertCustomerHomeRuntime({ homeSource: fake, appSource })).toThrow();
  });
  it("rejects an unbound current Home and a different root component", () => {
    expect(() => assertCustomerHomeRuntime({ homeSource, appSource: appSource.replace("component={Home}", "component={LegacyHome}") })).toThrow();
    expect(() => assertCustomerHomeRuntime({ homeSource, appSource: appSource.replace('path="/"', 'path="/preview"') })).toThrow();
  });
  it("precaches actual hashed entry JS/CSS, never partner/admin/rider documents or release", () => {
    const shell = customerBuiltShell(`<script type="module" src="/assets/index-abc123.js"></script><link rel="stylesheet" href="/assets/index-xyz.css">`);
    expect(shell).toContain("/assets/index-abc123.js");
    expect(shell).toContain("/assets/index-xyz.css");
    for (const path of ["/partners", "/riders", "/admin", "/release.json", "/sw.js"]) expect(shell).not.toContain(path);
    expect(() => customerBuiltShell("<h1>New SEO only</h1>")).toThrow(/no built runtime/);
  });
  it("requires the served entry to embed both current hero and matching release identity", () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "piki-release-test-"));
    const write = (file: string, content: string) => { mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); writeFileSync(path.join(root, file), content); };
    try {
      write("client/src/pages/Home.tsx", homeSource); write("client/src/App.tsx", appSource);
      write("client/public/sw.template.js", 'const BUILD_ID = "__BUILD_ID__"; const PREFIX = "__CACHE_PREFIX__"; const APP_SHELL = __APP_SHELL__;');
      write("dist/public/release.json", JSON.stringify({ surface: "customer", buildId: "newbuild" }));
      write("dist/public/index.html", '<script src="/assets/index-newbuild.js"></script>');
      for (const asset of CUSTOMER_SHELL_ASSETS.filter(asset => asset !== "/")) write(`dist/public${asset}`, "fixture");
      write("dist/public/assets/index-newbuild.js", 'const hero="/images/home/burger-hero.webp"; const build="oldbuild";');
      expect(() => finalizeCustomerRelease(root)).toThrow(/embedded release identity/);
      write("dist/public/assets/index-newbuild.js", 'const hero="/images/home/burger-hero.webp"; const build="newbuild";');
      expect(() => finalizeCustomerRelease(root)).not.toThrow();
      expect(readFileSync(path.join(root, "dist/public/sw.js"), "utf8")).toContain("/assets/index-newbuild.js");
      write("dist/public/index.html", '<script src="/assets/index-missing.js"></script>');
      expect(() => finalizeCustomerRelease(root)).toThrow(/Missing customer shell asset/);
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
  it("disables only this fix branch's automatic Vercel deployment", () => {
    const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
    expect(config.git.deploymentEnabled).toEqual({ "fix/customer-checkout-home-20261206": false });
    expect(config.buildCommand).toBe("pnpm build");
  });
});
