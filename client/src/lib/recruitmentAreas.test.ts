import { describe, expect, it } from "vitest";
import {
  availableRecruitmentLocalities,
  availableRecruitmentProvinces,
  getRecruitmentSelection,
  mapRecruitmentAreasPayload,
  recruitmentAreasUrl,
  recruitmentCoverageMessage,
} from "./recruitmentAreas";

const payload = {
  provinces: [
    {
      code: "VC",
      name: "València",
      localities: [
        {
          code: "xativa", name: "Xàtiva", provinceCode: "VC", zoneSlug: "xativa",
          acceptingRiders: true, acceptingPartners: true, priorityRecruitment: true,
          coverage: "partial", coverageCheck: "coordinates_required",
        },
        {
          code: "gandia", name: "Gandia", provinceCode: "VC", zoneSlug: "gandia",
          acceptingRiders: false, acceptingPartners: true, priorityRecruitment: false,
          coverage: "full", coverageCheck: "coordinates_required",
        },
        {
          code: "wrong-province", name: "No seleccionable", provinceCode: "AL", zoneSlug: "wrong",
          acceptingRiders: true, acceptingPartners: true, priorityRecruitment: false,
          coverage: "full", coverageCheck: "coordinates_required",
        },
      ],
    },
    {
      code: "AL",
      name: "Alacant",
      localities: [
        {
          code: "alcoi", name: "Alcoi", provinceCode: "AL", zoneSlug: "alcoi",
          acceptingRiders: true, acceptingPartners: false, priorityRecruitment: false,
          coverage: "full", coverageCheck: "coordinates_required",
        },
      ],
    },
  ],
};

describe("public recruitment areas", () => {
  it("maps only complete, province-consistent API localities without a static fallback", () => {
    const areas = mapRecruitmentAreasPayload(payload);
    expect(areas?.provinces[0]?.localities).toEqual([
      expect.objectContaining({ code: "xativa", name: "Xàtiva", priorityRecruitment: true }),
      expect.objectContaining({ code: "gandia", name: "Gandia", priorityRecruitment: false }),
    ]);
    expect(areas?.provinces[0]?.localities.map((locality) => locality.code)).not.toContain("wrong-province");
    expect(mapRecruitmentAreasPayload({ provinces: "not-an-array" })).toBeNull();
  });

  it("offers each form only API-confirmed localities for its target and keeps future provinces dynamic", () => {
    const areas = mapRecruitmentAreasPayload(payload);
    if (!areas) throw new Error("Expected fixture to be valid");
    expect(availableRecruitmentProvinces(areas, "rider").map((province) => province.code)).toEqual(["VC", "AL"]);
    expect(availableRecruitmentProvinces(areas, "partner").map((province) => province.code)).toEqual(["VC"]);
    expect(availableRecruitmentLocalities(areas, "rider", "VC").map((locality) => locality.code)).toEqual(["xativa"]);
    expect(availableRecruitmentLocalities(areas, "partner", "VC").map((locality) => locality.code)).toEqual(["xativa", "gandia"]);
  });

  it("requires a coherent province/locality/mode selection before a lead can use canonical codes", () => {
    const areas = mapRecruitmentAreasPayload(payload);
    const rider = getRecruitmentSelection(areas, "rider", "VC", "xativa");
    const partner = getRecruitmentSelection(areas, "partner", "VC", "gandia");
    expect(rider).toEqual(expect.objectContaining({ locality: expect.objectContaining({ name: "Xàtiva", zoneSlug: "xativa" }) }));
    expect(partner).toEqual(expect.objectContaining({ locality: expect.objectContaining({ name: "Gandia", zoneSlug: "gandia" }) }));
    expect(getRecruitmentSelection(areas, "rider", "VC", "gandia")).toBeNull();
    expect(getRecruitmentSelection(areas, "rider", "AL", "xativa")).toBeNull();
  });

  it("marks only priority entries and explains partial coverage without claiming demand", () => {
    const areas = mapRecruitmentAreasPayload(payload);
    if (!areas) throw new Error("Expected fixture to be valid");
    const xativa = getRecruitmentSelection(areas, "rider", "VC", "xativa")?.locality;
    const gandia = getRecruitmentSelection(areas, "partner", "VC", "gandia")?.locality;
    expect(xativa?.priorityRecruitment).toBe(true);
    expect(gandia?.priorityRecruitment).toBe(false);
    expect(xativa && recruitmentCoverageMessage(xativa)).toContain("Cobertura parcial");
    expect(gandia && recruitmentCoverageMessage(gandia)).toBeNull();
  });

  it("targets the central production API origin", () => {
    expect(recruitmentAreasUrl()).toBe("https://api.pikidelivery.com/api/v1/public/recruitment/areas");
  });
});
