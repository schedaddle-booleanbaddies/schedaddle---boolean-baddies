import { DateTime } from "luxon";
import type { TimeRange } from "../scheduling/shift-conflicts";
import { MINUTES_PER_DAY, expandWindows, formatMinute, parseClock, type WeeklyWindow } from "../availability/weekly";
import { startOfTeamWeek, type WeekStart } from "../teams/team-defaults";

/**
 * PB-04: availability polls.
 *
 * A poll asks about a run of days, between an earliest and a latest time
 * each day, in the team's time zone. These helpers keep answers inside
 * those bounds and fill an answer in from someone's saved PB-02 hours.
 * Migration 007 applies the same rules on the server.
 */

export type PollBounds = {
  /** ISO date of the first day asked about. */
  startDate: string;
  /** ISO date of the last day asked about, inclusive. */
  endDate: string;
  earliestMinute: number;
  latestMinute: number;
  timeZone: string;
};

/** Same cap as submit_poll_response. */
export const MAX_POLL_RANGES = 50;

/** Every day the poll covers, at midnight in the team's zone. */
export function pollDays(bounds: PollBounds): DateTime[] {
  const first = DateTime.fromISO(bounds.startDate, { zone: bounds.timeZone }).startOf("day");
  const last = DateTime.fromISO(bounds.endDate, { zone: bounds.timeZone }).startOf("day");
  if (!first.isValid || !last.isValid) return [];
  const days: DateTime[] = [];
  for (let day = first; day <= last && days.length < 31; day = day.plus({ days: 1 })) days.push(day);
  return days;
}

function atMinute(day: DateTime, minute: number): DateTime {
  if (minute >= MINUTES_PER_DAY) return day.plus({ days: 1 }).startOf("day");
  return day.set({ hour: Math.floor(minute / 60), minute: minute % 60, second: 0, millisecond: 0 });
}

/** The poll's earliest and latest time on one of its days. */
function hoursOn(day: DateTime, bounds: PollBounds): TimeRange {
  return { start: atMinute(day, bounds.earliestMinute).toJSDate(), end: atMinute(day, bounds.latestMinute).toJSDate() };
}

/**
 * A range from a day plus two time inputs, in the team's zone. An end of
 * 00:00 means midnight at the end of the day. Null if anything is blank.
 */
export function rangeFromInputs(date: string, start: string, end: string, zone: string): TimeRange | null {
  const day = DateTime.fromISO(date, { zone }).startOf("day");
  const startMinute = parseClock(start);
  const endMinute = parseClock(end);
  if (!day.isValid || startMinute === null || endMinute === null) return null;
  return {
    start: atMinute(day, startMinute).toJSDate(),
    end: atMinute(day, endMinute === 0 ? MINUTES_PER_DAY : endMinute).toJSDate(),
  };
}

/** What's wrong with an answer, in words, or null if it can be sent. */
export function validatePollRanges(ranges: TimeRange[], bounds: PollBounds): string | null {
  if (ranges.length > MAX_POLL_RANGES) return `You can add up to ${MAX_POLL_RANGES} time blocks.`;

  const hours = `${formatMinute(bounds.earliestMinute)} and ${formatMinute(bounds.latestMinute)}`;
  for (const range of ranges) {
    if (range.end.getTime() <= range.start.getTime()) return "Each block has to end after it starts.";
    const day = DateTime.fromJSDate(range.start, { zone: bounds.timeZone }).startOf("day");
    const date = day.toISODate() ?? "";
    if (date < bounds.startDate || date > bounds.endDate) return "One of the blocks is on a day this poll doesn't ask about.";
    const allowed = hoursOn(day, bounds);
    if (range.start < allowed.start || range.end > allowed.end) return `This poll only asks about times between ${hours}.`;
  }

  const sorted = [...ranges].sort((a, b) => a.start.getTime() - b.start.getTime());
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].start < sorted[i - 1].end) return "Two of your blocks overlap.";
  }
  return null;
}

/**
 * Saved weekly hours (PB-02) as an answer to this poll: each window on the
 * poll's matching days, trimmed to the poll's hours.
 */
export function prefillFromSaved(windows: WeeklyWindow[], bounds: PollBounds): TimeRange[] {
  const days = pollDays(bounds);
  if (days.length === 0) return [];
  const ranges: TimeRange[] = [];
  for (const range of expandWindows(windows, days[0], days.length)) {
    const allowed = hoursOn(DateTime.fromJSDate(range.start, { zone: bounds.timeZone }).startOf("day"), bounds);
    const start = range.start > allowed.start ? range.start : allowed.start;
    const end = range.end < allowed.end ? range.end : allowed.end;
    if (end > start) ranges.push({ start, end });
  }
  return ranges.slice(0, MAX_POLL_RANGES);
}

/** "Mon 19 – Sun 25 October", or across months "Mon 26 October – Sun 1 November". */
export function describePollDates(bounds: PollBounds): string {
  const first = DateTime.fromISO(bounds.startDate, { zone: bounds.timeZone });
  const last = DateTime.fromISO(bounds.endDate, { zone: bounds.timeZone });
  if (first.hasSame(last, "day")) return first.toFormat("ccc d MMMM");
  return first.hasSame(last, "month")
    ? `${first.toFormat("ccc d")} – ${last.toFormat("ccc d MMMM")}`
    : `${first.toFormat("ccc d MMMM")} – ${last.toFormat("ccc d MMMM")}`;
}

export function describePollHours(bounds: PollBounds): string {
  return `${formatMinute(bounds.earliestMinute)} – ${formatMinute(bounds.latestMinute)}`;
}

/** "Pacific Daylight Time" for the poll's first day. */
export function zoneName(bounds: PollBounds): string {
  return DateTime.fromISO(bounds.startDate, { zone: bounds.timeZone }).offsetNameLong ?? bounds.timeZone;
}

/** "Friday 17 April, 17:00" in the team's zone. */
export function formatDeadline(iso: string, zone: string): string {
  return DateTime.fromISO(iso, { zone }).toFormat("cccc d MMMM, HH:mm");
}

/** "Tue 20 Oct, 09:00 – 12:00" in the team's zone. */
export function formatRange(range: TimeRange, zone: string): string {
  const start = DateTime.fromJSDate(range.start, { zone });
  const end = DateTime.fromJSDate(range.end, { zone });
  return `${start.toFormat("ccc d MMM, HH:mm")} – ${end.toFormat("HH:mm")}`;
}

/**
 * The weeks a new poll can ask about, seven days each in the team's zone,
 * starting with the week after `now`. Weeks start on Monday unless the team
 * chose another day (PB-24).
 */
export function upcomingWeeks(
  zone: string,
  now: DateTime,
  count = 6,
  weekStart: WeekStart = 1,
): { value: string; label: string }[] {
  const next = startOfTeamWeek(now.setZone(zone), weekStart).plus({ weeks: 1 });
  return Array.from({ length: count }, (_, index) => {
    const first = next.plus({ weeks: index });
    const last = first.plus({ days: 6 });
    const label = describePollDates({
      startDate: first.toISODate() ?? "",
      endDate: last.toISODate() ?? "",
      earliestMinute: 0,
      latestMinute: MINUTES_PER_DAY,
      timeZone: zone,
    });
    return { value: first.toISODate() ?? "", label };
  });
}
