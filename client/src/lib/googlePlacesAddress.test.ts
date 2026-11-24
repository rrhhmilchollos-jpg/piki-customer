import { describe, expect, it, vi } from "vitest";
import { parseGoogleAddress, readGooglePrediction } from "./googlePlacesAddress";

const c = (type: string, longText: string, shortText = longText) => ({ types: [type], longText, shortText });
const components = [c("route", "Carrer de la Reina"), c("street_number", "12"), c("postal_code", "46800"), c("locality", "Xàtiva"), c("country", "España", "ES")];
const location = { lat: () => 38.99, lng: () => -0.52 };

describe("Google Places: extracción transitoria", () => {
  it("extrae calle, número, CP, municipio y coordenadas", () => {
    expect(parseGoogleAddress({ addressComponents: components, location })).toEqual({ street: "Carrer de la Reina", number: "12", postalCode: "46800", municipality: "Xàtiva", point: { latitude: 38.99, longitude: -0.52 }, numberMissing: false });
  });
  it("marca la ausencia de número sin inventarlo", () => {
    expect(parseGoogleAddress({ addressComponents: components.filter(item => !item.types.includes("street_number")), location })?.numberMissing).toBe(true);
  });
  it("rechaza componentes incompletos, país ajeno, CP inválido y coordenadas inválidas", () => {
    for (const type of ["route", "postal_code", "locality", "country"]) expect(parseGoogleAddress({ addressComponents: components.filter(item => !item.types.includes(type)), location })).toBeNull();
    expect(parseGoogleAddress({ addressComponents: [...components.filter(item => !item.types.includes("country")), c("country", "Francia", "FR")], location })).toBeNull();
    expect(parseGoogleAddress({ addressComponents: [...components.filter(item => !item.types.includes("postal_code")), c("postal_code", "123")], location })).toBeNull();
    expect(parseGoogleAddress({ addressComponents: components, location: { lat: () => NaN, lng: () => 0 } })).toBeNull();
    expect(parseGoogleAddress({ addressComponents: [...components, c("route", "Otra")], location })).toBeNull();
    expect(parseGoogleAddress({ addressComponents: [...components, c("street_number", "14")], location })).toBeNull();
  });
  it("solicita solo los campos imprescindibles una vez tras la selección", async () => {
    const fetchFields = vi.fn().mockResolvedValue(undefined);
    const prediction = { toPlace: () => ({ fetchFields, addressComponents: components, location }) } as unknown as google.maps.places.PlacePrediction;
    expect((await readGooglePrediction(prediction))?.number).toBe("12");
    expect(fetchFields).toHaveBeenCalledOnce();
    expect(fetchFields).toHaveBeenCalledWith({ fields: ["addressComponents", "location"] });
  });
});
