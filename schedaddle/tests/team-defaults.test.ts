import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { upcomingWeeks } from "../src/lib/polls/polls";
import { weekStartFor } from "../src/lib/scheduling/schedule-week";
import {
  addMinutesToClock,
  defaultsFromRow,
  FALLBACK_DEFAULTS,
  SHIFT_LENGTH_OPTIONS,
  shiftLengthLabel,
  startOfTeamWeek,
  teamDefaultsProblem,
  timeZoneLabel,
  timeZoneOptions,
} from "../src/lib/teams/team-defaults";

const zone = "America/Los_Angeles";
/** Wednesday, April 22, 2026, 15:00 Pacific. */
const wednesday = DateTime.fromISO("2026-04-22T15:00", { zone });

describe("where a team's week starts (PB-24 AC 2)", () => {
  it("goes back to the last Monday by default", () => {
    expect(startOfTeamWeek(wednesday, 1).toISODate()).toBe("2026-04-20");
  });

  it("goes back to the last Sunday for a Sunday team", () => {
    expect(startOfTeamWeek(wednesday, 7).toISODate()).toBe("2026-04-19");
  });

  it("stays on the day itself when it is the start day, at midnight", () => {
    const start = startOfTeamWeek(wednesday, 3);
    expect(start.toISODate()).toBe("2026-04-22");
    expect(start.hour).toBe(0);
  });

  it("is used for the shift schedule's week", () => {
    expect(weekStartFor("2026-04-22", zone).toISODate()).toBe("2026-04-20");
    expect(weekStartFor("2026-04-22", zone, 7).toISODate()).toBe("2026-04-19");
    expect(weekStartFor("2026-04-22", zone, 6).toISODate()).toBe("2026-04-18");
  });

  it("is used for the weeks Create Poll offers", () => {
    const monday = upcomingWeeks(zone, wednesday, 2);
    expect(monday.map((week) => week.value)).toEqual(["2026-04-27", "2026-05-04"]);

    const sunday = upcomingWeeks(zone, wednesday, 2, 7);
    expect(sunday.map((week) => week.value)).toEqual(["2026-04-26", "2026-05-03"]);
    expect(sunday[0].label).toBe("Sun, April 26 – Sat, May 2");
  });
});

describe("default shift length (PB-24 AC 2)", () => {
  it("fills the end time from the start", () => {
    expect(addMinutesToClock("09:00", 480)).toBe("17:00");
    expect(addMinutesToClock("09:30", 90)).toBe("11:00");
  });

  it("wraps past midnight for overnight shifts", () => {
    expect(addMinutesToClock("22:00", 480)).toBe("06:00");
  });

  it("offers 30 minutes to 12 hours in half hours", () => {
    expect(SHIFT_LENGTH_OPTIONS[0]).toEqual({ value: 30, label: "30 minutes" });
    expect(SHIFT_LENGTH_OPTIONS.at(-1)).toEqual({ value: 720, label: "12 hours" });
    expect(shiftLengthLabel(60)).toBe("1 hour");
    expect(shiftLengthLabel(90)).toBe("1.5 hours");
    expect(shiftLengthLabel(480)).toBe("8 hours");
  });
});

describe("checking defaults before saving (PB-24 AC 1)", () => {
  const good = { timeZone: zone, weekStart: 7 as const, defaultShiftMinutes: 480 };

  it("accepts a valid set", () => {
    expect(teamDefaultsProblem(good)).toBeNull();
  });

  it("rejects an unknown time zone", () => {
    expect(teamDefaultsProblem({ ...good, timeZone: "Mars/Olympus" })).toMatch(/time zone/);
  });

  it("rejects a week start that isn't a weekday", () => {
    expect(teamDefaultsProblem({ ...good, weekStart: 0 as never })).toMatch(/week starts/);
  });

  it("rejects shift lengths outside 30 minutes to 12 hours, or off the half hour", () => {
    for (const minutes of [0, 15, 45, 750, 1440]) {
      expect(teamDefaultsProblem({ ...good, defaultShiftMinutes: minutes })).toMatch(/shift length/);
    }
  });
});

describe("reading defaults from the database", () => {
  it("uses the saved values", () => {
    expect(defaultsFromRow({ time_zone: "Europe/London", week_start: 7, default_shift_minutes: 360 })).toEqual({
      timeZone: "Europe/London",
      weekStart: 7,
      defaultShiftMinutes: 360,
    });
  });

  it("falls back field by field when a value is missing or bad", () => {
    expect(defaultsFromRow(null)).toEqual(FALLBACK_DEFAULTS);
    expect(defaultsFromRow({ time_zone: "Nowhere", week_start: 9, default_shift_minutes: 0 })).toEqual(
      FALLBACK_DEFAULTS
    );
  });
});

describe("time zone choices", () => {
  it("label zones like the Figma", () => {
    expect(timeZoneLabel("America/Los_Angeles")).toBe("Pacific Time - Los Angeles");
  });

  it("always include the team's current zone", () => {
    expect(timeZoneOptions("America/Los_Angeles").some((option) => option.value === "America/Los_Angeles")).toBe(true);
  });
});
