import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import {
  buildGrid,
  cellKey,
  cellsFromRanges,
  countAvailability,
  eventSummary,
  findBestTime,
  heatStep,
  hoursLabel,
  moveCell,
  rangesFromCells,
  finestSlotFor,
  shortTimeLabel,
  timeLostBySlotChange,
} from "../src/lib/scheduling/event-grid";
import type { TimeRange } from "../src/lib/scheduling/shift-conflicts";

const zone = "America/Los_Angeles";

/** Mon, April 20 to Fri, April 24, 2026, 8 AM to 6 PM Pacific: the Figma event, in hour slots. */
const event = {
  startDate: "2026-04-20",
  endDate: "2026-04-24",
  dayStartHour: 8,
  dayEndHour: 18,
  slotMinutes: 60 as const,
  timeZone: zone,
};
const grid = buildGrid(event);

/** A range on day `day` (0 = Mon 20) from `from` to `to` hours, Pacific time. 11.5 is 11:30. */
const range = (day: number, from: number, to: number): TimeRange => {
  const date = DateTime.fromISO("2026-04-20", { zone }).plus({ days: day });
  const at = (hours: number) =>
    date.set({ hour: Math.floor(hours), minute: (hours % 1) * 60 }).toJSDate();
  return { start: at(from), end: at(to) };
};

describe("buildGrid", () => {
  it("lays out one column per day and one row per hour", () => {
    expect(grid.days.map((d) => d.label)).toEqual([
      "Mon 20",
      "Tue 21",
      "Wed 22",
      "Thu 23",
      "Fri 24",
    ]);
    expect(grid.slots.map(shortTimeLabel)).toEqual([
      "08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00",
    ]);
  });

  it("describes the event the way the Figma does", () => {
    expect(eventSummary(grid, event)).toBe(
      "Mon 20 to Fri 24 · 08:00 – 18:00 · Pacific Time"
    );
  });

  it("keeps hours in the event's zone across a daylight saving change", () => {
    const march = buildGrid({ ...event, startDate: "2026-03-07", endDate: "2026-03-09" });
    // Clocks go forward on Sun, March 8, between these two cells.
    const [sat, mon] = rangesFromCells(march, new Set([cellKey(0, 0), cellKey(2, 0)]));
    expect(DateTime.fromJSDate(sat.start, { zone }).hour).toBe(8);
    expect(DateTime.fromJSDate(mon.start, { zone }).hour).toBe(8);
    expect(mon.start.getTime() - sat.start.getTime()).toBe(47 * 60 * 60 * 1000);
  });
});

describe("painted cells and ranges (PB-10)", () => {
  it("joins consecutive cells on a day into one range (AC 1)", () => {
    const cells = new Set([cellKey(0, 0), cellKey(0, 1), cellKey(0, 2)]);
    expect(rangesFromCells(grid, cells)).toEqual([range(0, 8, 11)]);
  });

  it("keeps separate ranges separate (AC 2)", () => {
    const cells = new Set([cellKey(0, 0), cellKey(0, 2), cellKey(1, 0)]);
    expect(rangesFromCells(grid, cells)).toEqual([
      range(0, 8, 9),
      range(0, 10, 11),
      range(1, 8, 9),
    ]);
  });

  it("round-trips saved ranges back to the same cells (AC 3)", () => {
    const cells = new Set([cellKey(1, 3), cellKey(1, 4), cellKey(4, 9)]);
    expect(cellsFromRanges(grid, rangesFromCells(grid, cells))).toEqual(cells);
  });

  it("only marks cells a range covers for the whole hour", () => {
    const partial = {
      start: range(0, 8, 9).start,
      end: new Date(range(0, 9, 10).start.getTime() + 30 * 60 * 1000),
    };
    expect(cellsFromRanges(grid, [partial])).toEqual(new Set([cellKey(0, 0)]));
  });

  it("treats touching ranges as covering the hour between them", () => {
    const halves = [
      { start: range(0, 8, 9).start, end: new Date(range(0, 8, 9).start.getTime() + 30 * 60 * 1000) },
      { start: new Date(range(0, 8, 9).start.getTime() + 30 * 60 * 1000), end: range(0, 8, 9).end },
    ];
    expect(cellsFromRanges(grid, halves)).toEqual(new Set([cellKey(0, 0)]));
  });
});

