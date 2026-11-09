import { DateTime } from "luxon";
import type { TimeRange } from "./shift-conflicts";

/**
 * PB-01 / PB-03 / PB-10 / PB-12: the event page's week grid.
 *
 * One column per event day and one row per slot (15, 30 or 60 minutes)
 * between the event's start and end hour, all in the event's time zone.
 * Guests paint cells; the page saves them as time ranges, so consecutive
 * cells on a day become one range. The same grid counts everyone's
 * availability for the heat map and picks the best time.
 *
 * Ranges are half-open, [start, end), like shift-conflicts. A cell counts as
 * free only when someone's ranges cover the whole slot.
 */

export type SlotMinutes = 15 | 30 | 60;

export type GridEvent = {
  startDate: string;
  endDate: string;
  dayStartHour: number;
  dayEndHour: number;
  slotMinutes: SlotMinutes;
  timeZone: string;
  /** Column heading, as a luxon format. "ccc d" ("Mon 20") unless set; polls use "ccc". */
  dayLabel?: string;
};

export type GridDay = { key: string; label: string; date: DateTime };

export type EventGrid = {
  timeZone: string;
  slotMinutes: SlotMinutes;
  days: GridDay[];
  /** Start of each slot in minutes after midnight, e.g. [480, 510, ...] for 8:00, 8:30. */
  slots: number[];
};

/** "dayIndex-slotIndex", so a set of cells is a Set<string>. */
export type CellKey = `${number}-${number}`;

export const cellKey = (day: number, slot: number): CellKey => `${day}-${slot}`;

/** A cell as [dayIndex, slotIndex]. */
export type Cell = [number, number];

/**
 * PB-10: what a drag does. "auto" (the event page) fills, unless the drag
 * starts on a cell that is already filled, which erases. Add Availability
 * picks "paint" or "erase" explicitly.
 */
export function dragPaints(mode: "auto" | "paint" | "erase", cells: Set<string>, anchor: Cell): boolean {
  return mode === "auto" ? !cells.has(cellKey(anchor[0], anchor[1])) : mode === "paint";
}

/**
 * PB-10: the cells after dragging from `anchor` to `to`. Every cell in the
 * rectangle between them is filled (or erased), so a fast drag can't skip
 * cells, and cells outside it keep whatever `before` had, so a second drag
 * leaves the first one's times alone.
 */
export function paintRectangle(before: Set<string>, anchor: Cell, to: Cell, paint: boolean): Set<string> {
  const next = new Set(before);
  for (let day = Math.min(anchor[0], to[0]); day <= Math.max(anchor[0], to[0]); day++) {
    for (let slot = Math.min(anchor[1], to[1]); slot <= Math.max(anchor[1], to[1]); slot++) {
      if (paint) next.add(cellKey(day, slot));
      else next.delete(cellKey(day, slot));
    }
  }
  return next;
}

/** Longest event the grid will lay out, so a bad date range can't hang the page. */
const MAX_DAYS = 31;

export function buildGrid(event: GridEvent): EventGrid {
  const first = DateTime.fromISO(event.startDate, { zone: event.timeZone });
  const last = DateTime.fromISO(event.endDate, { zone: event.timeZone });
  const days: GridDay[] = [];

  for (
    let date = first;
    date.isValid && date <= last && days.length < MAX_DAYS;
    date = date.plus({ days: 1 })
  ) {
    days.push({ key: date.toISODate()!, label: date.toFormat(event.dayLabel ?? "ccc d"), date });
  }

  const slots: number[] = [];
  for (
    let minute = event.dayStartHour * 60;
    minute < event.dayEndHour * 60;
    minute += event.slotMinutes
  ) {
    slots.push(minute);
  }

  return { timeZone: event.timeZone, slotMinutes: event.slotMinutes, days, slots };
}

export function cellRange(grid: EventGrid, day: number, slot: number): TimeRange {
  const minute = grid.slots[slot];
  // Set the wall-clock time, then add the length, so a daylight saving change
  // on the day still gives 8:00 AM local and a slot of the right length.
  const start = grid.days[day].date.set({ hour: Math.floor(minute / 60), minute: minute % 60 });
  return {
    start: start.toJSDate(),
    end: start.plus({ minutes: grid.slotMinutes }).toJSDate(),
  };
}

