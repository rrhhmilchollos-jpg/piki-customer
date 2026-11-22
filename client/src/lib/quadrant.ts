export type QuadrantShift = { riderId: string; status: string };
export type CoverageZone = { slug: string; city?: string | null };
export type CoverageCityPreview = { city: string | null; mixed: boolean };

/** Derive the assigned city from selected zones, comparing trimmed names case-insensitively. */
export function deriveCoverageCity(zones: CoverageZone[], zoneSlugs: string[]): CoverageCityPreview {
  const selected = new Set(zoneSlugs);
  const cities = zones
    .filter((zone) => selected.has(zone.slug))
    .map((zone) => zone.city?.trim() ?? "")
    .filter(Boolean);
  const unique = new Map(cities.map((city) => [city.toLocaleLowerCase(), city]));
  return { city: unique.size === 1 ? cities[0] : null, mixed: unique.size > 1 };
}

/** Calendar date in the Madrid business timezone, independent of the browser timezone. */
export function madridCivilDate(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const value = (type: string) => parts.find((part) => part.type === type)?.value;
  return `${value("year")}-${value("month")}-${value("day")}`;
}

/** Visible riders without a planned or active shift for the selected date. */
export function ridersOnRest<T extends { id: string }>(riders: T[], shifts: QuadrantShift[]): T[] {
  const scheduledOrActive = new Set(
    shifts.filter((shift) => shift.status === "active" || shift.status === "planned").map((shift) => shift.riderId),
  );
  return riders.filter((rider) => !scheduledOrActive.has(rider.id));
}
