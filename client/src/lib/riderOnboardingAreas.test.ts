import { describe, expect, it } from "vitest";
import { filterRiderOnboardingAreas } from "./riderOnboardingAreas";
import type { RecruitmentAreas, RecruitmentLocality } from "./recruitmentAreas";

const locality = (code: string, name: string, overrides: Partial<RecruitmentLocality> = {}): RecruitmentLocality => ({ code, name, provinceCode: "46", zoneSlug: "api-confirmed-zone", acceptingRiders: true, acceptingPartners: true, priorityRecruitment: false, coverage: "partial", coverageCheck: "coordinates_required", intakeMode: "operational_area", aliases: [], ...overrides });
const areas = (...localities: RecruitmentLocality[]): RecruitmentAreas => ({ provinces: [{ code: "46", name: "Valencia", localities }] });

describe("/repartidores · zonas confirmadas del catálogo municipal canónico", () => {
  it("permite exclusivamente Xàtiva, Canals y Algemesí, conservando códigos y slugs de la API", async () => {
    const input = areas(locality("46145", "Xàtiva"), locality("46081", "Canals"), locality("46029", "Algemesí"), locality("46131", "Gandia"));
    const before = structuredClone(input);
    const filtered = await filterRiderOnboardingAreas(input);
    expect(filtered.provinces[0].localities.map(item => [item.code, item.name, item.zoneSlug])).toEqual([
      ["46145", "Xàtiva", "api-confirmed-zone"], ["46081", "Canals", "api-confirmed-zone"], ["46029", "Algemesí", "api-confirmed-zone"],
    ]);
    expect(input).toEqual(before); // Shared partner and /unete catalogue stays untouched.
  });
  it("normaliza tildes sin recurrir a coincidencias por subcadena ni aceptar códigos ajenos", async () => {
    const filtered = await filterRiderOnboardingAreas(areas(locality("46145", "Xativa"), locality("46029", "Algemesi"), locality("46145", "Xàtiva inventada"), locality("46257", "Xàtiva"), locality("46145", "Bixquert")));
    expect(filtered.provinces[0].localities.map(item => item.name)).toEqual(["Xàtiva", "Algemesí"]);
  });
  it.each([
    locality("46145", "Xàtiva", { acceptingRiders: false }),
    locality("46081", "Canals", { zoneSlug: null, intakeMode: "national_interest", coverage: "not_operational", coverageCheck: "not_operational" }),
    locality("46029", "Algemesí", { zoneSlug: null }),
    locality("46145", "Xàtiva", { provinceCode: "28" }),
  ])("no inventa zonas para un municipio sin incorporación operativa confirmada: %j", async item => {
    expect(await filterRiderOnboardingAreas(areas(item))).toEqual({ provinces: [] });
  });
  it("un catálogo vacío o una zona no soportada no introduce fallback local", async () => {
    expect(await filterRiderOnboardingAreas({ provinces: [] })).toEqual({ provinces: [] });
    const madrid = { provinces: [{ code: "28", name: "Madrid", localities: [locality("28079", "Madrid", { provinceCode: "28", zoneSlug: "madrid" })] }] };
    expect(await filterRiderOnboardingAreas(madrid)).toEqual({ provinces: [] });
    expect(madrid.provinces[0].localities).toHaveLength(1);
  });
});
