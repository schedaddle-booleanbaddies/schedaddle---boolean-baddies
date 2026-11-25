import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { greetingFor, monthWeeks, todayLabel } from "../src/lib/dashboard/today";

const zone = "America/Los_Angeles";
const at = (iso: string) => DateTime.fromISO(iso, { zone });

describe("greetingFor", () => {
  it("follows the time of day", () => {
    expect(greetingFor(at("2026-11-08T08:00"))).toBe("Good Morning");
    expect(greetingFor(at("2026-11-08T11:59"))).toBe("Good Morning");
    expect(greetingFor(at("2026-11-08T12:00"))).toBe("Good Afternoon");
    expect(greetingFor(at("2026-11-08T17:00"))).toBe("Good Evening");
  });
});

describe("todayLabel", () => {
  it("reads like the Figma's subline", () => {
    expect(todayLabel(at("2026-04-17T10:00"))).toBe("Friday, April 17");
  });
});

describe("monthWeeks", () => {
  it("lays out April 2026 like the Figma's card (starts on a Wednesday)", () => {
    expect(monthWeeks(at("2026-04-17T10:00"))).toEqual([
      [null, null, null, 1, 2, 3, 4],
      [5, 6, 7, 8, 9, 10, 11],
      [12, 13, 14, 15, 16, 17, 18],
      [19, 20, 21, 22, 23, 24, 25],
      [26, 27, 28, 29, 30, null, null],
    ]);
  });

  it("handles a month starting on Sunday and a 6-week month", () => {
    expect(monthWeeks(at("2026-11-08T10:00"))[0]).toEqual([1, 2, 3, 4, 5, 6, 7]);
    const august = monthWeeks(at("2026-08-15T10:00")); // starts on Saturday, 31 days
    expect(august).toHaveLength(6);
    expect(august[0]).toEqual([null, null, null, null, null, null, 1]);
    expect(august.flat().filter(Boolean)).toHaveLength(31);
  });
});