describe("heat map and best time (PB-03)", () => {
  // The demo seed's four guests.
  const riley = [range(0, 8, 11), range(1, 8, 12), range(2, 10, 13), range(3, 13, 16), range(4, 9, 12)];
  const maya = [range(0, 12, 15), range(1, 10, 15), range(2, 12, 15), range(4, 12, 15)];
  const jordan = [range(0, 13, 17), range(1, 9, 11), range(1, 12, 16), range(2, 11, 14), range(4, 12, 16)];
  const priya = [range(0, 11, 14), range(1, 10, 12), range(2, 12, 16), range(3, 13, 15), range(4, 12, 15)];
  const counts = countAvailability(grid, [riley, maya, jordan, priya]);

  it("counts how many people are free in each slot (AC 1, AC 2)", () => {
    expect(counts[1][2]).toBe(4); // Tue 10a
    expect(counts[0][0]).toBe(1); // Mon 8a, Riley only
    expect(counts[3][9]).toBe(0); // Thu 5p
  });

  it("suggests the earliest slot the most people are free (AC 3)", () => {
    expect(findBestTime(counts)).toEqual({
      day: 1,
      slot: 2,
      count: 4,
      alternative: { day: 2, slot: 4 }, // Wed 12p
    });
  });

  it("has no best time when nobody has marked anything", () => {
    expect(findBestTime(countAvailability(grid, []))).toBeNull();
  });

  it("only gives the darkest shade to everyone", () => {
    expect([0, 1, 2, 3, 4].map((n) => heatStep(n, 4))).toEqual([0, 1, 2, 3, 5]);
    expect(heatStep(1, 1)).toBe(5);
    expect(heatStep(5, 6)).toBe(4);
  });
});

describe("30-minute slots (PB-12)", () => {
  const halfHours = buildGrid({ ...event, slotMinutes: 30 });

  it("has a row every half hour", () => {
    expect(halfHours.slots).toHaveLength(20);
    expect(halfHours.slots.slice(0, 4).map(shortTimeLabel)).toEqual(["08:00", "08:30", "09:00", "09:30"]);
  });

  it("can mark 11:30 to 1:00", () => {
    // 11:30 is the 8th half hour after 8:00.
    const cells = new Set([cellKey(0, 7), cellKey(0, 8), cellKey(0, 9)]);
    expect(rangesFromCells(halfHours, cells)).toEqual([range(0, 11.5, 13)]);
  });

  it("reads hour-long ranges saved before as two half-hour cells", () => {
    expect(cellsFromRanges(halfHours, [range(1, 10, 11)])).toEqual(
      new Set([cellKey(1, 4), cellKey(1, 5)])
    );
  });

  it("counts a half hour someone is free for even when the hour isn't", () => {
    const counts = countAvailability(halfHours, [[range(0, 11.5, 12)], [range(0, 11, 12)]]);
    expect(counts[0][6]).toBe(1); // 11:00, one person
    expect(counts[0][7]).toBe(2); // 11:30, both
    expect(findBestTime(counts)).toMatchObject({ day: 0, slot: 7, count: 2 });
  });

  it("adds up marked time in hours", () => {
    expect(hoursLabel(33, 30)).toBe("16.5 hours");
    expect(hoursLabel(2, 30)).toBe("1 hour");
    expect(hoursLabel(3, 15)).toBe("0.75 hours");
  });
});

describe("moving around the heat map with arrow keys (PB-03)", () => {
  it("moves one cell at a time", () => {
    expect(moveCell(grid, [1, 2], "ArrowRight")).toEqual([2, 2]);
    expect(moveCell(grid, [1, 2], "ArrowLeft")).toEqual([0, 2]);
    expect(moveCell(grid, [1, 2], "ArrowDown")).toEqual([1, 3]);
    expect(moveCell(grid, [1, 2], "ArrowUp")).toEqual([1, 1]);
  });

  it("stops at the edges instead of leaving the grid", () => {
    expect(moveCell(grid, [0, 0], "ArrowLeft")).toEqual([0, 0]);
    expect(moveCell(grid, [0, 0], "ArrowUp")).toEqual([0, 0]);
    const last: [number, number] = [grid.days.length - 1, grid.slots.length - 1];
    expect(moveCell(grid, last, "ArrowRight")).toEqual(last);
    expect(moveCell(grid, last, "ArrowDown")).toEqual(last);
  });

  it("ignores other keys", () => {
    expect(moveCell(grid, [1, 2], "Enter")).toBeNull();
  });
});

