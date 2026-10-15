import { describe, expect, it } from "vitest";
import {
  addBlock,
  blocksForDay,
  cellsFromWindows,
  hoursFor,
  removeBlock,
  validateBlock,
  weeklyGrid,
  windowsFromCells,
} from "../src/lib/availability/grid-input";
import { buildGrid, cellKey, countAvailability, findBestTime, scoreAvailability } from "../src/lib/scheduling/event-grid";
import type { TimeRange } from "../src/lib/scheduling/shift-conflicts";
import { DateTime } from "luxon";

const zone = "America/Los_Angeles";
const grid = weeklyGrid({ dayStartHour: 8, dayEndHour: 18 }, 30, zone);

describe("weekly grid (PB-02)", () => {
  it("is Mon to Sun with weekday headings", () => {
    expect(grid.days.map((day) => day.label)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    expect(grid.days.map((day) => day.date.weekday)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("widens the Figma's 8 to 6 to fit saved hours", () => {
    expect(hoursFor([])).toEqual({ dayStartHour: 8, dayEndHour: 18 });
    expect(hoursFor([{ weekday: 2, startMinute: 6 * 60 + 30, endMinute: 21 * 60 }])).toEqual({
      dayStartHour: 6,
      dayEndHour: 21,
    });
  });

  it("turns painted cells into weekly windows and back", () => {
    // Tue 10:00–11:30 and Thu 13:00–14:00.
    const cells = new Set([cellKey(1, 4), cellKey(1, 5), cellKey(1, 6), cellKey(3, 10), cellKey(3, 11)]);
    const windows = windowsFromCells(grid, cells);
    expect(windows).toEqual([
      { weekday: 2, startMinute: 600, endMinute: 690 },
      { weekday: 4, startMinute: 780, endMinute: 840 },
    ]);
    expect(cellsFromWindows(grid, windows)).toEqual(cells);
  });

  it("only marks half hours a saved window fully covers", () => {
    const cells = cellsFromWindows(grid, [{ weekday: 1, startMinute: 8 * 60 + 15, endMinute: 9 * 60 }]);
    expect(cells).toEqual(new Set([cellKey(0, 1)]));
  });
});

describe("typed entry (PB-11)", () => {
  const marked = addBlock(new Set(), { day: 0, start: 2, end: 6 }); // Mon 9:00–11:00

  it("adds a valid block (AC 1)", () => {
    expect(validateBlock(grid, marked, { day: 0, start: 8, end: 10 })).toBeNull();
    const next = addBlock(marked, { day: 0, start: 8, end: 10 });
    expect(blocksForDay(grid, next, 0)).toEqual([
      { day: 0, start: 2, end: 6 },
      { day: 0, start: 8, end: 10 },
    ]);
  });

  it("rejects an end before the start and says why (AC 2)", () => {
    expect(validateBlock(grid, marked, { day: 0, start: 8, end: 7 })).toBe(
      "The end time has to be after the start time."
    );
    expect(validateBlock(grid, marked, { day: 0, start: 8, end: 8 })).toMatch(/after the start/);
  });

  it("rejects an overlap and names the block it hits (AC 3)", () => {
    expect(validateBlock(grid, marked, { day: 0, start: 5, end: 8 })).toBe(
      "That overlaps 9:00 AM – 11:00 AM, which you already marked. Change the times so they don't overlap."
    );
  });

  it("allows a block that only touches one already marked", () => {
    expect(validateBlock(grid, marked, { day: 0, start: 6, end: 8 })).toBeNull();
    expect(validateBlock(grid, marked, { day: 0, start: 0, end: 2 })).toBeNull();
  });

  it("doesn't count blocks on other days as overlaps", () => {
    expect(validateBlock(grid, marked, { day: 1, start: 2, end: 6 })).toBeNull();
  });

  it("removes a block", () => {
    expect(blocksForDay(grid, removeBlock(marked, { day: 0, start: 2, end: 6 }), 0)).toEqual([]);
  });
});

describe("required people (Figma Create Poll)", () => {
  const week = buildGrid({
    startDate: "2026-04-20",
    endDate: "2026-04-21",
    dayStartHour: 8,
    dayEndHour: 10,
    slotMinutes: 60,
    timeZone: zone,
  });
  const at = (day: number, from: number, to: number): TimeRange => {
    const date = DateTime.fromISO("2026-04-20", { zone }).plus({ days: day });
    return { start: date.set({ hour: from }).toJSDate(), end: date.set({ hour: to }).toJSDate() };
  };

  it("prefers a time a required person can make when counts tie", () => {
    const optional = { ranges: [at(0, 8, 9)], weight: 1 }; // Mon 8a
    const required = { ranges: [at(1, 9, 10)], weight: 2 }; // Tue 9a
    const counts = countAvailability(week, [optional.ranges, required.ranges]);

    // One person each, so on counts alone the earlier Mon 8a wins.
    expect(findBestTime(counts)).toMatchObject({ day: 0, slot: 0, count: 1 });
    expect(findBestTime(counts, scoreAvailability(week, [optional, required]))).toMatchObject({
      day: 1,
      slot: 1,
      count: 1,
    });
  });

  it("still prefers more people over one required person", () => {
    const required = { ranges: [at(1, 9, 10)], weight: 2 };
    const others = [0, 1, 2].map(() => ({ ranges: [at(0, 8, 9)], weight: 1 }));
    const people = [required, ...others];
    const counts = countAvailability(week, people.map((person) => person.ranges));
    expect(findBestTime(counts, scoreAvailability(week, people))).toMatchObject({ day: 0, slot: 0, count: 3 });
  });
});
