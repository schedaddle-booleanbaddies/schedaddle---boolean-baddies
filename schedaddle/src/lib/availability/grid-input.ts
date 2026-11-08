import {
  buildGrid,
  cellKey,
  clockLabel,
  type EventGrid,
  type SlotMinutes,
} from "../scheduling/event-grid";
import { MINUTES_PER_DAY, type Weekday, type WeeklyWindow } from "./weekly";

/**
 * PB-02 / PB-10 / PB-11: the Add Availability grid (Figma "Availability
 * Input") for saved weekly hours, and typed entry for when dragging doesn't
 * work.
 *
 * Saved hours aren't on real dates, so the weekly grid is laid out over a
 * reference week. Only each column's weekday and each row's wall-clock time
 * matter. The Monday is exported only so PB-08 can move a real week's
 * calendar busy times onto this week (availability/conflicts.ts).
 */

/** Any Monday works. This one has no daylight saving change in its week. */
export const REFERENCE_MONDAY = "2025-01-06";
const REFERENCE_SUNDAY = "2025-01-12";

export type GridHours = { dayStartHour: number; dayEndHour: number };

/** The Figma's 8 AM to 6 PM, widened to fit any saved hours outside it. */
export function hoursFor(windows: WeeklyWindow[]): GridHours {
  let dayStartHour = 8;
  let dayEndHour = 18;
  for (const window of windows) {
    dayStartHour = Math.min(dayStartHour, Math.floor(window.startMinute / 60));
    dayEndHour = Math.max(dayEndHour, Math.ceil(window.endMinute / 60));
  }
  return { dayStartHour, dayEndHour: Math.min(dayEndHour, 24) };
}

/** 30-minute slots, or 15 if any saved time falls on a quarter hour, so nothing is dropped. */
export function slotMinutesFor(windows: WeeklyWindow[]): SlotMinutes {
  return windows.every((window) => window.startMinute % 30 === 0 && window.endMinute % 30 === 0) ? 30 : 15;
}

/** Mon to Sun, columns headed "Mon" … "Sun". */
export function weeklyGrid(hours: GridHours, slotMinutes: SlotMinutes, timeZone: string): EventGrid {
  return buildGrid({
    startDate: REFERENCE_MONDAY,
    endDate: REFERENCE_SUNDAY,
    ...hours,
    slotMinutes,
    timeZone,
    dayLabel: "ccc",
  });
}

/** Slot indices on one day, end exclusive: slots [start, end) are marked. */
export type Block = { day: number; start: number; end: number };

/** The runs of marked cells on a day, earliest first. */
export function blocksForDay(grid: EventGrid, cells: Set<string>, day: number): Block[] {
  const blocks: Block[] = [];
  let open: Block | null = null;
  grid.slots.forEach((_, slot) => {
    if (cells.has(cellKey(day, slot))) {
      if (open) open.end = slot + 1;
      else {
        open = { day, start: slot, end: slot + 1 };
        blocks.push(open);
      }
    } else {
      open = null;
    }
  });
  return blocks;
}

/** Where slot boundary `index` falls, in minutes after midnight. Index n is the end of the grid. */
export function boundaryMinute(grid: EventGrid, index: number): number {
  return index < grid.slots.length
    ? grid.slots[index]
    : grid.slots[grid.slots.length - 1] + grid.slotMinutes;
}

/** "09:00 – 11:30" */
export function describeBlock(grid: EventGrid, block: Block): string {
  return `${clockLabel(boundaryMinute(grid, block.start))} – ${clockLabel(boundaryMinute(grid, block.end))}`;
}

/**
 * PB-11: why a typed block can't be added, or null when it can. Touching an
 * existing block is fine (9–11 then 11–1); overlapping one isn't.
 */
export function validateBlock(grid: EventGrid, cells: Set<string>, block: Block): string | null {
  if (block.end <= block.start) {
    return "The end time has to be after the start time.";
  }
  const clash = blocksForDay(grid, cells, block.day).find(
    (existing) => existing.start < block.end && block.start < existing.end
  );
  if (clash) {
    return `That overlaps ${describeBlock(grid, clash)}, which you already marked. Change the times so they don't overlap.`;
  }
  return null;
}

export function addBlock(cells: Set<string>, block: Block): Set<string> {
  const next = new Set(cells);
  for (let slot = block.start; slot < block.end; slot++) next.add(cellKey(block.day, slot));
  return next;
}

export function removeBlock(cells: Set<string>, block: Block): Set<string> {
  const next = new Set(cells);
  for (let slot = block.start; slot < block.end; slot++) next.delete(cellKey(block.day, slot));
  return next;
}

/** Marked cells as PB-02 weekly windows, one per run, by each column's weekday. */
export function windowsFromCells(grid: EventGrid, cells: Set<string>): WeeklyWindow[] {
  return grid.days.flatMap((day, index) =>
    blocksForDay(grid, cells, index).map((block) => ({
      weekday: day.date.weekday as Weekday,
      startMinute: boundaryMinute(grid, block.start),
      endMinute: Math.min(boundaryMinute(grid, block.end), MINUTES_PER_DAY),
    }))
  );
}

/** The cells a weekly pattern fully covers, on each column's weekday. */
export function cellsFromWindows(grid: EventGrid, windows: WeeklyWindow[]): Set<string> {
  const cells = new Set<string>();
  grid.days.forEach((day, dayIndex) => {
    const onDay = windows
      .filter((window) => window.weekday === day.date.weekday)
      .sort((a, b) => a.startMinute - b.startMinute);

    grid.slots.forEach((minute, slot) => {
      // Walk the day's windows, extending how far the slot is covered.
      let reached = minute;
      for (const window of onDay) {
        if (window.startMinute > reached) break;
        reached = Math.max(reached, window.endMinute);
        if (reached >= minute + grid.slotMinutes) {
          cells.add(cellKey(dayIndex, slot));
          break;
        }
      }
    });
  });
  return cells;
}
