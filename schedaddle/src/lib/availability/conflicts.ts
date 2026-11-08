import { DateTime } from "luxon";
import { cellKey, cellRange, type EventGrid } from "../scheduling/event-grid";
import type { TimeRange } from "../scheduling/shift-conflicts";
import { REFERENCE_MONDAY } from "./grid-input";

/**
 * PB-08: calendar conflicts while entering availability.
 *
 * Busy times from the user's calendar are laid over the availability grid so
 * the slots they overlap can be shown as conflicts (AC 1). They only inform:
 * nothing here stops a slot being marked or saved (AC 2).
 */

/** Busy times as they cross from the server to the page (ISO strings) back into ranges. */
export function busyFromStrings(busy: { start: string; end: string }[]): TimeRange[] {
  return busy.map((range) => ({ start: new Date(range.start), end: new Date(range.end) }));
}

function overlaps(a: TimeRange, b: TimeRange): boolean {
  return a.start.getTime() < b.end.getTime() && b.start.getTime() < a.end.getTime();
}

/** Cells ("day-slot") whose time overlaps any busy range. Touching edges don't count. */
export function conflictCells(grid: EventGrid, busy: TimeRange[]): Set<string> {
  const cells = new Set<string>();
  if (busy.length === 0) return cells;

  grid.days.forEach((_, day) => {
    grid.slots.forEach((_, slot) => {
      const cell = cellRange(grid, day, slot);
      if (busy.some((range) => overlaps(cell, range))) cells.add(cellKey(day, slot));
    });
  });
  return cells;
}

/** How many busy ranges touch the grid at all: the banner's "N conflicts". */
export function countBusyInView(grid: EventGrid, busy: TimeRange[]): number {
  return busy.filter((range) => conflictCells(grid, [range]).size > 0).length;
}

/**
 * Weekly hours are drawn on a fixed reference week (grid-input.ts), so a real
 * week's busy times are moved onto it: same weekday, same wall-clock time in
 * `timeZone`, even across a daylight saving change.
 */
export function toReferenceWeek(busy: TimeRange[], weekMonday: DateTime, timeZone: string): TimeRange[] {
  const reference = DateTime.fromISO(REFERENCE_MONDAY, { zone: timeZone }).startOf("day");
  const days = Math.round(reference.diff(weekMonday.setZone(timeZone).startOf("day"), "days").days);
  const shift = (date: Date) => DateTime.fromJSDate(date).setZone(timeZone).plus({ days }).toJSDate();
  return busy.map((range) => ({ start: shift(range.start), end: shift(range.end) }));
}
