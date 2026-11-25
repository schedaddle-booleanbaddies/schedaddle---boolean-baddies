import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import {
  describePollDates,
  pollDays,
  prefillFromSaved,
  rangeFromInputs,
  upcomingWeeks,
  validatePollRanges,
  type PollBounds,
} from "../src/lib/polls/polls";

const ZONE = "America/Los_Angeles";

/** Monday, October 19 – Sunday, October 25, 2026, 8 AM – 6 PM Pacific. */
const poll: PollBounds = {
  startDate: "2026-10-19",
  endDate: "2026-10-25",
  earliestMinute: 8 * 60,
  latestMinute: 18 * 60,
  timeZone: ZONE,
};

const local = (date: string, time: string) => DateTime.fromISO(`${date}T${time}`, { zone: ZONE }).toJSDate();
const range = (date: string, from: string, to: string) => ({ start: local(date, from), end: local(date, to) });
const show = (r: { start: Date; end: Date }) =>
  `${DateTime.fromJSDate(r.start, { zone: ZONE }).toFormat("ccc HH:mm")}-${DateTime.fromJSDate(r.end, { zone: ZONE }).toFormat("HH:mm")}`;

describe("poll days", () => {
  it("lists every day the poll covers", () => {
    expect(pollDays(poll).map((day) => day.toFormat("ccc d"))).toEqual([
      "Mon 19", "Tue 20", "Wed 21", "Thu 22", "Fri 23", "Sat 24", "Sun 25",
    ]);
  });

  it("describes the dates", () => {
    expect(describePollDates(poll)).toBe("Mon, October 19 – Sun, October 25");
    expect(describePollDates({ ...poll, startDate: "2026-10-26", endDate: "2026-11-01" })).toBe(
      "Mon, October 26 – Sun, November 1",
    );
  });
});

describe("rangeFromInputs", () => {
  it("reads a day and two times in the team's zone", () => {
    expect(rangeFromInputs("2026-10-20", "09:00", "12:00", ZONE)).toEqual(range("2026-10-20", "09:00", "12:00"));
  });

  it("returns null when a time is missing", () => {
    expect(rangeFromInputs("2026-10-20", "", "12:00", ZONE)).toBeNull();
  });
});

describe("validatePollRanges", () => {
  it("accepts ranges inside the poll", () => {
    expect(validatePollRanges([range("2026-10-20", "09:00", "12:00"), range("2026-10-21", "08:00", "18:00")], poll)).toBeNull();
  });

  it("accepts an empty answer: none of these times work", () => {
    expect(validatePollRanges([], poll)).toBeNull();
  });

  it("rejects times outside the poll's hours", () => {
    expect(validatePollRanges([range("2026-10-20", "07:00", "09:00")], poll)).toMatch(/between 08:00 and 18:00/);
    expect(validatePollRanges([range("2026-10-20", "17:00", "19:00")], poll)).toMatch(/between/);
  });

  it("rejects days the poll doesn't ask about", () => {
    expect(validatePollRanges([range("2026-10-26", "09:00", "10:00")], poll)).toMatch(/day this poll/);
  });

  it("rejects overlapping blocks", () => {
    expect(
      validatePollRanges([range("2026-10-20", "09:00", "12:00"), range("2026-10-20", "11:00", "13:00")], poll),
    ).toMatch(/overlap/);
  });

  it("rejects a block that ends before it starts", () => {
    expect(validatePollRanges([range("2026-10-20", "12:00", "09:00")], poll)).toMatch(/end after it starts/);
  });
});

describe("prefillFromSaved", () => {
  it("places saved hours on the poll's days and trims them to its hours", () => {
    const saved = [
      { weekday: 2 as const, startMinute: 6 * 60, endMinute: 12 * 60 }, // Tue 6–12, trimmed to 8–12
      { weekday: 4 as const, startMinute: 16 * 60, endMinute: 22 * 60 }, // Thu 4–10 PM, trimmed to 4–6 PM
      { weekday: 6 as const, startMinute: 19 * 60, endMinute: 21 * 60 }, // Sat evening, outside the hours
    ];
    expect(prefillFromSaved(saved, poll).map(show)).toEqual(["Tue 08:00-12:00", "Thu 16:00-18:00"]);
  });

  it("only uses days the poll covers", () => {
    const short = { ...poll, startDate: "2026-10-19", endDate: "2026-10-21" };
    const saved = [1, 2, 3, 4, 5].map((weekday) => ({ weekday: weekday as 1, startMinute: 9 * 60, endMinute: 10 * 60 }));
    expect(prefillFromSaved(saved, short).map(show)).toEqual(["Mon 09:00-10:00", "Tue 09:00-10:00", "Wed 09:00-10:00"]);
  });

  it("produces an answer that passes validation", () => {
    const saved = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday: weekday as 1, startMinute: 0, endMinute: 1440 }));
    expect(validatePollRanges(prefillFromSaved(saved, poll), poll)).toBeNull();
  });
});

describe("upcomingWeeks", () => {
  it("offers weeks starting the Monday after now, in the team's zone", () => {
    // Wednesday, October 14, 2026.
    const weeks = upcomingWeeks(ZONE, DateTime.fromISO("2026-10-14T12:00", { zone: ZONE }), 2);
    expect(weeks).toEqual([
      { value: "2026-10-19", label: "Mon, October 19 – Sun, October 25" },
      { value: "2026-10-26", label: "Mon, October 26 – Sun, November 1" },
    ]);
  });
});
