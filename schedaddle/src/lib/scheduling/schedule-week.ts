import { DateTime } from "luxon";
import type { TeamRole } from "../teams/roles";
import { startOfTeamWeek, type WeekStart } from "../teams/team-defaults";
import type { TeamAvailability } from "./availability-source";
import { checkShift, type ShiftCheck, type TimeRange } from "./shift-conflicts";

/**
 * The week a manager is looking at, and the PB-05 checks for it.
 *
 * Pure functions so the page, the server actions and the add-shift form all
 * agree on what counts as a conflict. Times are Date instants; anything shown
 * to the manager is formatted in the team's time zone.
 */

export type Member = {
  id: string;
  displayName: string;
  title: string | null;
  role: TeamRole;
};

export type Shift = TimeRange & {
  id: string;
  position: string;
  memberId: string | null;
  publishedAt: Date | null;
};

/**
 * Midnight, in `zone`, on the first day of the week containing `isoDate` (or
 * today). Weeks start on Monday unless the team chose another day (PB-24).
 */
export function weekStartFor(isoDate: string | undefined, zone: string, weekStart: WeekStart = 1): DateTime {
  const day = isoDate ? DateTime.fromISO(isoDate, { zone }) : DateTime.now().setZone(zone);
  return startOfTeamWeek(day.isValid ? day : DateTime.now().setZone(zone), weekStart);
}

export function weekDays(weekStart: DateTime): DateTime[] {
  return Array.from({ length: 7 }, (_, offset) => weekStart.plus({ days: offset }));
}

/** Shifts that start during the week. This is also what publishing covers. */
export function shiftsInWeek(shifts: Shift[], weekStart: DateTime): Shift[] {
  const from = weekStart.toJSDate();
  const to = weekStart.plus({ weeks: 1 }).toJSDate();
  return shifts.filter((shift) => shift.start >= from && shift.start < to);
}

/**
 * Checks `memberId` against a shift, existing or proposed. `allShifts` should
 * include shifts either side of the week so double-booking across Sunday night
 * is caught.
 */
export function checkMember(
  shift: TimeRange & { id?: string },
  memberId: string,
  allShifts: Shift[],
  availability: TeamAvailability,
): ShiftCheck {
  const theirShifts = allShifts.filter((other) => other.memberId === memberId);
  return checkShift(shift, availability[memberId] ?? null, theirShifts);
}

/** The check for whoever is assigned to `shift`, or null if it's open. */
export function checkAssigned(
  shift: Shift,
  allShifts: Shift[],
  availability: TeamAvailability,
): ShiftCheck | null {
  return shift.memberId ? checkMember(shift, shift.memberId, allShifts, availability) : null;
}

export type WeekSummary = {
  total: number;
  drafts: number;
  open: number;
  noAvailability: number;
  conflicts: Shift[];
};

export function summarizeWeek(
  weekShifts: Shift[],
  allShifts: Shift[],
  availability: TeamAvailability,
): WeekSummary {
  const summary: WeekSummary = { total: weekShifts.length, drafts: 0, open: 0, noAvailability: 0, conflicts: [] };
  for (const shift of weekShifts) {
    if (!shift.publishedAt) summary.drafts++;
    const check = checkAssigned(shift, allShifts, availability);
    if (!check) summary.open++;
    else if (check.status === "conflict") summary.conflicts.push(shift);
    else if (check.status === "no-availability") summary.noAvailability++;
  }
  return summary;
}

/**
 * Turns the add-shift form's day and times into instants. An end time earlier
 * than the start means the shift runs past midnight.
 */
export function shiftRangeFromForm(
  day: string,
  startTime: string,
  endTime: string,
  zone: string,
): (TimeRange & { overnight: boolean }) | null {
  const start = DateTime.fromISO(`${day}T${startTime}`, { zone });
  let end = DateTime.fromISO(`${day}T${endTime}`, { zone });
  if (!start.isValid || !end.isValid) return null;

  const overnight = end < start;
  if (overnight) end = end.plus({ days: 1 });
  return { start: start.toJSDate(), end: end.toJSDate(), overnight };
}

/** "09:00–12:00" (24-hour) for the shift cards, and a full label for screen readers. */
export function formatShiftTime(range: TimeRange, zone: string): { short: string; full: string } {
  const start = DateTime.fromJSDate(range.start, { zone });
  const end = DateTime.fromJSDate(range.end, { zone });
  return {
    short: `${start.toFormat("HH:mm")}–${end.toFormat("HH:mm")}`,
    full: `${start.toFormat("HH:mm")} to ${end.toFormat("HH:mm")}${end.hasSame(start, "day") ? "" : " the next day"}`,
  };
}

/** "Wed, Oct 15, 13:00–18:00, Front Desk", for lists and summaries. */
export function describeShift(shift: Shift, zone: string): string {
  const day = DateTime.fromJSDate(shift.start, { zone }).toFormat("ccc, LLL d");
  return `${day}, ${formatShiftTime(shift, zone).short}, ${shift.position}`;
}

/** "13:00–17:00" style gaps for explaining a conflict in words. */
export function describeGaps(gaps: TimeRange[], zone: string): string {
  return gaps
    .map((gap) => {
      const start = DateTime.fromJSDate(gap.start, { zone });
      const end = DateTime.fromJSDate(gap.end, { zone });
      return `${start.toFormat("HH:mm")}–${end.toFormat("HH:mm")}`;
    })
    .join(", ");
}

export const STATUS_LABEL = {
  available: "Available",
  conflict: "Conflict",
  "no-availability": "No availability",
} as const;
