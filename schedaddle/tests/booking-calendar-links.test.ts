import { describe, expect, it } from "vitest";
import { googleCalendarUrl, icsFile, outlookCalendarUrl } from "../src/lib/booking/calendar-links";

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
