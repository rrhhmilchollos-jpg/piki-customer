import { loadOfficialMunicipalities, resolveMunicipality } from "./municipalities";
import type { RecruitmentAreas } from "./recruitmentAreas";

const onboardingMunicipalities = new Set(["46145", "46081", "46029"]); // Xàtiva, Canals, Algemesí (INE).

/** Scope only /repartidores; never add fallback localities or invent a zone slug. */
export async function filterRiderOnboardingAreas(areas: RecruitmentAreas): Promise<RecruitmentAreas> {
  const municipalities = await loadOfficialMunicipalities();
  return {
    provinces: areas.provinces.map(province => ({
      ...province,
      localities: province.localities.flatMap(locality => {
        const municipality = resolveMunicipality(municipalities, locality.name, province.code);
        if (!municipality?.code || !onboardingMunicipalities.has(municipality.code) || locality.code !== municipality.code || locality.provinceCode !== province.code || !locality.acceptingRiders || locality.intakeMode !== "operational_area" || !locality.zoneSlug) return [];
        return [{ ...locality, name: municipality.name }];
      }),
    })).filter(province => province.localities.length > 0),
  };
}
