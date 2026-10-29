export const DEFAULT_PUBLIC_API_ORIGIN = "https://piki-api-37nr.onrender.com";
const RECRUITMENT_AREAS_PATH = "/api/v1/public/recruitment/areas";

export type RecruitmentTarget = "rider" | "partner";
export type RecruitmentCoverage = "partial" | "full";
export type RecruitmentCoverageCheck = "coordinates_required";

export type RecruitmentLocality = {
  code: string;
  name: string;
  provinceCode: string;
  zoneSlug: string;
  acceptingRiders: boolean;
  acceptingPartners: boolean;
  priorityRecruitment: boolean;
  coverage: RecruitmentCoverage;
  coverageCheck: RecruitmentCoverageCheck;
};

export type RecruitmentProvince = {
  code: string;
  name: string;
  localities: RecruitmentLocality[];
};

export type RecruitmentAreas = {
  provinces: RecruitmentProvince[];
};

export type RecruitmentSelection = {
  province: RecruitmentProvince;
  locality: RecruitmentLocality;
};

type UnknownRecord = Record<string, unknown>;
type PublicFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<{
  ok: boolean;
  json(): Promise<unknown>;
}>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown, maximum = 160): string | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim();
  return normalized && normalized.length <= maximum ? normalized : undefined;
}

function booleanValue(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

function mapLocality(value: unknown, provinceCode: string): RecruitmentLocality | null {
  if (!isRecord(value)) return null;
  const code = stringValue(value.code, 80);
  const name = stringValue(value.name, 160);
  const localityProvinceCode = stringValue(value.provinceCode, 80);
  const zoneSlug = stringValue(value.zoneSlug, 160);
  const acceptingRiders = booleanValue(value.acceptingRiders);
  const acceptingPartners = booleanValue(value.acceptingPartners);
  const priorityRecruitment = booleanValue(value.priorityRecruitment);
  const coverage = value.coverage === "partial" || value.coverage === "full" ? value.coverage : undefined;
  const coverageCheck = value.coverageCheck === "coordinates_required" ? value.coverageCheck : undefined;

  // Never reinterpret a locality under a different province. A malformed
  // response must not create a selectable fictional area in the form.
  if (
    !code || !name || !localityProvinceCode || localityProvinceCode !== provinceCode || !zoneSlug ||
    acceptingRiders === undefined || acceptingPartners === undefined || priorityRecruitment === undefined ||
    !coverage || !coverageCheck
  ) return null;

  return {
    code,
    name,
    provinceCode: localityProvinceCode,
    zoneSlug,
    acceptingRiders,
    acceptingPartners,
    priorityRecruitment,
    coverage,
    coverageCheck,
  };
}

function mapProvince(value: unknown): RecruitmentProvince | null {
  if (!isRecord(value)) return null;
  const code = stringValue(value.code, 80);
  const name = stringValue(value.name, 160);
  if (!code || !name || !Array.isArray(value.localities)) return null;

  return {
    code,
    name,
    localities: value.localities
      .map((locality) => mapLocality(locality, code))
      .filter((locality): locality is RecruitmentLocality => locality !== null),
  };
}

/** Parses the documented public recruitment payload without supplying any local fallback. */
export function mapRecruitmentAreasPayload(payload: unknown): RecruitmentAreas | null {
  if (!isRecord(payload) || !Array.isArray(payload.provinces)) return null;
  return {
    provinces: payload.provinces
      .map(mapProvince)
      .filter((province): province is RecruitmentProvince => province !== null),
  };
}

export function recruitmentAreasUrl(apiOrigin = DEFAULT_PUBLIC_API_ORIGIN): string {
  return `${apiOrigin.replace(/\/$/, "")}${RECRUITMENT_AREAS_PATH}`;
}

export async function fetchRecruitmentAreas(
  request: PublicFetch = fetch,
  apiOrigin = import.meta.env.VITE_API_URL ?? DEFAULT_PUBLIC_API_ORIGIN,
  signal?: AbortSignal,
): Promise<RecruitmentAreas> {
  let response: Awaited<ReturnType<PublicFetch>>;
  try {
    response = await request(recruitmentAreasUrl(apiOrigin), {
      headers: { Accept: "application/json" },
      signal,
    });
  } catch {
    throw new Error("No hemos podido cargar las zonas de incorporación. Comprueba tu conexión y reinténtalo.");
  }

  if (!response.ok) {
    throw new Error("No hemos podido cargar las zonas de incorporación. Reinténtalo en unos instantes.");
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("La respuesta de zonas de incorporación no es válida. Reinténtalo.");
  }

  const areas = mapRecruitmentAreasPayload(payload);
  if (!areas) {
    throw new Error("La respuesta de zonas de incorporación no es válida. Reinténtalo.");
  }
  return areas;
}

export function localityAcceptsTarget(locality: RecruitmentLocality, target: RecruitmentTarget): boolean {
  return target === "rider" ? locality.acceptingRiders : locality.acceptingPartners;
}

/** Stable selector value that distinguishes localities sharing an administrative code. */
export function recruitmentLocalitySelectionKey(
  locality: Pick<RecruitmentLocality, "code" | "zoneSlug">,
): string {
  return JSON.stringify([locality.code, locality.zoneSlug]);
}

function parseRecruitmentLocalitySelectionKey(value: string): [string, string] | null {
  if (!value.startsWith("[")) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (
      Array.isArray(parsed) && parsed.length === 2 &&
      typeof parsed[0] === "string" && parsed[0].length > 0 &&
      typeof parsed[1] === "string" && parsed[1].length > 0 &&
      JSON.stringify(parsed) === value
    ) return [parsed[0], parsed[1]];
  } catch {
    // A malformed compound selector must not fall through to bare-code lookup.
  }
  return null;
}

