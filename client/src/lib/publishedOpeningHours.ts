import type { OpeningHourSlot, OpeningHoursDay, Restaurant } from "../../../server/catalog";
import { isRestaurantOrderable } from "@shared/catalogAvailability";
import { isPublishedDate, isPublishedInterval, isPublishedOverride, publishedClockMinutes } from "@shared/publishedHoursValidation";

export type PublishedOpeningInterval = { open: string; close: string; endsNextDay?: boolean };
export type PublishedHoursProfile = NonNullable<Restaurant["partnerProfile"]>;

const ENGLISH_WEEKDAYS: Record<string, string> = {
  monday: "lunes",
  tuesday: "martes",
  wednesday: "miércoles",
  thursday: "jueves",
  friday: "viernes",
  saturday: "sábado",
  sunday: "domingo",
};
const UTC_WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const normalize = (value: string) => value.toLocaleLowerCase("es-ES").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

type ZoneFormatters = { date: Intl.DateTimeFormat; wall?: Intl.DateTimeFormat };
const zoneFormatters = new Map<string, ZoneFormatters>();
function formattersForZone(timeZone: string): ZoneFormatters {
  const cached = zoneFormatters.get(timeZone);
  if (cached) return cached;
  // Construction validates the zone. Keep the cache bounded for arbitrary API input.
  const formatters: ZoneFormatters = { date: new Intl.DateTimeFormat("en-US", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }) };
  if (zoneFormatters.size >= 64) zoneFormatters.delete(zoneFormatters.keys().next().value!);
  zoneFormatters.set(timeZone, formatters);
  return formatters;
}

function timeZoneOf(profile?: PublishedHoursProfile): string | null {
  const value = typeof profile?.timeZone === "string" ? profile.timeZone.trim() : undefined;
  if (!value) return null;
  try {
    formattersForZone(value);
    return value;
  } catch {
    return null;
  }
}

function localDateParts(value: Date, timeZone: string) {
  const parts = formattersForZone(timeZone).date.formatToParts(value);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value || "";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
  };
}

function dateKeyAtOffset(today: ReturnType<typeof localDateParts>, offset: number) {
  const date = new Date(Date.UTC(today.year, today.month - 1, today.day + offset));
  return { date: date.toISOString().slice(0, 10), weekday: UTC_WEEKDAYS[date.getUTCDay()] };
}

function matchingKey<T>(record: Record<string, T> | undefined, weekday?: string): string | undefined {
  if (!record || !weekday) return undefined;
  const wanted = normalize(weekday);
  return Object.keys(record).find((key) => normalize(key) === wanted || normalize(ENGLISH_WEEKDAYS[key.toLowerCase()] || "") === wanted);
}

function parseClock(value: string) {
  const minutes = publishedClockMinutes(value);
  return minutes === null ? null : { hour: Math.floor(minutes / 60), minute: minutes % 60 };
}

function intervalFromLegacy(slot: OpeningHourSlot | undefined): PublishedOpeningInterval | null {
  if (!slot || slot.closed === true || !slot.open || !slot.close || !parseClock(slot.open) || !parseClock(slot.close)) return null;
  const open = parseClock(slot.open)!;
  const close = parseClock(slot.close)!;
  const openMinutes = open.hour * 60 + open.minute;
  const closeMinutes = close.hour * 60 + close.minute;
  return { open: slot.open, close: slot.close, endsNextDay: closeMinutes <= openMinutes };
}

function intervalsForDate(profile: PublishedHoursProfile | undefined, date: string, weekday: string | undefined) {
  if (!profile) return { explicit: false, intervals: [] as PublishedOpeningInterval[] };
  const overrides = profile.hourOverrides?.filter((entry) => entry.date <= date && (entry.endDate || entry.date) >= date) || [];
  if (overrides.length > 1) return { explicit: false, intervals: [] as PublishedOpeningInterval[] };
  const override = overrides[0];
  if (override) return { explicit: true, intervals: override.closed ? [] : override.intervals };

  const regularKey = matchingKey(profile.regularHours, weekday);
  if (regularKey) return { explicit: true, intervals: profile.regularHours?.[regularKey] || [] };

  const legacyKey = matchingKey(profile.openingHours, weekday);
  const day = legacyKey ? profile.openingHours?.[legacyKey] as OpeningHoursDay | undefined : undefined;
  if (!legacyKey || !day) return { explicit: false, intervals: [] as PublishedOpeningInterval[] };
  if (day.closed === true) return { explicit: true, intervals: [] as PublishedOpeningInterval[] };
  const slots = [day.morning, day.afternoon, day.evening].filter((slot, index, all) => slot && all.indexOf(slot) === index);
  const source = slots.length ? slots : [day];
  const intervals = source.map((slot) => intervalFromLegacy(slot)).filter((entry): entry is PublishedOpeningInterval => entry !== null && isPublishedInterval(entry));
  return { explicit: intervals.length > 0, intervals };
}

