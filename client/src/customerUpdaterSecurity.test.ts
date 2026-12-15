import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PIKI_RELEASE } from "./release-meta";
import capacitorConfig from "../../capacitor.config";
import { resolveCustomerReleaseVersion } from "../../scripts/customer-release-version.mjs";

const root = new URL("../../", import.meta.url);
const pkg = JSON.parse(readFileSync(new URL("package.json", root), "utf8")) as {
  version: string;
  dependencies: Record<string, string>;
};
const main = readFileSync(new URL("client/src/main.tsx", root), "utf8");
const prepareRelease = readFileSync(new URL("scripts/prepare-release.mjs", root), "utf8");
const lockfile = readFileSync(new URL("pnpm-lock.yaml", root), "utf8");

describe("PWA web sin updater Capacitor", () => {
  it("elimina dependencia, runtime y configuración remota: Android nativo se publica en Play", () => {
    expect(pkg.dependencies).not.toHaveProperty("@capgo/capacitor-updater");
    expect(main).not.toMatch(/CapacitorUpdater|@capgo\/capacitor-updater|notifyAppReady/);
    expect(capacitorConfig.plugins).toBeUndefined();
    expect(lockfile).not.toContain("@capgo/capacitor-updater");
  });

  it("no introduce una ruta alternativa de actualización de bundles ni firma/checksum", () => {
    expect(capacitorConfig.plugins).toBeUndefined();
    expect(main).not.toMatch(/\.download\(|\.setUpdateUrl\(|\.next\(|\.reset\(/);
  });
});

describe("versión de producto única", () => {
  it("release-meta coincide con package.json y el preparador consume la misma fuente", () => {
    expect(PIKI_RELEASE.version).toBe(pkg.version);
    expect(resolveCustomerReleaseVersion(pkg.version)).toBe(pkg.version);
    expect(resolveCustomerReleaseVersion(pkg.version, pkg.version)).toBe(pkg.version);
    expect(prepareRelease).toContain('resolveCustomerReleaseVersion(pkg.version, process.env.PIKI_RELEASE_VERSION)');
    expect(prepareRelease).not.toContain('process.env.PIKI_RELEASE_VERSION || pkg.version');
  });

  it("rechaza override divergente y versión inválida antes de generar release", () => {
    expect(() => resolveCustomerReleaseVersion(pkg.version, "0.2.24")).toThrow("PIKI_RELEASE_VERSION_MUST_MATCH_PACKAGE_VERSION");
    expect(() => resolveCustomerReleaseVersion("invalid", "invalid")).toThrow("INVALID_PACKAGE_RELEASE_VERSION");
    expect(() => resolveCustomerReleaseVersion("0.2.25\n", undefined)).toThrow("INVALID_PACKAGE_RELEASE_VERSION");
  });
});
