import { describe, expect, it } from "vitest";
import { allDayStart } from "../src/lib/calendar/all-day";

describe("allDayStart (Outlook all-day events, PB-08 / PB-13)", () => {
  it("places the date at midnight in the team's zone, not midnight UTC", () => {
    // Graph's "out of office Tuesday, November 3" in a Los Angeles team.
    const start = allDayStart("2026-11-03T00:00:00.0000000", "America/Los_Angeles");
    const end = allDayStart("2026-11-04T00:00:00.0000000", "America/Los_Angeles");
    expect(start.toISOString()).toBe("2026-11-03T08:00:00.000Z");
    expect(end.toISOString()).toBe("2026-11-04T08:00:00.000Z");
  });

  it("covers a whole local day even on a daylight saving change", () => {
    // November 1, 2026: clocks go back in Los Angeles, so the day is 25 hours.
    const start = allDayStart("2026-11-01T00:00:00.0000000", "America/Los_Angeles");
    const end = allDayStart("2026-11-02T00:00:00.0000000", "America/Los_Angeles");
    expect((end.getTime() - start.getTime()) / 3_600_000).toBe(25);
  });

  it("works east of UTC too", () => {
    expect(allDayStart("2026-11-03T00:00:00.0000000", "Asia/Tokyo").toISOString()).toBe("2026-11-02T15:00:00.000Z");
  });
});