function reliableHours(profile?: PublishedHoursProfile): boolean {
  if (!profile || profile.hasInvalidOpeningHours) return false;
  if (profile.hourOverrides !== undefined && (!Array.isArray(profile.hourOverrides) || !profile.hourOverrides.every(isPublishedOverride))) return false;
  if (profile.regularHours !== undefined && (!profile.regularHours || typeof profile.regularHours !== "object" || Array.isArray(profile.regularHours) || Object.values(profile.regularHours).some((day) => !Array.isArray(day) || !day.every(isPublishedInterval)))) return false;
  return true;
}

function hasPublishedHours(profile?: PublishedHoursProfile): boolean {
  return Boolean(profile && (
    Object.keys(profile.regularHours || {}).length > 0
    || Object.keys(profile.openingHours || {}).length > 0
    || (profile.hourOverrides?.length || 0) > 0
  ));
}

// Intl cannot enumerate transitions. Hourly probes assume an offset regime
// lasts at least one hour; the IANA 2026e data has no such short regimes.
// Cache offsets for cards and slots rather than making thousands of synchronous
// Intl calls in a render. Candidate wall times are always verified exactly.
const zoneOffsets = new Map<string, number[]>();
function zonedDateTimeToIso(date: string, clock: string, timeZone: string): string | null {
  const minutes = publishedClockMinutes(clock);
  if (!isPublishedDate(date) || minutes === null) return null;
  const localMidnight = Date.parse(`${date}T00:00:00.000Z`);
  const wallClockUtc = localMidnight + minutes * 60_000;
  try {
    const formatters = formattersForZone(timeZone);
    const formatter = formatters.wall ||= new Intl.DateTimeFormat("en-GB", {
      timeZone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    });
    const wallParts = (timestamp: number) => {
      const parts = formatter.formatToParts(new Date(timestamp));
      const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value || "";
      return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}:${get("second")}Z`;
    };
    const key = `${timeZone}|${date}`;
    let offsets = zoneOffsets.get(key);
    if (!offsets) {
      const observed = new Set<number>();
      // Time-zone offsets are within 24 hours; cover the whole local date plus
      // that margin on both sides. Every observed offset is verified against
      // the exact wall time below, including the seconds of historical offsets.
      for (let sample = localMidnight - 86_400_000; sample <= localMidnight + 2 * 86_400_000; sample += 3_600_000) {
        const represented = Date.parse(wallParts(sample));
        if (!Number.isFinite(represented)) return null;
        observed.add(represented - sample);
      }
      offsets = Array.from(observed);
      if (zoneOffsets.size >= 96) zoneOffsets.delete(zoneOffsets.keys().next().value!);
      zoneOffsets.set(key, offsets);
    }
    const expected = `${date}T${clock}:00Z`;
    const matches = offsets.map((offset) => wallClockUtc - offset).filter((candidate) => wallParts(candidate) === expected);
    // Nonexistent wall times have no match; repeated wall times have two.
    return matches.length === 1 ? new Date(matches[0]).toISOString() : null;
  } catch {
    return null;
  }
}

function rangeLabel(interval: PublishedOpeningInterval) {
  return `${interval.open}–${interval.close}`;
}
const slotDateFormatter = new Intl.DateTimeFormat("es-ES", {
  timeZone: "UTC", weekday: "short", day: "numeric", month: "short",
});

export function publishedHoursLabel(restaurant: Restaurant, now = new Date()): string {
  const profile = restaurant.partnerProfile;
  if (!reliableHours(profile) || !hasPublishedHours(profile) || !Number.isFinite(now.getTime())) return "Horario no publicado";
  const timeZone = timeZoneOf(profile);
  if (!timeZone) return "Horario no publicado";
  const local = dateKeyAtOffset(localDateParts(now, timeZone), 0);
  const today = intervalsForDate(profile, local.date, local.weekday);
  if (!today.explicit) return "Horario no publicado";
  // A previous day's overnight interval can still be running today. This text
  // describes today's starts, not a potentially contradictory open/closed state.
  if (!today.intervals.length) return "Sin aperturas publicadas hoy";
  return `Horario hoy · ${today.intervals.map(rangeLabel).join(" · ")}`;
}

/** Weekly display uses the published recurring schedule, not today's open state or date exceptions. */
export function publishedWeeklyHoursLabel(restaurant: Restaurant): string | null {
  const profile = restaurant.partnerProfile;
  if (!profile || !reliableHours(profile) || !hasPublishedHours(profile) || !timeZoneOf(profile)) return null;
  const days = [
    ["lunes", "Lun"], ["martes", "Mar"],
    ["miércoles", "Mié"], ["jueves", "Jue"],
    ["viernes", "Vie"], ["sábado", "Sáb"], ["domingo", "Dom"],
  ] as const;
  const entries = days.flatMap(([weekday, label]) => {
    const regularKey = matchingKey(profile.regularHours, weekday);
    if (regularKey) {
      const intervals = profile.regularHours?.[regularKey] || [];
      return [`${label} ${intervals.length ? intervals.map(rangeLabel).join(" · ") : "Cerrado"}`];
    }
    const legacyKey = matchingKey(profile.openingHours, weekday);
    const day = legacyKey ? profile.openingHours?.[legacyKey] as OpeningHoursDay | undefined : undefined;
    if (!day) return [];
    if (day.closed) return [`${label} Cerrado`];
    const slots = [day.morning, day.afternoon, day.evening].filter((slot, index, all) => slot && all.indexOf(slot) === index);
    const source = slots.length ? slots : [day];
    const intervals = source.map(intervalFromLegacy).filter((entry): entry is PublishedOpeningInterval => entry !== null && isPublishedInterval(entry));
    return [`${label} ${intervals.length ? intervals.map(rangeLabel).join(" · ") : "Cerrado"}`];
  });
  return entries.length ? `Semana · ${entries.join(" | ")}` : null;
}

export function nextOpeningSlots(restaurant: Restaurant, now = new Date(), limit = 6) {
  const profile = restaurant.partnerProfile;
  if (!reliableHours(profile) || !hasPublishedHours(profile) || !Number.isFinite(now.getTime()) || limit <= 0) return [] as Array<{ value: string; label: string }>;
  const timeZone = timeZoneOf(profile);
  if (!timeZone) return [] as Array<{ value: string; label: string }>;
  const slots: Array<{ value: string; label: string }> = [];
  const today = localDateParts(now, timeZone);
  for (let offset = 0; offset < 15 && slots.length < limit; offset += 1) {
    const local = dateKeyAtOffset(today, offset);
    const { intervals } = intervalsForDate(profile, local.date, local.weekday);
    for (const interval of intervals) {
      const value = zonedDateTimeToIso(local.date, interval.open, timeZone);
      if (!value || new Date(value).getTime() <= now.getTime() + 30 * 60_000) continue;
      const endDate = interval.endsNextDay ? dateKeyAtOffset(today, offset + 1).date : local.date;
      // A next-day override supersedes the overnight part; do not advertise a
      // complete range whose end is no longer authoritative.
      if (interval.endsNextDay && profile?.hourOverrides?.some((entry) => entry.date <= endDate && (entry.endDate || entry.date) >= endDate)) continue;
      const end = zonedDateTimeToIso(endDate, interval.close, timeZone);
      if (!end || Date.parse(end) <= Date.parse(value)) continue;
      const dateLabel = slotDateFormatter.format(new Date(`${local.date}T12:00:00.000Z`));
      slots.push({ value, label: `${dateLabel} · ${rangeLabel(interval)}` });
      if (slots.length >= limit) break;
    }
  }
  return slots;
}

/**
 * Customer delivery reservations: offer concrete 30-minute delivery starts
 * inside published intervals, with the same lead time enforced by the API.
 * Values are ISO instants so DST transitions cannot shift the chosen time.
 */
export function nextDeliverySlots(restaurant: Restaurant, now = new Date(), limit = 12) {
  const profile = restaurant.partnerProfile;
  if (!reliableHours(profile) || !hasPublishedHours(profile) || !Number.isFinite(now.getTime()) || limit <= 0) return [] as Array<{ value: string; label: string }>;
  const timeZone = timeZoneOf(profile);
  if (!timeZone) return [] as Array<{ value: string; label: string }>;
  const slots: Array<{ value: string; label: string }> = [];
  const today = localDateParts(now, timeZone);
  const earliest = now.getTime() + 30 * 60_000;
  const step = 30 * 60_000;
  const labelFormatter = new Intl.DateTimeFormat("es-ES", {
    timeZone, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  for (let offset = 0; offset < 15 && slots.length < limit; offset += 1) {
    const local = dateKeyAtOffset(today, offset);
    const { intervals } = intervalsForDate(profile, local.date, local.weekday);
    for (const interval of intervals) {
      const startIso = zonedDateTimeToIso(local.date, interval.open, timeZone);
      if (!startIso) continue;
      const endDate = interval.endsNextDay ? dateKeyAtOffset(today, offset + 1).date : local.date;
      if (interval.endsNextDay && profile?.hourOverrides?.some((entry) => entry.date <= endDate && (entry.endDate || entry.date) >= endDate)) continue;
      const endIso = zonedDateTimeToIso(endDate, interval.close, timeZone);
      if (!endIso) continue;
      const start = Date.parse(startIso);
      const end = Date.parse(endIso);
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
      const first = start + Math.max(0, Math.ceil((earliest - start) / step)) * step;
      for (let candidate = first; candidate < end && slots.length < limit; candidate += step) {
        const value = new Date(candidate).toISOString();
        slots.push({ value, label: labelFormatter.format(new Date(candidate)) });
      }
      if (slots.length >= limit) break;
    }
  }
  return slots.sort((a, b) => Date.parse(a.value) - Date.parse(b.value)).slice(0, limit);
}

/**
 * A closing signal is deliberately stricter than a general schedule label:
 * it needs canonical positive availability, Madrid time and unambiguous,
 * complete regular/override intervals. Legacy or ambiguous hours are omitted.
 */
export function publishedClosingSoon(restaurant: Restaurant, now = new Date()): string | null {
  const profile = restaurant.partnerProfile;
  if (!profile || !reliableHours(profile) || profile.timeZone !== "Europe/Madrid" || restaurant.canOrder !== true || restaurant.isOpen !== true || restaurant.withinHours !== true || !isRestaurantOrderable(restaurant) || !Number.isFinite(now.getTime())) return null;
  const localToday = localDateParts(now, profile.timeZone);
  const today = dateKeyAtOffset(localToday, 0);
  const yesterday = dateKeyAtOffset(localToday, -1);
  const tomorrow = dateKeyAtOffset(localToday, 1);

  const intervals = (day: typeof today): PublishedOpeningInterval[] | null => {
    const overrides = (profile.hourOverrides || []).filter((entry) => entry.date <= day.date && (entry.endDate || entry.date) >= day.date);
    if (overrides.length > 1) return null;
    const override = overrides[0];
    const key = matchingKey(profile.regularHours, day.weekday);
    const values = override ? (override.closed ? [] : override.intervals) : key ? profile.regularHours?.[key] : undefined;
    if (!Array.isArray(values)) return null;
    for (const value of values) {
      if (!value || typeof value !== "object") return null;
      const open = parseClock(value.open);
      const close = parseClock(value.close);
      if (!open || !close) return null;
      const start = open.hour * 60 + open.minute;
      const end = close.hour * 60 + close.minute;
      if (start === end || (end < start && value.endsNextDay !== true) || (end > start && value.endsNextDay === true)) return null;
    }
    return values;
  };
  const todayIntervals = intervals(today);
  if (!todayIntervals) return null;
  const previousIntervals = intervals(yesterday);
  if (!previousIntervals) return null;
  const todayOverride = (profile.hourOverrides || []).some((entry) => entry.date <= today.date && (entry.endDate || entry.date) >= today.date);
  const tomorrowOverride = (profile.hourOverrides || []).some((entry) => entry.date <= tomorrow.date && (entry.endDate || entry.date) >= tomorrow.date);
  const tomorrowIntervals = intervals(tomorrow);
  if (todayIntervals.some((slot) => slot.endsNextDay) && (!tomorrowIntervals || tomorrowOverride)) return null;

  const toUnambiguousInstant = (date: string, clock: string): number | null => {
    const iso = zonedDateTimeToIso(date, clock, profile.timeZone!);
    return iso ? Date.parse(iso) : null;
  };

  const ranges: Array<{ start: number; end: number }> = [];
  for (const [day, slots] of [[today, todayIntervals], [yesterday, todayOverride ? [] : previousIntervals], [tomorrow, tomorrowIntervals || []]] as const) {
    for (const slot of slots) {
      const endDate = slot.endsNextDay ? new Date(Date.parse(`${day.date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10) : day.date;
      const start = toUnambiguousInstant(day.date, slot.open);
      const end = toUnambiguousInstant(endDate, slot.close);
      if (start === null || end === null || end <= start) return null;
      ranges.push({ start, end });
    }
  }
  const current = ranges.filter((range) => range.start <= now.getTime() && now.getTime() < range.end);
  if (current.length !== 1) return null;
  if (ranges.some((range) => range !== current[0] && range.start > now.getTime() && range.start <= current[0].end)) return null;
  const minutes = Math.ceil((current[0].end - now.getTime()) / 60_000);
  return minutes <= 60 ? `Cierra según horario en ${minutes} min` : null;
}
