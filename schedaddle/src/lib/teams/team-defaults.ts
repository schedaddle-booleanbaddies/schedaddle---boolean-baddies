import { DateTime } from "luxon";

/**
 * PB-24: a team's defaults, set once on Settings and used by everything new
 * made in that team (migration 021).
 *
 *   timeZone             every poll and shift is entered and shown in it
 *   weekStart            ISO weekday, 1 = Monday … 7 = Sunday: where the
 *                        schedule's weeks and Create Poll's weeks begin
 *   defaultShiftMinutes  how long a new shift is unless changed
 *
 * Pure helpers, so Settings, the schedule and Create Poll agree, and the
 * rules can be tested. The database checks the same rules again.
 */

export type WeekStart = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type TeamDefaults = {
  timeZone: string;
  weekStart: WeekStart;
  defaultShiftMinutes: number;
};

/** What a new team gets (021), and what's used when defaults can't be loaded. */
export const FALLBACK_DEFAULTS: TeamDefaults = {
  timeZone: "America/Los_Angeles",
  weekStart: 1,
  defaultShiftMinutes: 480,
};

export const WEEK_START_OPTIONS: { value: WeekStart; label: string }[] = [
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
  { value: 7, label: "Sunday" },
];

export const MIN_SHIFT_MINUTES = 30;
export const MAX_SHIFT_MINUTES = 720;

/** 30 minutes to 12 hours in half hours, as the database allows. */
export const SHIFT_LENGTH_OPTIONS: { value: number; label: string }[] = Array.from(
  { length: (MAX_SHIFT_MINUTES - MIN_SHIFT_MINUTES) / 30 + 1 },
  (_, index) => {
    const minutes = MIN_SHIFT_MINUTES + index * 30;
    return { value: minutes, label: shiftLengthLabel(minutes) };
  }
);

/** 480 → "8 hours", 90 → "1.5 hours", 30 → "30 minutes". */
export function shiftLengthLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} minutes`;
  const hours = minutes / 60;
  return `${hours} ${hours === 1 ? "hour" : "hours"}`;
}

export function isWeekStart(value: unknown): value is WeekStart {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 7;
}

export function isValidTimeZone(zone: string): boolean {
  return DateTime.local().setZone(zone).isValid;
}

/** What's wrong with these defaults, in words, or null if they can be saved. */
export function teamDefaultsProblem(defaults: TeamDefaults): string | null {
  if (!isValidTimeZone(defaults.timeZone)) return "Choose a time zone from the list.";
  if (!isWeekStart(defaults.weekStart)) return "Choose the day your week starts on.";
  const { defaultShiftMinutes: minutes } = defaults;
  if (!Number.isInteger(minutes) || minutes < MIN_SHIFT_MINUTES || minutes > MAX_SHIFT_MINUTES || minutes % 30 !== 0) {
    return "Choose a shift length between 30 minutes and 12 hours.";
  }
  return null;
}

/** "Pacific Time - Los Angeles", the Figma's style for a zone. */
export function timeZoneLabel(zone: string): string {
  const city = zone.split("/").pop()?.replace(/_/g, " ") ?? zone;
  try {
    const generic = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longGeneric" })
      .formatToParts(new Date())
      .find((part) => part.type === "timeZoneName")?.value;
    return generic && generic !== zone ? `${generic} - ${city}` : zone;
  } catch {
    return zone;
  }
}

/**
 * Zones for the Time Zone select, labelled and sorted. Always includes
 * `current`, so a team's saved zone shows even if the runtime doesn't list it.
 */
export function timeZoneOptions(current: string): { value: string; label: string }[] {
  const supported =
    typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [current];
  const zones = new Set([...supported, current]);
  return [...zones]
    .map((zone) => ({ value: zone, label: timeZoneLabel(zone) }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/** Midnight, in `day`'s zone, on the most recent `weekStart` day on or before `day`. */
export function startOfTeamWeek(day: DateTime, weekStart: WeekStart): DateTime {
  const back = (day.weekday - weekStart + 7) % 7;
  return day.minus({ days: back }).startOf("day");
}

/** "HH:mm" plus a number of minutes, as a time input expects, wrapping past midnight. */
export function addMinutesToClock(clock: string, minutes: number): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(clock);
  if (!match) return clock;
  const total = (Number(match[1]) * 60 + Number(match[2]) + minutes) % (24 * 60);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

type DefaultsRow = {
  time_zone: string;
  week_start: number;
  default_shift_minutes: number;
  can_edit?: boolean;
  team_name?: string;
};

/** Rows from 021's functions, falling back field by field so a bad value can't break a page. */
export function defaultsFromRow(row: DefaultsRow | null | undefined): TeamDefaults {
  if (!row) return FALLBACK_DEFAULTS;
  return {
    timeZone: typeof row.time_zone === "string" && isValidTimeZone(row.time_zone) ? row.time_zone : FALLBACK_DEFAULTS.timeZone,
    weekStart: isWeekStart(row.week_start) ? row.week_start : FALLBACK_DEFAULTS.weekStart,
    defaultShiftMinutes:
      Number.isInteger(row.default_shift_minutes) && row.default_shift_minutes >= MIN_SHIFT_MINUTES
        ? row.default_shift_minutes
        : FALLBACK_DEFAULTS.defaultShiftMinutes,
  };
}
