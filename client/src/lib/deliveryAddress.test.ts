import { describe, expect, it } from "vitest";
import { addressConfirmationMatches, addressHasStreetNumber, isSpecificUnnumberedStreet, addressSearchQuery, addressWithGeography, canSearchDeliveryAddress, composeDeliveryAddress, composeDeliveryInstructions, splitDeliveryInstructions, confirmAddressSuggestion, confirmMapPoint, confirmReverseAddress, hasEmbeddedPostalCode, isValidSpanishPostalCode, sameStreet, splitDeliveryAddress, splitSavedDeliveryAddress, verifiedAddressGeography } from "./deliveryAddress";
import type { LocationSuggestion, Municipality } from "./municipalities";
import fixture from "./fixtures/delivery-geocoder-real.json";

const places: Municipality[] = [
  { code: "46145", name: "Xàtiva", province: "Valencia/València" },
  { code: "46029", name: "Algemesí", province: "Valencia/València" },
  { code: "01001", name: "Igual", province: "Álava/Araba" },
  { code: "02001", name: "Igual", province: "Albacete" },
];
const suggestion = (result: LocationSuggestion, query: string, cp = "46800", municipality = "Xàtiva") => confirmAddressSuggestion(result, places, municipality, cp, query);

describe("dirección de entrega: búsqueda, pin y contexto", () => {
  it("distingue un número de calle explícito del portal o de una calle sin número", () => {
    expect(addressHasStreetNumber("Carrer de la Reina 12")).toBe(true);
    expect(addressHasStreetNumber("Carrer de la Reina, 12B")).toBe(true);
    expect(addressHasStreetNumber("Carrer de la Reina")).toBe(false);
    expect(addressHasStreetNumber("Carrer de la Reina s/n")).toBe(false);
    expect(addressHasStreetNumber("123")).toBe(false);
    expect(isSpecificUnnumberedStreet("Carrer de la Reina s/n")).toBe(true);
    expect(isSpecificUnnumberedStreet("Bixquert")).toBe(false);
  });
  it("conserva instrucciones en el campo legado sin perder CP ni localidad", () => {
    const base = "Carrer Reina 12 · portal 1, 46800, Xàtiva";
    const saved = composeDeliveryInstructions(base, "Tocar el timbre")!;
    expect(saved).toBe("Carrer Reina 12 · portal 1 · instrucciones: Tocar el timbre, 46800, Xàtiva");
    expect(splitDeliveryInstructions(saved)).toEqual({ address: base, instructions: "Tocar el timbre", ambiguous: false });
    expect(composeDeliveryInstructions(base, "Tocar, llamar")).toBeNull();
    expect(composeDeliveryInstructions(base, "texto\ncon salto")).toBeNull();
    expect(splitDeliveryInstructions("Calle 1 · instrucciones: A · instrucciones: B, 46800, Xàtiva").ambiguous).toBe(true);
  });
  it("valida el CP al confirmar, pero permite sugerencias tempranas", () => {
    expect(isValidSpanishPostalCode("46800")).toBe(true);
    expect(canSearchDeliveryAddress(true, "Carrer de la Reina 12", "Xàtiva", "46800")).toBe(true);
    for (const cp of ["", "4680", "468001", "46 800", "4680x", "00000", "53000", "\\d\\d\\d\\d\\d"]) {
      expect(isValidSpanishPostalCode(cp), cp).toBe(false);
      expect(canSearchDeliveryAddress(true, "Carrer", "Xàtiva", cp), cp).toBe(true);
    }
    expect(canSearchDeliveryAddress(true, "Ca", "Xàtiva", "46800")).toBe(false);
    expect(canSearchDeliveryAddress(false, "Carrer", "Xàtiva", "46800")).toBe(false);
  });
  it("compara la calle estructurada: Cerdán no es Montcada ni otras calles devueltas con el mismo número", () => {
    expect(suggestion(fixture.cerdan, "Carrer Cerdan de Tallada 1")?.precision).toBe("street");
    expect(suggestion(fixture.montcada, "Carrer Cerdan de Tallada 1")).toBeNull();
    expect(sameStreet("C. Cerdan de Tallada", "Carrer Cerdán Tallada")).toBe(true);
    expect(sameStreet("Carrer Cerdan de Tallada", "Carrer Cerdán Talada")).toBe(true);
    expect(sameStreet("Carrer Cerdan de Tallada", "Carrer de Montcada")).toBe(false);
    expect(sameStreet("Carrer Cerdan de Tallada", "Avinguda Cerdan Tallada")).toBe(false);
    expect(sameStreet("Carrer Cerdan de Tallada", "Carrer Cerdan Tallada Nord")).toBe(false);
    expect(sameStreet("Carrer de la Reina", "Carrer de les Reines")).toBe(false);
    expect(sameStreet("Reina", "Carrer de la Reina")).toBe(true);
  });
  it("conserva el 12 escrito para un tramo sin número, y nunca confunde el local 47 con el 12", () => {
    const query = "Carrer de la Reina 12";
    const candidate = suggestion(fixture.reinaSegment, query)!;
    expect(candidate.precision).toBe("street");
    expect(candidate.description).toBe("Carrer de la Reina");
    expect(suggestion(fixture.reina47, query)).toBeNull();
    expect(suggestion(fixture.reina47, "Carrer de la Reina 47")?.precision).toBe("building");
    expect(addressSearchQuery("Carrer de la Reina", "12")).toBe(query);
    expect(suggestion(fixture.reina47, addressSearchQuery("Carrer de la Reina", "12"))).toBeNull();
    expect(suggestion(fixture.reina47, "Carrer de la Reina")?.description).toContain("47");
    expect(addressSearchQuery("Carrer de la Reina 47", "12")).toBe("Carrer de la Reina 47");
    // Search alone is a candidate, not a confirmation; only an explicit map action constructs one.
    expect(addressConfirmationMatches(null, candidate.point, query, "Xàtiva", "46800")).toBe(false);
    const confirmation = confirmMapPoint(candidate, candidate.point, query, "Xàtiva", "46800", places)!;
    expect(confirmation.label).toBe(query);
    expect(addressConfirmationMatches(confirmation, candidate.point, query, "Xàtiva", "46800")).toBe(true);
    expect(addressConfirmationMatches(confirmation, candidate.point, "Carrer de la Reina 47", "Xàtiva", "46800")).toBe(false);
    expect(confirmMapPoint(candidate, { ...candidate.point, longitude: -0.5 }, query, "Xàtiva", "46800", places)).toBeNull();
    expect(confirmMapPoint(candidate, candidate.point, "Carrer de Montcada 12", "Xàtiva", "46800", places)).toBeNull();
    expect(confirmMapPoint(candidate, candidate.point, "Carrer de la Reina", "Xàtiva", "46800", places, "99")).toBeNull();
    // Reverse/estimated geography cannot prove or disprove the user's values.
    expect(confirmMapPoint(candidate, candidate.point, query, "Bixquert", "46801", places)?.locality).toBe("Bixquert");
    const portalConfirmation = confirmMapPoint(candidate, candidate.point, "Carrer de la Reina", "Xàtiva", "46800", places, "12")!;
    expect(addressConfirmationMatches(portalConfirmation, candidate.point, "Carrer de la Reina", "Xàtiva", "46800", "99")).toBe(false);
  });
  it("permite un POI con calle y número y una zona parcial solo como centro aproximado", () => {
    expect(suggestion(fixture.poi, "Albereda de Jaume I 35")?.precision).toBe("building");
    expect(suggestion(fixture.poi, "Carrer de la Reina 35")).toBeNull();
    const area = suggestion(fixture.bixquert, "Bixquert")!;
    expect(area.precision).toBe("area");
    expect(area.municipality.name).toBe("Xàtiva");
    expect(suggestion(fixture.bixquert, "Bixquert", "46800", "Bixquert")?.municipality.name).toBe("Xàtiva");
    expect(suggestion(fixture.bixquert, "Bixquert", "46800", "Algemesí")).toBeNull();
    expect(suggestion({ ...fixture.bixquert, address: { ...fixture.bixquert.address, locality: "Algemesí" } }, "Algemesí", "46800", "Algemesí")).toBeNull();
    expect(suggestion(fixture.bixquert, "Carrer de la Reina 12")).toBeNull();
    expect(addressConfirmationMatches(null, area.point, "Bixquert", "Xàtiva", "46800")).toBe(false);
    expect(confirmMapPoint(area, area.point, "Bixquert", "Xàtiva", "46800", places)?.label).toBe("Bixquert");
  });
  it("rechaza ambos country codes no ES, incoherencias y geografía incompleta", () => {
    for (const key of ["country_code", "countrycode"]) {
      expect(suggestion({ ...fixture.reinaSegment, address: { ...fixture.reinaSegment.address, [key]: "FR" } }, "Carrer de la Reina 12")).toBeNull();
      expect(suggestion({ ...fixture.reinaSegment, [key]: "FR" }, "Carrer de la Reina 12")).toBeNull();
    }
    expect(suggestion({ ...fixture.cerdan, address: { ...fixture.cerdan.address, countrycode: "es", country_code: "fr" } }, "Carrer Cerdan Tallada 1")).toBeNull();
    expect(suggestion(fixture.cerdan, "Carrer Cerdan Tallada 1", "46801")).toBeNull();
    expect(suggestion(fixture.cerdan, "Carrer Cerdan Tallada 1", "46800", "Algemesí")).toBeNull();
    expect(suggestion({ ...fixture.cerdan, localityCode: "46029" }, "Carrer Cerdan Tallada 1")).toBeNull();
    expect(suggestion({ ...fixture.cerdan, provinceCode: "28" }, "Carrer Cerdan Tallada 1")).toBeNull();
    expect(verifiedAddressGeography({ ...fixture.cerdan, address: { city: "Xàtiva", postcode: "46800", province: "Madrid" } }, places)).toBeNull();
    expect(verifiedAddressGeography({ ...fixture.cerdan, address: { postcode: "46800" } }, places)).toBeNull();
    expect(suggestion({ ...fixture.cerdan, latitude: NaN }, "Carrer Cerdan Tallada 1")).toBeNull();
    expect(suggestion({ ...fixture.cerdan, latitude: 0, longitude: 0 }, "Carrer Cerdan Tallada 1")).toBeNull();
  });
  it("inversa GPS/pin: no interpreta coordenadas repetidas como distancia ni etiqueta cercana como calle exacta", () => {
    const point = { latitude: 38.9895, longitude: -0.5195 };
    const candidate = confirmReverseAddress(point, fixture.reverse, places)!;
    expect(candidate.point).toEqual(point);
    expect(candidate.description).not.toContain("Lleó");
    expect(candidate).not.toHaveProperty("label");
    expect(candidate.precision).toBe("area");
    // Even different provider coordinates do not establish object distance: API can echo input.
    expect(confirmReverseAddress(point, { ...fixture.reverse, latitude: 40.4, longitude: -3.7 }, places)?.point).toEqual(point);
    expect(confirmReverseAddress(point, { ...fixture.reverse, address: { town: "Xàtiva" } }, places)).toBeNull();
    expect(confirmReverseAddress({ latitude: Infinity, longitude: 2 }, fixture.reverse, places)).toBeNull();
    const confirmation = confirmMapPoint(candidate, point, "Mi zona", "Xàtiva", "46800", places)!;
    expect(confirmation.label).toBe("Mi zona");
    expect(confirmMapPoint(candidate, point, "", "Xàtiva", "46800", places)).toBeNull();
  });
  it("desambigua homónimos por provincia sin elección arbitraria", () => {
    const equal = { ...fixture.reinaSegment, address: { road: "Carrer de la Reina", town: "Igual", postcode: "02001", province: "Albacete" } };
    expect(suggestion(equal, "Carrer de la Reina 12", "02001", "Igual")?.municipality.code).toBe("02001");
    expect(suggestion(equal, "Carrer de la Reina 12", "01001", "Igual")).toBeNull();
    expect(confirmAddressSuggestion(equal, [...places, { code: "02002", name: "Igual", province: "Albacete" }], "Igual", "02001", "Carrer de la Reina 12")).toBeNull();
  });
  it("recupera complementos, admite eliminarlos y no trata Portal de Lleó como portal", () => {
    const saved = composeDeliveryAddress("Carrer de la Reina 12, 46800, Xàtiva", "12", "2ª", "B");
    expect(saved.split(",").at(-1)?.trim()).toBe("Xàtiva");
    expect(splitDeliveryAddress(saved)).toEqual({ street: "Carrer de la Reina 12, 46800, Xàtiva", portal: "12", floor: "2ª", door: "B" });
    expect(addressWithGeography(splitDeliveryAddress(saved).street, "46800", "Xàtiva")).toBe("Carrer de la Reina 12, 46800, Xàtiva");
    expect(addressWithGeography("Carrer de la Reina 12, Xàtiva, España", "46800", "Xàtiva")).toBe("Carrer de la Reina 12, Xàtiva, España, 46800, Xàtiva");
    expect(composeDeliveryAddress(splitDeliveryAddress(saved).street, "", "", "")).toBe("Carrer de la Reina 12, 46800, Xàtiva");
    expect(splitDeliveryAddress("Portal de Lleó 5, 46800, Xàtiva · planta 3, puerta A")).toEqual({ street: "Portal de Lleó 5, 46800, Xàtiva", portal: "", floor: "3", door: "A" });
    expect(splitDeliveryAddress("Calle Mayor 3, piso 1, puerta B, 46800, Xàtiva")).toEqual({ street: "Calle Mayor 3, 46800, Xàtiva", portal: "", floor: "1", door: "B" });
    expect(splitDeliveryAddress("Calle Mayor · puerta A, puerta B").street).toContain("puerta B");
  });
  it("considera válido el portal separado aunque calle no incluya el número", () => {
    expect(addressHasStreetNumber("Avinguda Ausiàs March")).toBe(false);
    expect(addressSearchQuery("Avinguda Ausiàs March", "19")).toBe("Avinguda Ausiàs March 19");
    expect(composeDeliveryAddress("Avinguda Ausiàs March, 46800, Xàtiva", "19", "2º", "5ª"))
      .toBe("Avinguda Ausiàs March · portal 19, planta 2º, puerta 5ª, 46800, Xàtiva");
  });
  it("separa un único sufijo anterior y conserva visible el legado ambiguo", () => {
    const original = "Carrer de la Reina 12, 46800, Xàtiva · portal 12, planta 2ª, puerta B";
    const parts = splitSavedDeliveryAddress(original);
    expect(parts).toEqual({ street: "Carrer de la Reina 12", portal: "12", floor: "2ª", door: "B", postalCode: "46800", locality: "Xàtiva" });
    const updated = composeDeliveryAddress(addressWithGeography(parts.street, "46801", "Bixquert"), parts.portal, parts.floor, parts.door);
    expect(updated).toBe("Carrer de la Reina 12 · portal 12, planta 2ª, puerta B, 46801, Bixquert");
    expect(splitSavedDeliveryAddress(updated)).toEqual({ ...parts, postalCode: "46801", locality: "Bixquert" });
    expect(splitSavedDeliveryAddress("Calle Mayor, Xàtiva, España").street).toBe("Calle Mayor, Xàtiva, España");
    const ambiguous = splitSavedDeliveryAddress("Calle Mayor, 46800, 46801, Xàtiva");
    expect(ambiguous.street).toBe("Calle Mayor, 46800");
    expect(hasEmbeddedPostalCode(ambiguous.street)).toBe(true);
    expect(hasEmbeddedPostalCode("Calle Mayor 12 46800, Xàtiva")).toBe(true);
    expect(hasEmbeddedPostalCode("Calle Mayor 12 CP: 46800")).toBe(true);
    expect(hasEmbeddedPostalCode("Calle Mayor 12 o parcela 468001")).toBe(false);
    expect(addressWithGeography("Calle Mayor, 46800, Xàtiva", "46801", "Bixquert")).toBe("Calle Mayor, 46801, Bixquert");
  });
});
