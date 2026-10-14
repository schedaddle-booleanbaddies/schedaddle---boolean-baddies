import type { DateTime } from "luxon";
import type { TimeRange } from "../scheduling/shift-conflicts";

/**
 * PB-02: a member's availability, saved once as a weekly pattern.
 *
 * A pattern is a list of windows, each a weekday plus minutes after local
 * midnight in the team's time zone. It is the shape stored by migration 006
 * and the shape any availability input should produce — the interim form on
 * /availability/edit today, the PB-10 grid and PB-11 manual entry later.
 *
 * expandWindows turns a pattern into real instants for a given stretch of
 * days, which is how polls (PB-04) and the shift schedule (PB-05) reuse it.
 */

export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type WeeklyWindow = {
  /** ISO weekday: 1 = Monday … 7 = Sunday. */
  weekday: Weekday;
  /** Minutes after local midnight, 0–1439. */
  startMinute: number;
  /** Minutes after local midnight, up to 1440 (midnight at the end of the day). */
  endMinute: number;
};

/** A window as migration 006 stores and returns it. */
export type WindowRow = { weekday: number; start_minute: number; end_minute: number };

export const MINUTES_PER_DAY = 24 * 60;

/** Same cap as save_my_availability. */
export const MAX_WINDOWS = 50;

export const WEEKDAYS: { value: Weekday; short: string; long: string }[] = [
  { value: 1, short: "Mon", long: "Monday" },
  { value: 2, short: "Tue", long: "Tuesday" },
  { value: 3, short: "Wed", long: "Wednesday" },
  { value: 4, short: "Thu", long: "Thursday" },
  { value: 5, short: "Fri", long: "Friday" },
  { value: 6, short: "Sat", long: "Saturday" },
  { value: 7, short: "Sun", long: "Sunday" },
];

function isWeekday(value: unknown): value is Weekday {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 7;
}

function dayName(weekday: Weekday): string {
  return WEEKDAYS[weekday - 1].long;
}

/** "09:30" → 570, "24:00" → 1440. Null for anything else. */
export function parseClock(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (minutes > 59 || hours > 24 || (hours === 24 && minutes > 0)) return null;
  return hours * 60 + minutes;
}

/** 570 → "09:30". The value a time input expects; 1440 shows as "00:00". */
export function toClock(minutes: number): string {
  const wrapped = minutes % MINUTES_PER_DAY;
  const hours = Math.floor(wrapped / 60);
  return `${String(hours).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
}

/** 570 → "9:30 AM", 1440 → "12:00 AM". */
export function formatMinute(minutes: number): string {
  const wrapped = minutes % MINUTES_PER_DAY;
  const hours = Math.floor(wrapped / 60);
  const suffix = hours < 12 ? "AM" : "PM";
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour12}:${String(wrapped % 60).padStart(2, "0")} ${suffix}`;
}

export function formatWindow(window: WeeklyWindow): string {
  return `${formatMinute(window.startMinute)} – ${formatMinute(window.endMinute)}`;
}

/**
 * A window from a pair of time inputs. A time input can't say 24:00, so an
 * end of 00:00 means midnight at the end of the day. Null if either is blank
 * or malformed; whether the window makes sense is validateWindows' job.
 */
export function windowFromInputs(weekday: Weekday, start: string, end: string): WeeklyWindow | null {
  const startMinute = parseClock(start);
  const endMinute = parseClock(end);
  if (startMinute === null || endMinute === null) return null;
  return { weekday, startMinute, endMinute: endMinute === 0 ? MINUTES_PER_DAY : endMinute };
}

export function sortWindows(windows: WeeklyWindow[]): WeeklyWindow[] {
  return [...windows].sort((a, b) => a.weekday - b.weekday || a.startMinute - b.startMinute);
}

/**
 * What's wrong with a pattern, in words, or null if it can be saved. The
 * database runs the same checks (migration 006); these are here so the form
 * can explain the problem before anything is sent.
 */
export function validateWindows(windows: WeeklyWindow[]): string | null {
  if (windows.length > MAX_WINDOWS) {
    return `You can save up to ${MAX_WINDOWS} time blocks.`;
  }

  for (const window of windows) {
    const { weekday, startMinute, endMinute } = window;
    if (
      !isWeekday(weekday) ||
      !Number.isInteger(startMinute) ||
      !Number.isInteger(endMinute) ||
      startMinute < 0 ||
      startMinute >= MINUTES_PER_DAY ||
      endMinute > MINUTES_PER_DAY
    ) {
      return "One of the time blocks isn't a valid time.";
    }
    if (endMinute <= startMinute) {
      return `${dayName(weekday)}: ${formatMinute(startMinute)} to ${formatMinute(endMinute)} ends before it starts.`;
    }
  }

  const sorted = sortWindows(windows);
  for (let i = 1; i < sorted.length; i++) {
    const previous = sorted[i - 1];
    const current = sorted[i];
    if (previous.weekday === current.weekday && current.startMinute < previous.endMinute) {
      return `${dayName(current.weekday)}: ${formatWindow(previous)} and ${formatWindow(current)} overlap.`;
    }
  }

  return null;
}

