import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const home = readFileSync(new URL("../pages/Home.tsx", import.meta.url), "utf8");

function coverageGuardPaths() {
  const ast = ts.createSourceFile("Home.tsx", home, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const paths: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxSelfClosingElement(node) && node.tagName.getText(ast) === "CoverageNotice" && node.attributes.properties.some(attribute =>
      ts.isJsxAttribute(attribute) && attribute.name.getText(ast) === "state" && attribute.initializer
      && ts.isJsxExpression(attribute.initializer) && attribute.initializer.expression?.getText(ast) === "coverage")) {
      const guards: string[] = [];
      let child: ts.Node = node;
      for (let parent = node.parent; parent; child = parent, parent = parent.parent) {
        if (ts.isBinaryExpression(parent) && parent.right === child && parent.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) guards.push(parent.left.getText(ast));
      }
      paths.push(guards.join(" && "));
    }
    ts.forEachChild(node, visit);
  };
  visit(ast);
  return paths;
}

describe("integración de direcciones en Home", () => {
  it("resuelve la dirección automáticamente y conserva la coordenada para cobertura", () => {
    const saving = home.slice(home.indexOf("  const saveSelectedAddress ="), home.indexOf("  useEffect(() => {\n    const query = addressSearchQuery("));
    expect(saving).toContain("isValidSpanishPostalCode(inferredPostalCode)");
    expect(saving).toContain('deliveryCoordinateSource: "google_geocoding"');
    expect(saving).toContain("/api/v1/locations/search?");
    expect(saving).toContain("confirmAddressSuggestion(result, officialMunicipalities");
    expect(home).toContain("Escribe tu dirección completa y listo.");
    expect(home).not.toContain("Confirmo la dirección y este punto en el mapa");
    expect(home).not.toContain("AddressPinMap");
    expect(home).not.toContain("/^\\\\d{5}$/");
  });
  it("no expone GPS, mapa ni confirmación del pin en el checkout", () => {
    expect(home).not.toContain("confirmReverseAddress(");
    expect(home).not.toContain("AddressPinMap");
    expect(home).not.toContain("Usar GPS");
    expect(home).not.toContain("Confirmo la dirección y este punto en el mapa");
    expect(home).toContain('const closeAddressDialog = () => { invalidateAddressLookup(); setGoogleSeedAddress(""); setAddressOpen(false); }');
    expect(home.match(/setAddressOpen\(true\)/g)).toHaveLength(2);
    expect(home).toContain("openAddressDialog();");
    expect(home).not.toContain("setCheckoutOpen(false); openAddressDialog();");
    expect(home).toContain("splitSavedDeliveryAddress(savedInstructions.address)");
    expect(home).toContain("setAddressPortal(details.portal); setAddressFloor(details.floor); setAddressDoor(details.door)");
  });
  it("muestra GPS también en escritorio y distingue zona aproximada de cobertura y dirección exacta", () => {
    const gps = home.slice(home.indexOf("Usar mi ubicación actual") - 150, home.indexOf("Usar mi ubicación actual") + 150);
    expect(gps).not.toContain("md:hidden");
    expect(home).toContain("Escribe tu dirección completa y listo.");
    expect(home).toContain("<CoverageNotice state={coverage} onRetry={() => void coverageQuery.refetch()} />");
    expect(home).toContain("fetchDeliveryCoverage(API_URL");
    // The waitlist guard moved to the parent wrapper. All three gates must still
    // enclose the same coverage notice, regardless of classes or JSX nesting.
    const coveragePaths = coverageGuardPaths().filter(path => path.includes("!addressOpen"));
    expect(coveragePaths).toHaveLength(1);
    expect(coveragePaths[0]).toContain("!expansionWaitlist");
    expect(coveragePaths[0]).toContain('!expansionSelection || expansionSelection.precision === "address"');
    expect(home).not.toContain("No confirman la calle ni el número del punto.");
    expect(home).not.toContain("Coordenadas verificadas");
  });
});

describe("perfil y dirección de entrega", () => {
  it("no actualiza dirección ni localidad desde el formulario de perfil sin un pin", () => {
    const account = readFileSync(new URL("../components/AccountHub.tsx", import.meta.url), "utf8");
    const save = account.slice(account.indexOf("const saveProfile ="), account.indexOf("const activatePasskey ="));
    expect(save).not.toContain("address: profileAddress");
    expect(save).not.toContain("locality: profileLocality");
    expect(account).toContain("value={profileAddress} readOnly");
    expect(account).toContain("value={profileLocality} readOnly");
  });
});
