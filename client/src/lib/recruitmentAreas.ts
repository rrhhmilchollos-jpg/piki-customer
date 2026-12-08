export const DEFAULT_PUBLIC_API_ORIGIN = "https://api.pikidelivery.com";
const RECRUITMENT_AREAS_PATH = "/api/v1/public/recruitment/areas";

export type RecruitmentTarget = "rider" | "partner";
export type RecruitmentCoverage = "partial" | "full" | "not_operational";
export type RecruitmentCoverageCheck = "coordinates_required" | "not_operational";
export type RecruitmentLocality = {
  code: string;
  name: string;
  municipalityName?: string;
  provinceCode: string;
  zoneSlug: string | null;
  acceptingRiders: boolean;
  acceptingPartners: boolean;
  priorityRecruitment: boolean;
  coverage: RecruitmentCoverage;
  coverageCheck: RecruitmentCoverageCheck;
  intakeMode: "operational_area" | "national_interest";
  aliases: string[];
};
export type RecruitmentProvince = { code: string; name: string; localities: RecruitmentLocality[] };
export type RecruitmentAreas = { provinces: RecruitmentProvince[] };
export type RecruitmentSelection = { province: RecruitmentProvince; locality: RecruitmentLocality };
type UnknownRecord = Record<string, unknown>;
type PublicFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function stringValue(value: unknown, maximum = 160): string | undefined {
  if (typeof value !== "string") return undefined;
  const normalized = value.trim();
  return normalized && normalized.length <= maximum ? normalized : undefined;
}
function booleanValue(value: unknown): boolean | undefined { return typeof value === "boolean" ? value : undefined; }
function municipalityKey(locality: Pick<RecruitmentLocality, "name" | "municipalityName">): string {
  return (locality.municipalityName || locality.name).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es-ES").replace(/[^a-z0-9]+/g, " ").trim();
}
function localityRank(locality: RecruitmentLocality): number {
  return (locality.intakeMode === "operational_area" ? 100 : 0) + (locality.coverage === "full" ? 20 : 0) + (locality.priorityRecruitment ? 2 : 0) + (locality.zoneSlug ? 1 : 0);
}
export function deduplicateRecruitmentLocalities(localities: RecruitmentLocality[]): RecruitmentLocality[] {
  const canonical = new Map<string, RecruitmentLocality>();
  for (const locality of localities) {
    // An operational municipality and its explicit national-interest intake are
    // different user intents: the latter must remain available without implying
    // a delivery zone. Dedupe records only within the same intake mode.
    const key = `${locality.provinceCode}:${municipalityKey(locality)}:${locality.intakeMode}`;
    const existing = canonical.get(key);
    if (!existing || localityRank(locality) > localityRank(existing)) canonical.set(key, locality);
  }
  return Array.from(canonical.values());
}

function mapLocality(value: unknown, provinceCode: string): RecruitmentLocality | null {
  if (!isRecord(value)) return null;
  const code = stringValue(value.code, 80);
  const name = stringValue(value.name, 160);
  const localityProvinceCode = stringValue(value.provinceCode, 80);
  const zoneSlug = value.zoneSlug === null ? null : stringValue(value.zoneSlug, 160);
  const acceptingRiders = booleanValue(value.acceptingRiders);
  const acceptingPartners = booleanValue(value.acceptingPartners);
  const priorityRecruitment = booleanValue(value.priorityRecruitment);
  const nationalInterest = value.intakeMode === "national_interest";
  if (!code || !name || localityProvinceCode !== provinceCode || acceptingRiders === undefined || acceptingPartners === undefined || priorityRecruitment === undefined) return null;
  let coverage: RecruitmentCoverage;
  let coverageCheck: RecruitmentCoverageCheck;
  if (nationalInterest) {
    // National contact intake never supplies a fictional zone or coverage.
    if (zoneSlug !== null || !/^\d{5}$/.test(code) || !/^\d{2}$/.test(provinceCode) || code.slice(0, 2) !== provinceCode || value.coverage !== "not_operational" || value.coverageCheck !== "not_operational" || priorityRecruitment) return null;
    coverage = "not_operational";
    coverageCheck = "not_operational";
  } else {
    if (!zoneSlug || (value.intakeMode !== undefined && value.intakeMode !== "operational_area") || (value.coverage !== "partial" && value.coverage !== "full") || value.coverageCheck !== "coordinates_required") return null;
    coverage = value.coverage;
    coverageCheck = "coordinates_required";
  }
  return {
    code, name, municipalityName: stringValue(value.municipalityName, 160), provinceCode, zoneSlug: zoneSlug ?? null, acceptingRiders, acceptingPartners, priorityRecruitment,
    coverage, coverageCheck, intakeMode: nationalInterest ? "national_interest" : "operational_area",
    aliases: Array.isArray(value.aliases) ? value.aliases.filter((alias): alias is string => typeof alias === "string" && alias.length > 0 && alias.length <= 160) : [],
  };
}
function mapProvince(value: unknown): RecruitmentProvince | null {
  if (!isRecord(value)) return null;
  const code = stringValue(value.code, 80);
  const name = stringValue(value.name, 160);
  if (!code || !name || !Array.isArray(value.localities)) return null;
  return { code, name, localities: value.localities.map((locality) => mapLocality(locality, code)).filter((locality): locality is RecruitmentLocality => locality !== null) };
}

