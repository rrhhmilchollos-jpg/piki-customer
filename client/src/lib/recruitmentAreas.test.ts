import { describe, expect, it } from "vitest";
import {
  availableRecruitmentLocalities,
  availableRecruitmentProvinces,
  getRecruitmentSelection,
  mapRecruitmentAreasPayload,
  recruitmentLocalitySelectionKey,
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

const sharedCodePayload = {
  provinces: [{
    code: "VC",
    name: "València",
    localities: [
      { code: "46145", name: "Xàtiva", provinceCode: "VC", zoneSlug: "xativa", acceptingRiders: true, acceptingPartners: true, priorityRecruitment: false, coverage: "full", coverageCheck: "coordinates_required" },
      { code: "46145", name: "Bixquert", provinceCode: "VC", zoneSlug: "bixquert", acceptingRiders: true, acceptingPartners: true, priorityRecruitment: false, coverage: "partial", coverageCheck: "coordinates_required" },
      { code: "46132", name: "El Genovés", provinceCode: "VC", zoneSlug: "el-genoves", acceptingRiders: true, acceptingPartners: true, priorityRecruitment: false, coverage: "full", coverageCheck: "coordinates_required" },
      { code: "46132", name: "Alboi", provinceCode: "VC", zoneSlug: "alboi", acceptingRiders: true, acceptingPartners: true, priorityRecruitment: false, coverage: "partial", coverageCheck: "coordinates_required" },
    ],
  }],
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

  it("distinguishes localities that share a code and keeps the canonical code for backend payloads", () => {
    const areas = mapRecruitmentAreasPayload(sharedCodePayload);
    if (!areas) throw new Error("Expected shared-code fixture to be valid");
    const byZone = (code: string, zoneSlug: string) => {
      const locality = areas.provinces[0].localities.find((candidate) => candidate.code === code && candidate.zoneSlug === zoneSlug);
      if (!locality) throw new Error(`Missing fixture locality ${zoneSlug}`);
      return getRecruitmentSelection(areas, "rider", "VC", recruitmentLocalitySelectionKey(locality));
    };

    const xativa = byZone("46145", "xativa");
    const bixquert = byZone("46145", "bixquert");
    const genoves = byZone("46132", "el-genoves");
    const alboi = byZone("46132", "alboi");
    expect(xativa?.locality.name).toBe("Xàtiva");
    expect(bixquert?.locality.name).toBe("Bixquert");
    expect(genoves?.locality.name).toBe("El Genovés");
    expect(alboi?.locality.name).toBe("Alboi");
    expect([xativa, bixquert, genoves, alboi].map((selection) => selection?.locality.code)).toEqual([
      "46145", "46145", "46132", "46132",
    ]);
    expect([xativa, bixquert, genoves, alboi].every((selection) => (
      selection && recruitmentLocalitySelectionKey(selection.locality) !== selection.locality.code
    ))).toBe(true);
    expect(getRecruitmentSelection(areas, "rider", "VC", "46145")).toBeNull();
    expect(getRecruitmentSelection(areas, "rider", "VC", "46132")).toBeNull();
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
    expect(recruitmentAreasUrl()).toBe("https://piki-api-37nr.onrender.com/api/v1/public/recruitment/areas");
  });
});
