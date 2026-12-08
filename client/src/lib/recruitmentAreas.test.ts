import { describe, expect, it, vi } from "vitest";
import {
  availableRecruitmentLocalities,
  availableRecruitmentProvinces,
  deduplicateRecruitmentLocalities,
  fetchRecruitmentAreas,
  filterRecruitmentLocalities,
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
    expect(recruitmentAreasUrl()).toBe("https://api.pikidelivery.com/api/v1/public/recruitment/areas");
  });

  it("deduplicates six Canals records and keeps one valid rider selection", () => {
    const canals = Array.from({ length: 6 }, (_, index) => ({
      code: index === 5 ? "46081" : `4608${index + 1}`,
      name: "Canals", municipalityName: "Canals", provinceCode: "46",
      zoneSlug: index === 5 ? "canals" : `canals-postal-${index}`,
      acceptingRiders: true, acceptingPartners: true, priorityRecruitment: index === 5,
      coverage: index === 5 ? "full" as const : "partial" as const,
      coverageCheck: "coordinates_required" as const, intakeMode: "operational_area" as const, aliases: [],
    }));
    const areas = mapRecruitmentAreasPayload({ provinces: [{ code: "46", name: "Valencia/València", localities: canals }] });
    expect(areas).not.toBeNull();
    const localities = availableRecruitmentLocalities(areas!, "rider", "46");
    expect(deduplicateRecruitmentLocalities(localities)).toHaveLength(1);
    const selection = getRecruitmentSelection(areas, "rider", "46", recruitmentLocalitySelectionKey(localities[0]!));
    expect(selection?.locality.name).toBe("Canals");
    expect(selection?.locality.zoneSlug).toBe("canals");
  });
});

const nationalPayload = { provinces: [{ code: "28", name: "Madrid", localities: [{ code: "28079", name: "Madrid", provinceCode: "28", zoneSlug: null, acceptingRiders: true, acceptingPartners: true, priorityRecruitment: false, coverage: "not_operational", coverageCheck: "not_operational", intakeMode: "national_interest", aliases: [] }] }] };

describe("national recruitment is not coverage", () => {
  it("permits the canonical municipality for contact intake without sending a zone", () => {
    const areas = mapRecruitmentAreasPayload(nationalPayload);
    const locality = areas!.provinces[0].localities[0];
    expect(locality.zoneSlug).toBeNull();
    const selection = getRecruitmentSelection(areas, "rider", "28", recruitmentLocalitySelectionKey(locality));
    expect(selection?.locality.code).toBe("28079");
    expect(recruitmentCoverageMessage(locality)).toContain("Solicitud de interés");
    expect(availableRecruitmentProvinces(areas!, "partner").map((province) => province.code)).toEqual(["28"]);
  });
  it("rejects national entries claiming a fictional zone, active coverage or mismatched code", () => {
    for (const change of [{ zoneSlug: "fake" }, { coverage: "full" }, { priorityRecruitment: true }, { code: "46029" }]) {
      const payload = structuredClone(nationalPayload);
      Object.assign(payload.provinces[0].localities[0], change);
      expect(mapRecruitmentAreasPayload(payload)?.provinces[0].localities).toEqual([]);
    }
  });
  it("does not resolve a national municipality under another province or target", () => {
    const areas = mapRecruitmentAreasPayload(nationalPayload);
    expect(getRecruitmentSelection(areas, "partner", "46", '["28079",null]')).toBeNull();
    expect(getRecruitmentSelection(areas, "rider", "28", '["28079","invented"]')).toBeNull();
  });
});

describe("recruitment loading and search", () => {
  it("searches name and official code together without losing the selected municipality", () => {
    const areas = mapRecruitmentAreasPayload(nationalPayload)!;
    expect(filterRecruitmentLocalities(areas.provinces[0].localities, "madrid 28079").map((locality) => locality.code)).toEqual(["28079"]);
    expect(filterRecruitmentLocalities(areas.provinces[0].localities, "Algemesí")).toEqual([]);
  });
  it("aborts a stalled response after fifteen seconds and exposes a retryable error", async () => {
    vi.useFakeTimers();
    try {
      const request = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<never>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
      }));
      const promise = fetchRecruitmentAreas(request, "https://api.example.invalid");
      const assertion = expect(promise).rejects.toThrow("Comprueba tu conexión");
      await vi.advanceTimersByTimeAsync(15_000);
      await assertion;
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });
  it("propagates caller cancellation instead of applying an old response", async () => {
    const caller = new AbortController();
    const request = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<never>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
    }));
    const promise = fetchRecruitmentAreas(request, "https://api.example.invalid", caller.signal);
    const assertion = expect(promise).rejects.toThrow("Comprueba tu conexión");
    caller.abort();
    await assertion;
  });
});
