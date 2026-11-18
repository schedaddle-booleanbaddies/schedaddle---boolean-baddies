import { describe, expect, it } from "vitest";
import { googleCalendarUrl, icsFile, outlookCalendarUrl } from "../src/lib/calendar/calendar-links";
import { buildGrid, cellRange } from "../src/lib/scheduling/event-grid";

const EVENT = {
  id: "b1",
  title: "30 min chat with Riley Chen",
  description: "Booked through Schedaddle; see you then.",
  start: new Date("2026-04-21T17:20:00Z"),
  end: new Date("2026-04-21T17:50:00Z"),
};

describe("calendar links", () => {
  it("pre-fills a Google Calendar event in UTC", () => {
    const url = new URL(googleCalendarUrl(EVENT));
    expect(url.searchParams.get("action")).toBe("TEMPLATE");
    expect(url.searchParams.get("dates")).toBe("20260421T172000Z/20260421T175000Z");
    expect(url.searchParams.get("text")).toBe(EVENT.title);
  });

  it("pre-fills an Outlook event", () => {
    const url = new URL(outlookCalendarUrl(EVENT));
    expect(url.searchParams.get("startdt")).toBe("2026-04-21T17:20:00.000Z");
    expect(url.searchParams.get("subject")).toBe(EVENT.title);
  });

  it("writes a valid .ics event with escaped text and CRLF lines", () => {
    const ics = icsFile(EVENT, new Date("2026-04-20T00:00:00Z"));
    expect(ics).toContain("DTSTART:20260421T172000Z\r\n");
    expect(ics).toContain("DTEND:20260421T175000Z\r\n");
    expect(ics).toContain("DESCRIPTION:Booked through Schedaddle\\; see you then.\r\n");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
  });
});

/**
 * PB-22: the poll's best time, added to a calendar. The grid gives the slot's
 * real start and end, so what a calendar receives has to match the slot the
 * results screen named.
 */
describe("add a poll's best time to a calendar", () => {
  const grid = buildGrid({
    startDate: "2026-04-20",
    endDate: "2026-04-24",
    dayStartHour: 9,
    dayEndHour: 17,
    slotMinutes: 30,
    timeZone: "America/Los_Angeles",
  });
  // Tue 21 April, the third slot of the day: 10:00–10:30 Pacific (17:00Z).
  const bestTime = {
    id: "2026-04-21-600",
    title: "Sprint planning",
    description: "The time that works for the most people.",
    ...cellRange(grid, 1, 2),
  };

  it("carries the slot's title, date, start and end to Google Calendar (AC 2, AC 3)", () => {
    const url = new URL(googleCalendarUrl(bestTime));
    expect(url.searchParams.get("text")).toBe("Sprint planning");
    expect(url.searchParams.get("dates")).toBe("20260421T170000Z/20260421T173000Z");
  });

  it("carries the slot's title, start and end to Outlook (AC 2, AC 3)", () => {
    const url = new URL(outlookCalendarUrl(bestTime));
    expect(url.searchParams.get("subject")).toBe("Sprint planning");
    expect(url.searchParams.get("startdt")).toBe("2026-04-21T17:00:00.000Z");
    expect(url.searchParams.get("enddt")).toBe("2026-04-21T17:30:00.000Z");
  });

  it("exports the slot as a valid .ics file (AC 4)", () => {
    const ics = icsFile(bestTime, new Date("2026-04-20T00:00:00Z"));
    expect(ics).toContain("SUMMARY:Sprint planning\r\n");
    expect(ics).toContain("DTSTART:20260421T170000Z\r\n");
    expect(ics).toContain("DTEND:20260421T173000Z\r\n");
    expect(ics).toContain("UID:2026-04-21-600@schedaddle\r\n");
    expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
  });
});