export function totalMinutes(windows: WeeklyWindow[]): number {
  return windows.reduce((sum, window) => sum + (window.endMinute - window.startMinute), 0);
}

/** 1410 → "23.5". Whole hours have no decimal. */
export function formatHours(minutes: number): string {
  return String(Number((minutes / 60).toFixed(2)));
}

/**
 * "Mon–Sat", "Tue, Thu, Sat", "Mon–Wed, Fri". Three or more days in a row
 * collapse to a range.
 */
export function describeDays(weekdays: Weekday[]): string {
  const days = [...new Set(weekdays)].sort((a, b) => a - b);
  const runs: Weekday[][] = [];
  for (const day of days) {
    const run = runs[runs.length - 1];
    if (run && day === run[run.length - 1] + 1) run.push(day);
    else runs.push([day]);
  }
  return runs
    .flatMap((run) =>
      run.length >= 3
        ? [`${WEEKDAYS[run[0] - 1].short}–${WEEKDAYS[run[run.length - 1] - 1].short}`]
        : run.map((day) => WEEKDAYS[day - 1].short),
    )
    .join(", ");
}

const PARTS_OF_DAY = [
  { name: "mornings", from: 0, to: 12 * 60 },
  { name: "afternoons", from: 12 * 60, to: 17 * 60 },
  { name: "evenings", from: 17 * 60, to: MINUTES_PER_DAY },
] as const;

/** Where most of the time falls, if one part of the day has at least 60% of it. */
export function mainPartOfDay(windows: WeeklyWindow[]): (typeof PARTS_OF_DAY)[number]["name"] | null {
  const total = totalMinutes(windows);
  if (total === 0) return null;
  for (const part of PARTS_OF_DAY) {
    const inPart = windows.reduce(
      (sum, window) =>
        sum + Math.max(0, Math.min(window.endMinute, part.to) - Math.max(window.startMinute, part.from)),
      0,
    );
    if (inPart / total >= 0.6) return part.name;
  }
  return null;
}

/** One line for the Availability Overview, e.g. "Mon–Sat, mostly mornings". */
export function summarize(windows: WeeklyWindow[]): string {
  if (windows.length === 0) return "No availability saved yet";
  const days = describeDays(windows.map((window) => window.weekday));
  const part = mainPartOfDay(windows);
  return part ? `${days}, mostly ${part}` : `${days}, mixed hours`;
}

/** Rows from migration 006 into windows, dropping anything malformed. */
export function windowsFromRows(rows: WindowRow[] | null | undefined): WeeklyWindow[] {
  return sortWindows(
    (rows ?? [])
      .filter((row) => isWeekday(row.weekday))
      .map((row) => ({
        weekday: row.weekday as Weekday,
        startMinute: row.start_minute,
        endMinute: row.end_minute,
      })),
  );
}

export function windowsToRows(windows: WeeklyWindow[]): WindowRow[] {
  return sortWindows(windows).map((window) => ({
    weekday: window.weekday,
    start_minute: window.startMinute,
    end_minute: window.endMinute,
  }));
}

/** A minute of a local day as a time. Set, not added, so DST days keep wall-clock times. */
function atMinute(day: DateTime, minute: number): DateTime {
  if (minute >= MINUTES_PER_DAY) return day.plus({ days: 1 }).startOf("day");
  return day.set({ hour: Math.floor(minute / 60), minute: minute % 60, second: 0, millisecond: 0 });
}

/**
 * The pattern as real time ranges over `dayCount` days starting at
 * `firstDay`, which should be in the team's time zone. For a week, pass its
 * Monday; widen it for checks that need the days either side.
 */
export function expandWindows(windows: WeeklyWindow[], firstDay: DateTime, dayCount = 7): TimeRange[] {
  const ranges: TimeRange[] = [];
  for (let offset = 0; offset < dayCount; offset++) {
    const day = firstDay.plus({ days: offset }).startOf("day");
    for (const window of windows) {
      if (window.weekday !== day.weekday) continue;
      ranges.push({
        start: atMinute(day, window.startMinute).toJSDate(),
        end: atMinute(day, window.endMinute).toJSDate(),
      });
    }
  }
  return ranges.sort((a, b) => a.start.getTime() - b.start.getTime());
}
