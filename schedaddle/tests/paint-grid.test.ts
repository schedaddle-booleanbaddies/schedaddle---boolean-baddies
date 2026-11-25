import { describe, expect, it } from "vitest";
import {
  buildGrid,
  cellKey,
  cellsFromRanges,
  dragPaints,
  paintRectangle,
  rangesFromCells,
} from "../src/lib/scheduling/event-grid";

/** Mon, April 20 to Fri, April 24, 2026, 8 AM to 6 PM Pacific, in hour slots: slot 0 is 08:00. */
const grid = buildGrid({
  startDate: "2026-04-20",
  endDate: "2026-04-24",
  dayStartHour: 8,
  dayEndHour: 18,
  slotMinutes: 60,
  timeZone: "America/Los_Angeles",
});

const sorted = (cells: Set<string>) => [...cells].sort();

describe("paintRectangle (PB-10)", () => {
  it("fills every slot between where a drag starts and ends (AC 1)", () => {
    // Monday 09:00 down to 13:00: five slots, none skipped.
    const cells = paintRectangle(new Set(), [0, 1], [0, 5], true);
    expect(sorted(cells)).toEqual(["0-1", "0-2", "0-3", "0-4", "0-5"]);
  });

  it("fills the whole rectangle when a drag crosses days", () => {
    const cells = paintRectangle(new Set(), [1, 0], [3, 1], true);
    expect(sorted(cells)).toEqual(["1-0", "1-1", "2-0", "2-1", "3-0", "3-1"]);
  });

  it("gives the same cells whichever way you drag", () => {
    const forwards = paintRectangle(new Set(), [1, 0], [3, 2], true);
    const backwards = paintRectangle(new Set(), [3, 2], [1, 0], true);
    expect(sorted(backwards)).toEqual(sorted(forwards));
  });

  it("keeps an earlier range when a second one is painted (AC 2)", () => {
    const first = paintRectangle(new Set(), [0, 0], [0, 2], true);
    const both = paintRectangle(first, [2, 4], [2, 5], true);
    expect(sorted(both)).toEqual(["0-0", "0-1", "0-2", "2-4", "2-5"]);
  });

  it("only follows the latest pointer position while dragging", () => {
    // A drag is always redrawn from the cells before it began, so pulling
    // back from 13:00 to 10:00 un-fills 11:00 to 13:00.
    const before = new Set<string>();
    paintRectangle(before, [0, 0], [0, 5], true);
    const pulledBack = paintRectangle(before, [0, 0], [0, 2], true);
    expect(sorted(pulledBack)).toEqual(["0-0", "0-1", "0-2"]);
  });

  it("erases only the cells inside the rectangle", () => {
    const week = paintRectangle(new Set(), [0, 0], [4, 9], true);
    const lunchOff = paintRectangle(week, [0, 4], [4, 4], false);
    expect(lunchOff.size).toBe(50 - 5);
    expect(lunchOff.has(cellKey(2, 4))).toBe(false);
    expect(lunchOff.has(cellKey(2, 3))).toBe(true);
  });

  it("doesn't change the set it was given", () => {
    const before = new Set([cellKey(0, 0)]);
    paintRectangle(before, [1, 1], [2, 2], true);
    expect(sorted(before)).toEqual(["0-0"]);
  });
});

describe("dragPaints (PB-10)", () => {
  const cells = new Set([cellKey(0, 0)]);

  it("fills when an auto drag starts on an empty cell", () => {
    expect(dragPaints("auto", cells, [1, 1])).toBe(true);
  });

  it("erases when an auto drag starts on a filled cell", () => {
    expect(dragPaints("auto", cells, [0, 0])).toBe(false);
  });

  it("does what Available / Not Available says, wherever it starts", () => {
    expect(dragPaints("paint", cells, [0, 0])).toBe(true);
    expect(dragPaints("erase", cells, [1, 1])).toBe(false);
  });
});

describe("saving painted cells (PB-10 AC 3)", () => {
  it("comes back as the same cells after saving as ranges and reloading", () => {
    const first = paintRectangle(new Set(), [0, 1], [0, 3], true);
    const painted = paintRectangle(first, [3, 5], [4, 8], true);

    const saved = rangesFromCells(grid, painted);
    expect(sorted(cellsFromRanges(grid, saved))).toEqual(sorted(painted));
  });

  it("saves one range per unbroken run on a day", () => {
    // Monday 09:00-12:00 and 14:00-16:00, with a gap at 12:00 and 13:00.
    const morning = paintRectangle(new Set(), [0, 1], [0, 3], true);
    const both = paintRectangle(morning, [0, 6], [0, 7], true);
    expect(rangesFromCells(grid, both)).toHaveLength(2);
  });
});