/** Painted cells as ranges, joining consecutive slots on the same day. */
export function rangesFromCells(grid: EventGrid, cells: Set<string>): TimeRange[] {
  const ranges: TimeRange[] = [];

  grid.days.forEach((_, day) => {
    let open: TimeRange | null = null;

    grid.slots.forEach((_, slot) => {
      if (cells.has(cellKey(day, slot))) {
        const cell = cellRange(grid, day, slot);
        if (open && open.end.getTime() === cell.start.getTime()) {
          open.end = cell.end;
        } else {
          open = cell;
          ranges.push(open);
        }
      } else {
        open = null;
      }
    });
  });

  return ranges;
}

/**
 * PB-12 AC 3: the slot size to open a grid at so `ranges` show exactly: the
 * largest size, up to `preferred`, that every start and end falls on (in
 * `timeZone`). A 1-hour poll answered at 2:15–2:45 reopens at 15 minutes
 * instead of hiding that time (and losing it on the next save).
 */
export function finestSlotFor(ranges: TimeRange[], timeZone: string, preferred: SlotMinutes): SlotMinutes {
  const minutes = ranges.flatMap((range) =>
    [range.start, range.end].map((date) => {
      const local = DateTime.fromJSDate(date, { zone: timeZone });
      return local.hour * 60 + local.minute;
    }),
  );
  const sizes = ([60, 30, 15] as const).filter((size) => size <= preferred);
  return sizes.find((size) => minutes.every((minute) => minute % size === 0)) ?? 15;
}

/**
 * PB-12 AC 3: the marked time that moving from grid `from` to grid `to`
 * would drop, as labels like "Tue 09:15–09:45". Going finer never loses
 * anything; going coarser loses any slot that is only partly marked, since
 * a 1-hour grid can't show 9:15. Empty when nothing would be lost.
 */
export function timeLostBySlotChange(from: EventGrid, cells: Set<string>, to: EventGrid): string[] {
  const marked = rangesFromCells(from, cells);
  const kept = rangesFromCells(to, cellsFromRanges(to, marked)).sort((a, b) => a.start.getTime() - b.start.getTime());
  const lost: TimeRange[] = [];

  for (const range of marked) {
    let cursor = range.start.getTime();
    const end = range.end.getTime();
    for (const keep of kept) {
      if (keep.end.getTime() <= cursor || keep.start.getTime() >= end) continue;
      if (keep.start.getTime() > cursor) lost.push({ start: new Date(cursor), end: keep.start });
      cursor = Math.max(cursor, keep.end.getTime());
    }
    if (cursor < end) lost.push({ start: new Date(cursor), end: new Date(end) });
  }

  return lost.map((range) => {
    const start = DateTime.fromJSDate(range.start, { zone: from.timeZone });
    const end = DateTime.fromJSDate(range.end, { zone: from.timeZone });
    const day = from.days.find((d) => d.date.hasSame(start, "day"))?.label ?? start.toFormat("ccc");
    return `${day} ${start.toFormat("HH:mm")}–${end.toFormat("HH:mm")}`;
  });
}

function covers(ranges: TimeRange[], cell: TimeRange): boolean {
  // Walk the sorted ranges, extending how far the cell is covered.
  let reached = cell.start.getTime();
  const sorted = [...ranges].sort((a, b) => a.start.getTime() - b.start.getTime());

  for (const range of sorted) {
    if (range.start.getTime() > reached) break;
    reached = Math.max(reached, range.end.getTime());
    if (reached >= cell.end.getTime()) return true;
  }
  return false;
}

/** The cells a set of ranges fully covers. */
export function cellsFromRanges(grid: EventGrid, ranges: TimeRange[]): Set<string> {
  const cells = new Set<string>();
  grid.days.forEach((_, day) => {
    grid.slots.forEach((_, slot) => {
      if (covers(ranges, cellRange(grid, day, slot))) cells.add(cellKey(day, slot));
    });
  });
  return cells;
}

/** How many people are free in each cell, as counts[day][slot]. */
export function countAvailability(grid: EventGrid, people: TimeRange[][]): number[][] {
  return grid.days.map((_, day) =>
    grid.slots.map(
      (_, slot) =>
        people.filter((ranges) => covers(ranges, cellRange(grid, day, slot))).length
    )
  );
}

/**
 * Heat map shade, 0 (nobody) to 5 (everyone), for `count` of `total` people.
 * Only "everyone" gets the darkest shade, so it always means the same thing.
 */
