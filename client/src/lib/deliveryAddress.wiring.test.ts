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
  it("mantiene candidatos separados de la confirmación explícita y guarda solo después de confirmarla", () => {
    const saving = home.slice(home.indexOf("  const saveSelectedAddress ="), home.indexOf("  useEffect(() => {\n    const query = addressSearchQuery("));
    expect(saving).toContain("isValidSpanishPostalCode(inferredPostalCode)");
    expect(saving.indexOf("addressConfirmationMatches(")).toBeLessThan(saving.indexOf("saveDeliveryAddress.mutate({"));
    expect(saving).toContain('deliveryCoordinateSource: "google_geocoding"');
    expect(saving).not.toContain('deliveryCoordinateSource: "non_google"');
    expect(home).toContain("canSearchDeliveryAddress(addressOpen, query, addressLocality, addressPostalCode)");
    expect(home).toContain("confirmAddressSuggestion(suggestion, officialMunicipalities, addressLocality, addressPostalCode, addressSearchQuery(addressDraft, addressPortal))");
    expect(home).toContain("const candidateForConfirmation = mapCandidate ||");
    expect(home).toContain("confirmMapPoint(candidateForConfirmation, draftDeliveryLocation, addressDraft, addressLocality, addressPostalCode, officialMunicipalities, addressPortal)");
    expect(home).toContain("!draftDeliveryLocation || !isValidAddressLocality(addressLocality) || !isValidSpanishPostalCode(addressPostalCode)");
    expect(home).not.toContain("!isValidSpanishPostalCode(addressPostalCode) || addressResolving || deviceLocationBusy} className=\"mt-2");
    expect(home).toContain("Confirmo la dirección y este punto en el mapa");
    expect(home).toContain("!draftDeliveryLocation || !isValidAddressLocality(addressLocality) || !isValidSpanishPostalCode(addressPostalCode)} className=\"mt-6");
    expect(home).not.toContain("/^\\\\d{5}$/");
  });
  it("invalida búsquedas y respuestas GPS/pin obsoletas al cambiar, cancelar o reabrir", () => {
    expect(home).toContain("addressLookupVersion.current += 1");
    expect(home).toContain("suggestionsVersion.current !== addressLookupVersion.current");
    expect(home).toContain("version === addressLookupVersion.current");
    expect(home).toContain("version !== addressLookupVersion.current");
    expect(home).toContain("setAddressDraft(event.target.value); setAmbiguousAddressInstructions(false); invalidateAddressLookup(true)");
    expect(home).toContain("setAddressPortal(event.target.value); invalidateAddressLookup(true)");
    expect(home).toContain("setAddressPostalCode(event.target.value); invalidateAddressLookup(true)");
    expect(home).toContain("setAddressLocality(event.target.value); invalidateAddressLookup(true)");
    // Naming the parsed response or passing it inline preserves reverse validation.
    expect(home).toMatch(/confirmReverseAddress\(point, (?:reverseResult|await response\.json\(\) as LocationSuggestion), items\)/);
    expect(home).toContain("Number.isFinite(position.coords.accuracy)");
    expect(home).toContain("position.coords.accuracy >= 0");
    expect(home).toContain("position.coords.accuracy <= MAX_ACCEPTABLE_GPS_ACCURACY_METERS");
    const gpsLimit = home.match(/const MAX_ACCEPTABLE_GPS_ACCURACY_METERS = ([\d_]+);/);
    expect(gpsLimit).not.toBeNull();
    const gpsLimitMeters = Number(gpsLimit![1].replaceAll("_", ""));
    // A tighter limit (currently 100 m) still guarantees the original <=1.5 km cap.
    expect(gpsLimitMeters).toBeGreaterThan(0);
    expect(gpsLimitMeters).toBeLessThanOrEqual(1_500);
    expect(home).toContain("setAddressDraft(current => current.trim() || reverseRoad");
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
    expect(home).toContain("Indica tu dirección y te confirmamos la entrega antes de pagar");
    expect(home).toContain("<CoverageNotice state={coverage} onRetry={() => void coverageQuery.refetch()} />");
    expect(home).toContain("fetchDeliveryCoverage(API_URL");
    // The waitlist guard moved to the parent wrapper. All three gates must still
    // enclose the same coverage notice, regardless of classes or JSX nesting.
    const coveragePaths = coverageGuardPaths().filter(path => path.includes("!addressOpen"));
    expect(coveragePaths).toHaveLength(1);
    expect(coveragePaths[0]).toContain("!expansionWaitlist");
    expect(coveragePaths[0]).toContain('!expansionSelection || expansionSelection.precision === "address"');
    expect(home).toContain("No confirman la calle ni el número del punto.");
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
