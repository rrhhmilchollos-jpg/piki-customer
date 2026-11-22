import type { OpeningHourSlot, OpeningHoursDay, Restaurant } from "../../../server/catalog";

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
const normalize = (value: string) => value.toLocaleLowerCase("es-ES").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

function timeZoneOf(profile?: PublishedHoursProfile): string | null {
  const value = profile?.timeZone?.trim();
  if (!value) return null;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format(new Date(0));
    return value;
  } catch {
    return null;
  }
}

function localDateParts(value: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "long",
  }).formatToParts(value);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value || "";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    weekday: ENGLISH_WEEKDAYS[get("weekday").toLowerCase()],
  };
}

function dateKeyAtOffset(now: Date, offset: number, timeZone: string) {
  const today = localDateParts(now, timeZone);
  const date = new Date(Date.UTC(today.year, today.month - 1, today.day + offset));
  const weekdayEnglish = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long" }).format(date).toLowerCase();
  return { date: date.toISOString().slice(0, 10), weekday: ENGLISH_WEEKDAYS[weekdayEnglish] };
}

function matchingKey<T>(record: Record<string, T> | undefined, weekday?: string): string | undefined {
  if (!record || !weekday) return undefined;
  const wanted = normalize(weekday);
  return Object.keys(record).find((key) => normalize(key) === wanted || normalize(ENGLISH_WEEKDAYS[key.toLowerCase()] || "") === wanted);
}

function parseClock(value: string) {
  const match = value.match(/^(\d{2}):(\d{2})$/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return { hour, minute };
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
  const override = profile.hourOverrides?.find((entry) => entry.date <= date && (entry.endDate || entry.date) >= date);
  if (override) return { explicit: true, intervals: override.closed ? [] : override.intervals.filter((entry) => parseClock(entry.open) && parseClock(entry.close)) };

  const regularKey = matchingKey(profile.regularHours, weekday);
  if (regularKey) return { explicit: true, intervals: (profile.regularHours?.[regularKey] || []).filter((entry) => parseClock(entry.open) && parseClock(entry.close)) };

  const legacyKey = matchingKey(profile.openingHours, weekday);
  const day = legacyKey ? profile.openingHours?.[legacyKey] as OpeningHoursDay | undefined : undefined;
  if (!legacyKey || !day) return { explicit: false, intervals: [] as PublishedOpeningInterval[] };
  if (day.closed === true) return { explicit: true, intervals: [] as PublishedOpeningInterval[] };
  const slots = [day.morning, day.afternoon, day.evening].filter((slot, index, all) => slot && all.indexOf(slot) === index);
  const source = slots.length ? slots : [day];
  const intervals = source.map((slot) => intervalFromLegacy(slot)).filter((entry): entry is PublishedOpeningInterval => entry !== null);
  return { explicit: intervals.length > 0, intervals };
}

function hasPublishedHours(profile?: PublishedHoursProfile): boolean {
  return Boolean(profile && (
    Object.keys(profile.regularHours || {}).length > 0
    || Object.keys(profile.openingHours || {}).length > 0
    || (profile.hourOverrides?.length || 0) > 0
  ));
}

function zonedDateTimeToIso(date: string, clock: string, timeZone: string): string | null {
  const time = parseClock(clock);
  if (!time) return null;
  const [year, month, day] = date.split("-").map(Number);
  const wallClockUtc = Date.UTC(year, month - 1, day, time.hour, time.minute);
  let guess = new Date(wallClockUtc);
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(guess);
    const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value || 0);
    const representedAsUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
    const next = new Date(wallClockUtc - (representedAsUtc - guess.getTime()));
    if (next.getTime() === guess.getTime()) break;
    guess = next;
  }
  return Number.isFinite(guess.getTime()) ? guess.toISOString() : null;
}

function rangeLabel(interval: PublishedOpeningInterval) {
  return `${interval.open}–${interval.close}`;
}

export function publishedHoursLabel(restaurant: Restaurant, now = new Date()): string {
  const profile = restaurant.partnerProfile;
  if (!hasPublishedHours(profile)) return "Horario no publicado";
  const timeZone = timeZoneOf(profile);
  if (!timeZone) return "Horario no publicado";
  const local = dateKeyAtOffset(now, 0, timeZone);
  const today = intervalsForDate(profile, local.date, local.weekday);
  if (!today.explicit) return "Horario no publicado";
  if (!today.intervals.length) return "Cerrado hoy";
  return `Horario hoy · ${today.intervals.map(rangeLabel).join(" · ")}`;
}

export function nextOpeningSlots(restaurant: Restaurant, now = new Date(), limit = 6) {
  const profile = restaurant.partnerProfile;
  if (!hasPublishedHours(profile)) return [] as Array<{ value: string; label: string }>;
  const timeZone = timeZoneOf(profile);
  if (!timeZone) return [] as Array<{ value: string; label: string }>;
  const slots: Array<{ value: string; label: string }> = [];
  for (let offset = 0; offset < 15 && slots.length < limit; offset += 1) {
    const local = dateKeyAtOffset(now, offset, timeZone);
    const { intervals } = intervalsForDate(profile, local.date, local.weekday);
    for (const interval of intervals) {
      const value = zonedDateTimeToIso(local.date, interval.open, timeZone);
      if (!value || new Date(value).getTime() <= now.getTime() + 30 * 60_000) continue;
      const dateLabel = new Date(`${local.date}T12:00:00.000Z`).toLocaleDateString("es-ES", {
        timeZone: "UTC",
        weekday: "short",
        day: "numeric",
        month: "short",
      });
      slots.push({ value, label: `${dateLabel} · ${rangeLabel(interval)}` });
      if (slots.length >= limit) break;
    }
  }
  return slots;
}
