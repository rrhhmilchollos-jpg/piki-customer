// Validation of published schedule data only; this does not determine whether
// the API permits ordering. Invalid input must never be converted into a claim.
export function isPublishedDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function publishedClockMinutes(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d{2}:\d{2}$/.test(value)) return null;
  const [hours, minutes] = value.split(":").map(Number);
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : null;
}

export function isPublishedInterval(value: unknown): value is { open: string; close: string; endsNextDay?: boolean } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const interval = value as Record<string, unknown>;
  const open = publishedClockMinutes(interval.open);
  const close = publishedClockMinutes(interval.close);
  if (open === null || close === null || open === close) return false;
  if (interval.endsNextDay !== undefined && typeof interval.endsNextDay !== "boolean") return false;
  return close < open ? interval.endsNextDay === true : interval.endsNextDay !== true;
}

export function isPublishedOverride(value: unknown): value is { date: string; endDate?: string; closed: boolean; intervals: Array<{ open: string; close: string; endsNextDay?: boolean }> } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const override = value as Record<string, unknown>;
  return isPublishedDate(override.date)
    && (override.endDate === undefined || (isPublishedDate(override.endDate) && override.endDate >= override.date))
    && typeof override.closed === "boolean"
    && Array.isArray(override.intervals)
    && override.intervals.every(isPublishedInterval);
}
