import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

export const CUSTOMER_SHELL_ASSETS = [
  "/", "/home-conversion.css", "/customer-marketing.css",
  "/images/home/burger-hero.webp", "/images/home/hero-panel-1.webp", "/images/home/hero-panel-3.webp", "/images/home/hero-panel-4.webp", "/piki-delivery-192.png", "/piki-delivery-512.png",
];

function nodes(source, filename) {
  const file = ts.createSourceFile(filename, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const result = [];
  const visit = node => { result.push(node); ts.forEachChild(node, visit); };
  visit(file);
  return result;
}

/** Static SEO HTML alone must never authorize an unrelated legacy React Home. */
export function assertCustomerHomeRuntime({ homeSource, appSource }) {
  const home = nodes(homeSource, "Home.tsx");
  const app = nodes(appSource, "App.tsx");
  const attributes = home.filter(ts.isJsxAttribute);
  const sharedImport = home.some(node => ts.isImportDeclaration(node)
    && /customerHomeContent$/.test(node.moduleSpecifier.text)
    && node.importClause?.namedBindings?.elements?.some(item => item.name.text.startsWith("CUSTOMER_HOME_")));
  const hero = attributes.some(node => node.name.text === "data-home-hero");
  const image = attributes.some(node => node.name.text === "src"
    && ts.isStringLiteral(node.initializer)
    && ["/images/home/burger-hero.webp", "https://pikidelivery.com/images/home/burger-hero.webp"].includes(node.initializer.text));
  const homeImport = app.find(node => ts.isImportDeclaration(node)
    && /(?:^|\/)pages\/Home$/.test(node.moduleSpecifier.text));
  const binding = homeImport?.importClause?.name?.text;
  const rootRoute = app.some(node => (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node))
    && node.tagName.getText() === "Route"
    && node.attributes.properties.some(attr => ts.isJsxAttribute(attr) && attr.name.text === "path"
      && attr.initializer && ts.isStringLiteral(attr.initializer) && attr.initializer.text === "/")
    && node.attributes.properties.some(attr => ts.isJsxAttribute(attr) && attr.name.text === "component"
      && attr.initializer && ts.isJsxExpression(attr.initializer)
      && attr.initializer.expression?.getText() === binding));
  if (!sharedImport || !hero || !image || !binding || !rootRoute) {
    throw new Error("Customer release rejected: the mounted / React Home must consume shared Home content and render the current public hero; new SEO HTML cannot mask a legacy runtime.");
  }
}

export function assertCustomerHomeSource(root) {
  assertCustomerHomeRuntime({
    homeSource: fs.readFileSync(path.join(root, "client/src/pages/Home.tsx"), "utf8"),
    appSource: fs.readFileSync(path.join(root, "client/src/App.tsx"), "utf8"),
  });
}

export function customerBuiltShell(html) {
  const assets = [...html.matchAll(/(?:src|href)=["'](\/assets\/[^"']+\.(?:js|css))["']/g)].map(match => match[1]);
  if (!assets.some(asset => asset.endsWith(".js"))) throw new Error("Customer release rejected: no built runtime entry in index.html");
  return [...new Set([...CUSTOMER_SHELL_ASSETS, ...assets])];
}

export function finalizeCustomerRelease(root) {
  assertCustomerHomeSource(root);
  const output = path.join(root, "dist/public");
  const html = fs.readFileSync(path.join(output, "index.html"), "utf8");
  const release = JSON.parse(fs.readFileSync(path.join(output, "release.json"), "utf8"));
  if (release.surface !== "customer" || !release.buildId) throw new Error("Invalid built customer release identity");
  const shell = customerBuiltShell(html);
  for (const asset of shell) {
    if (asset === "/") continue;
    const target = path.resolve(output, `.${asset}`);
    if (!target.startsWith(`${output}${path.sep}`) || !fs.existsSync(target)) throw new Error(`Missing customer shell asset: ${asset}`);
  }
  const runtime = shell.filter(asset => asset.endsWith(".js")).map(asset => fs.readFileSync(path.join(output, asset.slice(1)), "utf8")).join("\n");
  if (!runtime.includes("/images/home/burger-hero.webp") || !runtime.includes(release.buildId)) {
    throw new Error("Customer release rejected: served JS does not contain the current Home hero and embedded release identity");
  }
  const template = fs.readFileSync(path.join(root, "client/public/sw.template.js"), "utf8");
  fs.writeFileSync(path.join(output, "sw.js"), template.replaceAll("__BUILD_ID__", release.buildId)
    .replaceAll("__CACHE_PREFIX__", "piki-customer").replace("__APP_SHELL__", JSON.stringify(shell)));
  console.log(`Validated mounted customer Home and complete same-origin shell (${shell.length} files, ${release.buildId})`);
}
