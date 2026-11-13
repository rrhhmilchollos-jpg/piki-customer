import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const version = process.env.PIKI_RELEASE_VERSION || pkg.version;
const surface = "customer";
if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(version)) throw new Error(`PIKI_RELEASE_VERSION inválida: ${version}`);
function buildId() {
  const env = process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA;
  if (env) return env.slice(0, 12);
  try { return execFileSync("git", ["rev-parse", "--short=12", "HEAD"], { cwd: root, encoding: "utf8" }).trim(); }
  catch { return `local-${version}`; }
}
// Customer Android releases are distributed through Google Play. A changed web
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
const appShell = ["/", "/riders", "/partners", "/admin", "/manifest.json", "/manifest-riders.json", "/manifest-partners.json", "/manifest-admin.json", "/piki-mascot-192.png", "/piki-mascot-512.png", "/piki-hero.webp", "/piki-christmas-192.png", "/piki-christmas-512.png", "/piki-christmas-favicon.png", "/season/christmas-bee-hero.png", "/season/christmas-bee-badge.png", "/season/christmas-snow.png"];
fs.writeFileSync(path.join(publicDir, "sw.js"), template.replaceAll("__BUILD_ID__", release.buildId).replaceAll("__CACHE_PREFIX__", "piki-customer").replace("__APP_SHELL__", JSON.stringify(appShell)));
console.log(`Prepared ${surface} release ${release.version} (${release.buildId})`);
