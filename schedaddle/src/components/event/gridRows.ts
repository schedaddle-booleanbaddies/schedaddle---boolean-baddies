import type { EventGrid, SlotMinutes } from "@/lib/scheduling/event-grid";

/**
 * Row sizes shared by the paint grid and the heat map, so the two line up.
 *
 * The Figma draws hour rows 24px tall with 4px between them. Smaller slots
 * split that hour into shorter rows with a hairline between them, so an hour
 * takes about the same height whatever the slot size.
 */
const ROW_HEIGHT: Record<SlotMinutes, number> = { 60: 24, 30: 12, 15: 6 };
const INNER_GAP: Record<SlotMinutes, number> = { 60: 4, 30: 2, 15: 1 };
const HOUR_GAP = 4;

export function rowHeight(grid: EventGrid): number {
  return ROW_HEIGHT[grid.slotMinutes];
}

/** Space above row `slot`: a full gap where an hour starts, a hairline inside one. */
export function rowGap(grid: EventGrid, slot: number): number {
  if (slot === 0) return 0;
  return grid.slots[slot] % 60 === 0 ? HOUR_GAP : INNER_GAP[grid.slotMinutes];
}

/** Rows are labelled on the hour only, like the Figma. */
export function rowLabelled(grid: EventGrid, slot: number): boolean {
  return grid.slots[slot] % 60 === 0;
}
