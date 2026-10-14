import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import {
  describeDays,
  expandWindows,
  formatHours,
  formatMinute,
  mainPartOfDay,
  parseClock,
  summarize,
  totalMinutes,
  validateWindows,
  windowFromInputs,
  windowsFromRows,
  windowsToRows,
  type WeeklyWindow,
} from "../src/lib/availability/weekly";

const ZONE = "America/Los_Angeles";

const w = (weekday: WeeklyWindow["weekday"], from: number, to: number): WeeklyWindow => ({
  weekday,
  startMinute: from * 60,
  endMinute: to * 60,
});

describe("reading time inputs", () => {
  it("parses clock times to minutes", () => {
    expect(parseClock("09:30")).toBe(570);
    expect(parseClock("24:00")).toBe(1440);
    expect(parseClock("24:30")).toBeNull();
    expect(parseClock("9:75")).toBeNull();
    expect(parseClock("")).toBeNull();
  });

  it("treats an end of 00:00 as midnight at the end of the day", () => {
    expect(windowFromInputs(5, "18:00", "00:00")).toEqual({ weekday: 5, startMinute: 1080, endMinute: 1440 });
  });

  it("returns null when a time is missing", () => {
    expect(windowFromInputs(1, "", "10:00")).toBeNull();
  });

  it("formats minutes for people", () => {
    expect(formatMinute(0)).toBe("12:00 AM");
    expect(formatMinute(570)).toBe("9:30 AM");
    expect(formatMinute(780)).toBe("1:00 PM");
    expect(formatMinute(1440)).toBe("12:00 AM");
  });
});

describe("validateWindows", () => {
  it("accepts separate windows, including back to back ones", () => {
    expect(validateWindows([w(1, 9, 12), w(1, 12, 17), w(2, 9, 17)])).toBeNull();
  });

  it("accepts an empty pattern, which clears availability", () => {
    expect(validateWindows([])).toBeNull();
  });

  it("rejects a window that ends before it starts", () => {
    expect(validateWindows([w(3, 17, 9)])).toMatch(/Wednesday: .* ends before it starts/);
  });

  it("rejects overlapping windows on the same day, whatever order they come in", () => {
    expect(validateWindows([w(2, 13, 18), w(2, 9, 14)])).toMatch(/Tuesday: .* overlap/);
  });

  it("allows the same hours on different days", () => {
    expect(validateWindows([w(1, 9, 17), w(2, 9, 17)])).toBeNull();
  });

  it("rejects malformed values", () => {
    expect(validateWindows([{ weekday: 8 as never, startMinute: 0, endMinute: 60 }])).not.toBeNull();
    expect(validateWindows([{ weekday: 1, startMinute: 0, endMinute: 1441 }])).not.toBeNull();
    expect(validateWindows([{ weekday: 1, startMinute: 0.5, endMinute: 60 }])).not.toBeNull();
  });

  it("caps the number of windows", () => {
    const many = Array.from({ length: 51 }, (_, i) => ({ weekday: 1 as const, startMinute: i, endMinute: i + 1 }));
    expect(validateWindows(many)).toMatch(/up to 50/);
  });
});

describe("Availability Overview summary", () => {
  it("adds up the hours", () => {
    const pattern = [w(2, 10, 18), w(4, 10, 18), w(6, 10, 18)];
    expect(totalMinutes(pattern)).toBe(24 * 60);
    expect(formatHours(totalMinutes(pattern))).toBe("24");
    expect(formatHours(90)).toBe("1.5");
  });

  it("collapses runs of three or more days", () => {
    expect(describeDays([1, 2, 3, 4, 5, 6])).toBe("Mon–Sat");
    expect(describeDays([2, 4, 6])).toBe("Tue, Thu, Sat");
    expect(describeDays([1, 2, 3, 5])).toBe("Mon–Wed, Fri");
    expect(describeDays([6, 7])).toBe("Sat, Sun");
  });

  it("names the part of the day most of the time falls in", () => {
    expect(mainPartOfDay([w(1, 6, 12), w(2, 6, 12)])).toBe("mornings");
    expect(mainPartOfDay([w(1, 17, 22)])).toBe("evenings");
    expect(mainPartOfDay([w(1, 8, 18)])).toBeNull();
  });

  it("writes the one-line summary", () => {
    expect(summarize([])).toBe("No availability saved yet");
    expect(summarize([w(1, 6, 12), w(2, 6, 12), w(3, 6, 12)])).toBe("Mon–Wed, mostly mornings");
    expect(summarize([w(2, 8, 18)])).toBe("Tue, mixed hours");
    expect(summarize([w(2, 10, 18)])).toBe("Tue, mostly afternoons");
  });
});

describe("database rows", () => {
  it("round-trips windows, sorted", () => {
    const pattern = [w(4, 10, 18), w(2, 10, 18)];
    expect(windowsFromRows(windowsToRows(pattern))).toEqual([w(2, 10, 18), w(4, 10, 18)]);
  });

  it("drops rows with an impossible weekday", () => {
    expect(windowsFromRows([{ weekday: 9, start_minute: 0, end_minute: 60 }])).toEqual([]);
    expect(windowsFromRows(null)).toEqual([]);
  });
});

describe("expandWindows", () => {
  // Monday 13 April 2026 in Los Angeles.
  const monday = DateTime.fromISO("2026-04-13", { zone: ZONE });

  it("places each window on its weekday in the team's zone", () => {
    const [range] = expandWindows([w(2, 10, 18)], monday);
    expect(DateTime.fromJSDate(range.start, { zone: ZONE }).toISO()).toBe("2026-04-14T10:00:00.000-07:00");
    expect(DateTime.fromJSDate(range.end, { zone: ZONE }).toISO()).toBe("2026-04-14T18:00:00.000-07:00");
  });

  it("repeats the pattern for every matching day in the stretch", () => {
    const ranges = expandWindows([w(1, 9, 10)], monday.minus({ days: 1 }), 9);
    expect(ranges).toHaveLength(2);
  });

  it("ends a window at 1440 at midnight starting the next day", () => {
    const [range] = expandWindows([{ weekday: 7, startMinute: 22 * 60, endMinute: 1440 }], monday);
    expect(DateTime.fromJSDate(range.end, { zone: ZONE }).toISO()).toBe("2026-04-20T00:00:00.000-07:00");
  });

  it("keeps wall-clock times on a daylight saving day", () => {
    // Sunday 8 March 2026: clocks go forward at 2 AM in Los Angeles.
    const sunday = DateTime.fromISO("2026-03-08", { zone: ZONE });
    const [range] = expandWindows([w(7, 9, 17)], sunday, 1);
    const start = DateTime.fromJSDate(range.start, { zone: ZONE });
    const end = DateTime.fromJSDate(range.end, { zone: ZONE });
    expect(start.toFormat("HH:mm")).toBe("09:00");
    expect(end.toFormat("HH:mm")).toBe("17:00");
  });
});
