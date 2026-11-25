import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import { conflictCells, countBusyInView, toReferenceWeek } from "../src/lib/availability/conflicts";
import { weeklyGrid } from "../src/lib/availability/grid-input";
import { buildGrid } from "../src/lib/scheduling/event-grid";

const ZONE = "America/Los_Angeles";
const at = (iso: string) => DateTime.fromISO(iso, { zone: ZONE }).toJSDate();

// Tue, April 21 – Wed, April 22, 2026, 9:00–12:00, hour slots: cells "day-slot".
const pollGrid = buildGrid({
  startDate: "2026-04-21",
  endDate: "2026-04-22",
  dayStartHour: 9,
  dayEndHour: 12,
  slotMinutes: 60,
  timeZone: ZONE,
  dayLabel: "ccc",
});

describe("conflictCells", () => {
  it("marks every slot a busy time overlaps, even partly", () => {
    // Tuesday 9:30–10:15 overlaps the 9:00 and 10:00 slots.
    const busy = [{ start: at("2026-04-21T09:30"), end: at("2026-04-21T10:15") }];
    expect([...conflictCells(pollGrid, busy)].sort()).toEqual(["0-0", "0-1"]);
  });

  it("doesn't count a busy time that only touches a slot's edge", () => {
    const busy = [{ start: at("2026-04-22T08:00"), end: at("2026-04-22T09:00") }];
    expect(conflictCells(pollGrid, busy).size).toBe(0);
  });

  it("follows the slot size", () => {
    const halfHours = buildGrid({
      startDate: "2026-04-21",
      endDate: "2026-04-21",
      dayStartHour: 9,
      dayEndHour: 12,
      slotMinutes: 30,
      timeZone: ZONE,
      dayLabel: "ccc",
    });
    const busy = [{ start: at("2026-04-21T09:30"), end: at("2026-04-21T10:15") }];
    // 9:30 and 10:00 half-hours, not 9:00.
    expect([...conflictCells(halfHours, busy)].sort()).toEqual(["0-1", "0-2"]);
  });

  it("finds no conflicts without busy times (no calendar connected)", () => {
    expect(conflictCells(pollGrid, []).size).toBe(0);
    expect(countBusyInView(pollGrid, [])).toBe(0);
  });
});

describe("countBusyInView", () => {
  it("counts busy times that touch the grid, not ones outside its days or hours", () => {
    const busy = [
      { start: at("2026-04-21T10:00"), end: at("2026-04-21T11:00") }, // in view
      { start: at("2026-04-22T11:30"), end: at("2026-04-22T13:00") }, // partly in view
      { start: at("2026-04-21T15:00"), end: at("2026-04-21T16:00") }, // after hours
      { start: at("2026-04-24T10:00"), end: at("2026-04-24T11:00") }, // another day
    ];
    expect(countBusyInView(pollGrid, busy)).toBe(2);
  });
});

describe("toReferenceWeek", () => {
  const weekly = weeklyGrid({ dayStartHour: 9, dayEndHour: 12 }, 60, ZONE);

  it("puts a real week's busy time on the same weekday and clock time of the weekly grid", () => {
    // Wednesday, April 22, 2026, 10:00–11:00 → the weekly grid's Wednesday 10:00 cell.
    const monday = DateTime.fromISO("2026-04-20", { zone: ZONE });
    const busy = toReferenceWeek([{ start: at("2026-04-22T10:00"), end: at("2026-04-22T11:00") }], monday, ZONE);
    expect([...conflictCells(weekly, busy)]).toEqual(["2-1"]);
  });

  it("keeps the wall-clock time across a daylight saving change", () => {
    // The week of Monday, March 9, 2026 starts the day after US clocks change.
    const monday = DateTime.fromISO("2026-03-09", { zone: ZONE });
    const busy = toReferenceWeek([{ start: at("2026-03-09T09:00"), end: at("2026-03-09T10:00") }], monday, ZONE);
    expect([...conflictCells(weekly, busy)]).toEqual(["0-0"]);
    expect(DateTime.fromJSDate(busy[0].start).setZone(ZONE).toFormat("ccc HH:mm")).toBe("Mon 09:00");
  });
});