export function heatStep(count: number, total: number): number {
  if (count <= 0 || total <= 0) return 0;
  if (count >= total) return 5;
  return Math.min(4, 1 + Math.floor(((count - 1) * 4) / (total - 1)));
}

export type BestTime = {
  day: number;
  slot: number;
  count: number;
  /** Another slot just as good, on a different day, if there is one. */
  alternative: { day: number; slot: number } | null;
};

/**
 * The earliest cell the most people are free for, or null if nobody is.
 *
 * `scores` ranks cells instead of the plain counts when some people matter
 * more, e.g. a poll's Required people (scoreAvailability). `count` is still
 * how many people are free there.
 */
export function findBestTime(counts: number[][], scores: number[][] = counts): BestTime | null {
  let best: { day: number; slot: number; score: number } | null = null;

  for (let day = 0; day < scores.length; day++) {
    for (let slot = 0; slot < scores[day].length; slot++) {
      const score = scores[day][slot];
      if (score > 0 && (!best || score > best.score)) best = { day, slot, score };
    }
  }

  if (!best) return null;
  const { day: bestDay, slot: bestSlot, score: bestScore } = best;
  const result = { day: bestDay, slot: bestSlot, count: counts[bestDay][bestSlot] };

  for (let day = 0; day < scores.length; day++) {
    if (day === bestDay) continue;
    const slot = scores[day].indexOf(bestScore);
    if (slot !== -1) return { ...result, alternative: { day, slot } };
  }

  return { ...result, alternative: null };
}

/** Required people count this much towards the best time (Figma "Create Poll"). */
export const REQUIRED_WEIGHT = 2;

/** Like countAvailability, but each person adds their weight rather than 1. */
export function scoreAvailability(
  grid: EventGrid,
  people: { ranges: TimeRange[]; weight: number }[]
): number[][] {
  return grid.days.map((_, day) =>
    grid.slots.map((_, slot) =>
      people.reduce(
        (sum, person) => (covers(person.ranges, cellRange(grid, day, slot)) ? sum + person.weight : sum),
        0
      )
    )
  );
}

/** "08:00", "12:00", "11:30": the grid's row labels and short times. */
export function shortTimeLabel(minute: number): string {
  return clockLabel(minute);
}

/** "08:00", "11:30", "17:00" (24-hour) */
export function clockLabel(minute: number): string {
  return DateTime.fromObject({ hour: Math.floor(minute / 60) % 24, minute: minute % 60 }).toFormat(
    "HH:mm"
  );
}

/** "16 hours", "1 hour", "2.5 hours" for `cells` cells of the grid's slot size. */
export function hoursLabel(cells: number, slotMinutes: SlotMinutes): string {
  const hours = (cells * slotMinutes) / 60;
  const shown = Number.isInteger(hours) ? String(hours) : String(Math.round(hours * 100) / 100);
  return `${shown} ${hours === 1 ? "hour" : "hours"}`;
}

/** "Pacific Time", falling back to the zone name. */
export function zoneLabel(timeZone: string): string {
  try {
    const part = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "longGeneric",
    })
      .formatToParts(new Date())
      .find((p) => p.type === "timeZoneName");
    return part?.value ?? timeZone;
  } catch {
    return timeZone;
  }
}

/** "Mon 20 to Fri 24 · 08:00 – 18:00 · Pacific Time" */
export function eventSummary(grid: EventGrid, event: GridEvent): string {
  const first = grid.days[0]?.label ?? "";
  const last = grid.days[grid.days.length - 1]?.label ?? "";
  const dates = first === last ? first : `${first} to ${last}`;
  return `${dates} · ${clockLabel(event.dayStartHour * 60)} – ${clockLabel(event.dayEndHour * 60)} · ${zoneLabel(event.timeZone)}`;
}

/**
 * Where an arrow key moves from [day, slot] on the grid, staying on the
 * grid; null for any other key. The heat map uses it so the whole grid is
 * one tab stop (PB-03).
 */
export function moveCell(grid: EventGrid, [day, slot]: [number, number], key: string): [number, number] | null {
  switch (key) {
    case "ArrowLeft":
      return [Math.max(0, day - 1), slot];
    case "ArrowRight":
      return [Math.min(grid.days.length - 1, day + 1), slot];
    case "ArrowUp":
      return [day, Math.max(0, slot - 1)];
    case "ArrowDown":
      return [day, Math.min(grid.slots.length - 1, slot + 1)];
    default:
      return null;
  }
}