/** The API must explicitly confirm intake; there is no invented local fallback. */
export function mapRecruitmentAreasPayload(payload: unknown): RecruitmentAreas | null {
  if (!isRecord(payload) || !Array.isArray(payload.provinces)) return null;
  return { provinces: payload.provinces.map(mapProvince).filter((province): province is RecruitmentProvince => province !== null).map((province) => ({ ...province, localities: deduplicateRecruitmentLocalities(province.localities) })) };
}
export function recruitmentAreasUrl(apiOrigin = DEFAULT_PUBLIC_API_ORIGIN): string { return `${apiOrigin.replace(/\/$/, "")}${RECRUITMENT_AREAS_PATH}`; }
export async function fetchRecruitmentAreas(request: PublicFetch = fetch, apiOrigin = import.meta.env.VITE_API_URL ?? DEFAULT_PUBLIC_API_ORIGIN, signal?: AbortSignal): Promise<RecruitmentAreas> {
  const controller = new AbortController();
  const abortFromCaller = () => controller.abort();
  signal?.addEventListener("abort", abortFromCaller, { once: true });
  if (signal?.aborted) controller.abort();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    let response: Awaited<ReturnType<PublicFetch>>;
    try { response = await request(recruitmentAreasUrl(apiOrigin), { headers: { Accept: "application/json" }, signal: controller.signal }); }
    catch { throw new Error("No hemos podido cargar las localidades de incorporación. Comprueba tu conexión y reinténtalo."); }
    if (!response.ok) throw new Error("No hemos podido cargar las localidades de incorporación. Reinténtalo en unos instantes.");
    let payload: unknown;
    try { payload = await response.json(); }
    catch { throw new Error("La respuesta de localidades de incorporación no es válida. Reinténtalo."); }
    if (controller.signal.aborted) throw new Error("La carga de localidades ha tardado demasiado. Reinténtalo.");
    const areas = mapRecruitmentAreasPayload(payload);
    if (!areas) throw new Error("La respuesta de localidades de incorporación no es válida. Reinténtalo.");
    return areas;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abortFromCaller);
  }
}
export function localityAcceptsTarget(locality: RecruitmentLocality, target: RecruitmentTarget): boolean { return target === "rider" ? locality.acceptingRiders : locality.acceptingPartners; }
export function recruitmentLocalitySelectionKey(locality: Pick<RecruitmentLocality, "code" | "zoneSlug">): string { return JSON.stringify([locality.code, locality.zoneSlug]); }
function parseRecruitmentLocalitySelectionKey(value: string): [string, string | null] | null {
  if (!value.startsWith("[")) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed) && parsed.length === 2 && typeof parsed[0] === "string" && parsed[0].length > 0 && (parsed[1] === null || (typeof parsed[1] === "string" && parsed[1].length > 0)) && JSON.stringify(parsed) === value) return [parsed[0], parsed[1]];
  } catch { /* Invalid compound identity never falls through to a bare code. */ }
  return null;
}
export function availableRecruitmentProvinces(areas: RecruitmentAreas, target: RecruitmentTarget): RecruitmentProvince[] { return areas.provinces.filter((province) => province.localities.some((locality) => localityAcceptsTarget(locality, target))); }
export function availableRecruitmentLocalities(areas: RecruitmentAreas, target: RecruitmentTarget, provinceCode: string): RecruitmentLocality[] { return deduplicateRecruitmentLocalities(areas.provinces.find((province) => province.code === provinceCode)?.localities.filter((locality) => localityAcceptsTarget(locality, target)) ?? []); }
export function getRecruitmentSelection(areas: RecruitmentAreas | null, target: RecruitmentTarget, provinceCode: string, localitySelectionKey: string): RecruitmentSelection | null {
  if (!areas || !provinceCode || !localitySelectionKey) return null;
  const province = areas.provinces.find((candidate) => candidate.code === provinceCode);
  if (!province) return null;
  const key = parseRecruitmentLocalitySelectionKey(localitySelectionKey);
  if (localitySelectionKey.startsWith("[") && !key) return null;
  const localities = deduplicateRecruitmentLocalities(province.localities);
  const matches = key ? localities.filter((candidate) => candidate.code === key[0] && candidate.zoneSlug === key[1]) : localities.filter((candidate) => candidate.code === localitySelectionKey);
  if (matches.length !== 1) return null;
  const locality = matches[0];
  return locality.provinceCode === provinceCode && localityAcceptsTarget(locality, target) ? { province, locality } : null;
}
export function recruitmentCoverageMessage(locality: RecruitmentLocality): string | null {
  if (locality.intakeMode === "national_interest") return "Solicitud de interés: este municipio no tiene una zona de reparto asignada en esta solicitud. La revisión no garantiza aceptación ni apertura de cobertura.";
  return locality.coverage === "partial" ? "Cobertura parcial: se verifica con la dirección antes de confirmar la cobertura." : null;
}
export function filterRecruitmentLocalities(localities: RecruitmentLocality[], query: string): RecruitmentLocality[] {
  const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es-ES").trim();
  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  return localities.filter((locality) => {
    const text = normalize([locality.code, locality.name, ...locality.aliases].join(" "));
    return tokens.every((token) => text.includes(token));
  });
}