/** Lists only API-confirmed provinces with a locality accepting this kind of request. */
export function availableRecruitmentProvinces(areas: RecruitmentAreas, target: RecruitmentTarget): RecruitmentProvince[] {
  return areas.provinces.filter((province) => province.localities.some((locality) => localityAcceptsTarget(locality, target)));
}

export function availableRecruitmentLocalities(
  areas: RecruitmentAreas,
  target: RecruitmentTarget,
  provinceCode: string,
): RecruitmentLocality[] {
  return areas.provinces
    .find((province) => province.code === provinceCode)
    ?.localities.filter((locality) => localityAcceptsTarget(locality, target)) ?? [];
}

/**
 * Resolves a form selection only when province, locality and recruitment mode
 * agree with the current API payload. This is also the gate used before lead submission.
 */
export function getRecruitmentSelection(
  areas: RecruitmentAreas | null,
  target: RecruitmentTarget,
  provinceCode: string,
  localitySelectionKey: string,
): RecruitmentSelection | null {
  if (!areas || !provinceCode || !localitySelectionKey) return null;
  const province = areas.provinces.find((candidate) => candidate.code === provinceCode);
  if (!province) return null;

  const compositeKey = parseRecruitmentLocalitySelectionKey(localitySelectionKey);
  if (localitySelectionKey.startsWith("[") && !compositeKey) return null;
  const matches = compositeKey
    ? province.localities.filter((candidate) => (
      candidate.code === compositeKey[0] && candidate.zoneSlug === compositeKey[1]
    ))
    : province.localities.filter((candidate) => candidate.code === localitySelectionKey);
  if (matches.length !== 1) return null;

  const locality = matches[0];
  return locality.provinceCode === provinceCode && localityAcceptsTarget(locality, target)
    ? { province, locality }
    : null;
}

export function recruitmentCoverageMessage(locality: RecruitmentLocality): string | null {
  return locality.coverage === "partial"
    ? "Cobertura parcial: se verifica con la dirección antes de confirmar la cobertura."
    : null;
}
