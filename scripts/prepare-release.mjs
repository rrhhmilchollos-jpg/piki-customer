import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertCustomerHomeSource, CUSTOMER_SHELL_ASSETS } from "./customer-release-validation.mjs";
import { resolveCustomerReleaseVersion } from "./customer-release-version.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const version = resolveCustomerReleaseVersion(pkg.version, process.env.PIKI_RELEASE_VERSION);
const surface = "customer";
const homeContent = fs.readFileSync(path.join(root, "shared/customerHomeContent.ts"), "utf8");
const homeShell = fs.readFileSync(path.join(root, "client/index.html"), "utf8");
if (!homeContent.includes("Tus restaurantes favoritos de Xàtiva, Algemesí y Canals, sin pagar de más")
  || !homeShell.includes('/images/home/burger-hero.webp')
  || !homeShell.includes("Tus restaurantes favoritos de Xàtiva, Algemesí y Canals, sin pagar de más")
  || homeShell.includes("PIKI: pide, recibe, disfruta")) {
  throw new Error("Home de producción no autorizada: solo se puede publicar la Home actual desde main");
}
assertCustomerHomeSource(root);
function buildId() {
  const env = process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA;
  if (env) return env.slice(0, 12);
  try { return execFileSync("git", ["rev-parse", "--short=12", "HEAD"], { cwd: root, encoding: "utf8" }).trim(); }
  catch { return `local-${version}`; }
}
// Cliente Android releases are distributed through Google Play. A changed web
// build must not block the browser or open the Play Store; enable this only for
// an explicitly requested web compatibility gate.
// UI-only releases remain compatible with installed native packages.
// A compatibility gate requires a separate, explicit release decision.
const forceUpdate = process.env.PIKI_FORCE_UPDATE === "true"
  && process.env.PIKI_ENFORCE_COMPATIBILITY_UPDATE === "true";
const playUpdateAvailable = process.env.PIKI_PLAY_UPDATE_AVAILABLE === "true";
const playVersion = process.env.PIKI_PLAY_VERSION || undefined;
if (playVersion && !/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(playVersion)) throw new Error(`PIKI_PLAY_VERSION inválida: ${playVersion}`);
const release = { surface, version, minimumVersion: forceUpdate ? version : "0.0.0", buildId: buildId(), forceUpdate, playUpdateAvailable, ...(playVersion ? { playVersion } : {}) };
const publicDir = path.join(root, "client/public");
fs.writeFileSync(path.join(publicDir, "release.json"), `${JSON.stringify(release, null, 2)}\n`);
fs.writeFileSync(path.join(root, "client/src", "release-meta.ts"), `export const PIKI_RELEASE = ${JSON.stringify(release, null, 2)} as const;\n`);
const template = fs.readFileSync(path.join(publicDir, "sw.template.js"), "utf8");
// Only this surface's public assets belong to its shell. The final build step
// adds the actual hashed Vite entry points after SEO generation.
const appShell = CUSTOMER_SHELL_ASSETS;
fs.writeFileSync(path.join(publicDir, "sw.js"), template.replaceAll("__BUILD_ID__", release.buildId).replaceAll("__CACHE_PREFIX__", "piki-customer").replace("__APP_SHELL__", JSON.stringify(appShell)));
console.log(`Prepared ${surface} release ${release.version} (${release.buildId})`);