describe("timeLostBySlotChange (PB-12 AC 3: no silent removal)", () => {
  const at = (slotMinutes: 15 | 30 | 60) => buildGrid({ ...event, slotMinutes });
  const quarter = at(15);
  // Mon 20: 9:15–9:45 (slots 5 and 6 of a 15-minute grid starting at 8:00).
  const nineFifteen = new Set([cellKey(0, 5), cellKey(0, 6)]);
  // Tue 21: 10:00–11:00, which fits every slot size.
  const wholeHour = new Set([cellKey(1, 8), cellKey(1, 9), cellKey(1, 10), cellKey(1, 11)]);

  it("names the time a coarser grid would drop", () => {
    expect(timeLostBySlotChange(quarter, nineFifteen, at(60))).toEqual(["Mon 20 09:15–09:45"]);
  });

  it("only names the part that doesn't fit", () => {
    // 9:15–9:45 on a 30-minute grid keeps nothing either: 9:00–9:30 and 9:30–10:00 are both part-filled.
    expect(timeLostBySlotChange(quarter, nineFifteen, at(30))).toEqual(["Mon 20 09:15–09:45"]);
    // 9:00–9:45 on a 30-minute grid keeps 9:00–9:30 and loses 9:30–9:45.
    const nineToQuarterTo = new Set([cellKey(0, 4), cellKey(0, 5), cellKey(0, 6)]);
    expect(timeLostBySlotChange(quarter, nineToQuarterTo, at(30))).toEqual(["Mon 20 09:30–09:45"]);
  });

  it("loses nothing when every marked slot fits", () => {
    expect(timeLostBySlotChange(quarter, wholeHour, at(60))).toEqual([]);
    expect(timeLostBySlotChange(quarter, new Set(), at(60))).toEqual([]);
  });

  it("never loses anything going finer", () => {
    const hourCells = cellsFromRanges(at(60), rangesFromCells(quarter, wholeHour));
    expect(timeLostBySlotChange(at(60), hourCells, at(15))).toEqual([]);
    expect(timeLostBySlotChange(at(60), hourCells, at(30))).toEqual([]);
  });
});

describe("finestSlotFor (PB-12 AC 3: reopened answers show every saved time)", () => {
  const range = (start: string, end: string): TimeRange => ({
    start: DateTime.fromISO(start, { zone }).toJSDate(),
    end: DateTime.fromISO(end, { zone }).toJSDate(),
  });

  it("keeps the poll's size when every time fits it", () => {
    expect(finestSlotFor([range("2026-04-20T09:00", "2026-04-20T11:00")], zone, 60)).toBe(60);
    expect(finestSlotFor([], zone, 60)).toBe(60);
  });

  it("opens finer when a saved time needs it", () => {
    // A 1-hour poll answered at 2:15–2:45 PM.
    expect(finestSlotFor([range("2026-04-20T14:15", "2026-04-20T14:45")], zone, 60)).toBe(15);
    expect(finestSlotFor([range("2026-04-20T09:30", "2026-04-20T11:00")], zone, 60)).toBe(30);
  });

  it("never opens coarser than the poll", () => {
    expect(finestSlotFor([range("2026-04-20T09:00", "2026-04-20T11:00")], zone, 15)).toBe(15);
  });

  it("reads times in the poll's zone, not UTC", () => {
    // 09:30 in Kolkata (UTC+5:30) is 04:00 UTC: on the hour in UTC, but not locally.
    const kolkata = { start: DateTime.fromISO("2026-04-20T09:30", { zone: "Asia/Kolkata" }).toJSDate(), end: DateTime.fromISO("2026-04-20T10:30", { zone: "Asia/Kolkata" }).toJSDate() };
    expect(finestSlotFor([kolkata], "Asia/Kolkata", 60)).toBe(30);
  });

  it("opened at that size, the grid shows the saved time exactly", () => {
    const answer = [range("2026-04-20T14:15", "2026-04-20T14:45")];
    const size = finestSlotFor(answer, zone, 60);
    const grid = buildGrid({ ...event, slotMinutes: size });
    const shown = rangesFromCells(grid, cellsFromRanges(grid, answer));
    expect(shown.map((r) => [r.start.toISOString(), r.end.toISOString()])).toEqual(
      answer.map((r) => [r.start.toISOString(), r.end.toISOString()]),
    );
  });
});
