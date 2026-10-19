import type { EventGrid } from "@/lib/scheduling/event-grid";

/**
 * Sizes shared by the paint grid and the heat map, so the two line up.
 *
 *   event     Event Page (Figma 581:42): 24px hour rows, 32px time column
 *   input     Add Availability (Figma 56:2): 30px hour rows, 60px time column
 *   results   Results (Figma 57:2): 28px hour rows, 60px time column
 *   hero      Landing page creator (Figma 504:11): 26px hour rows, day
 *             name over a bold date
 *
 * Smaller slots split each hour into shorter rows with a hairline between
 * them, so an hour takes about the same height whatever the slot size.
 */
export type GridSize = "event" | "input" | "results" | "hero";

const SIZES = {
  event: { hour: 24, timeColumn: 32, timeText: 10, dayText: 11, dayRow: 18 },
  input: { hour: 30, timeColumn: 60, timeText: 11, dayText: 12, dayRow: 28 },
  results: { hour: 28, timeColumn: 60, timeText: 11, dayText: 12, dayRow: 28 },
  hero: { hour: 26, timeColumn: 34, timeText: 11, dayText: 10, dayRow: 30 },
} as const;

const HOUR_GAP = 4;

export function gridSize(size: GridSize) {
  return SIZES[size];
}

export function rowHeight(grid: EventGrid, size: GridSize = "event"): number {
  return Math.round((SIZES[size].hour * grid.slotMinutes) / 60);
}

/** Space above row `slot`: a full gap where an hour starts, a hairline inside one. */
export function rowGap(grid: EventGrid, slot: number): number {
  if (slot === 0) return 0;
  if (grid.slots[slot] % 60 === 0) return HOUR_GAP;
  return grid.slotMinutes === 30 ? 2 : 1;
}

/** Rows are labelled on the hour only, like the Figma. */
export function rowLabelled(grid: EventGrid, slot: number): boolean {
  return grid.slots[slot] % 60 === 0;
}
