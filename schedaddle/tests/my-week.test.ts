import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import {
  itemsOnDay,
  selectedWeek,
  timeRange,
  weekItems,
  weekNavigation,
  weekRangeLabel,
  type MyBooking,
  type MyShift,
} from "../src/lib/my-week/week";
import type { CalendarEvent } from "../src/lib/calendar/week-events";

const zone = "America/Los_Angeles";
const at = (iso: string) => DateTime.fromISO(iso, { zone });
/** Mon, April 13, 2026, the Figma's week. */
const monday = at("2026-04-13T00:00");

const shifts: MyShift[] = [
  { id: "s1", position: "Front Desk", start: at("2026-04-13T09:00"), end: at("2026-04-13T12:00") },
  // Overnight: shows on the Friday it starts.
  { id: "s2", position: "Night Desk", start: at("2026-04-17T22:00"), end: at("2026-04-18T06:00") },
];
const bookings: MyBooking[] = [
  { id: "b1", guestName: "Sam Lee", linkName: "30 min chat", start: at("2026-04-13T09:00"), end: at("2026-04-13T09:30") },
];
const events: CalendarEvent[] = [
  { id: "e1", title: "Standup", allDay: false, start: at("2026-04-13T09:15"), end: at("2026-04-13T09:30") },
  { id: "e2", title: "Conference", allDay: true, start: at("2026-04-13T00:00"), end: at("2026-04-15T00:00") },
];

describe("selectedWeek (PB-15 AC 4)", () => {
  it("is the Monday of the week containing the date", () => {
    expect(selectedWeek("2026-04-16", zone).toISODate()).toBe("2026-04-13");
    expect(selectedWeek("2026-04-13", zone).toISODate()).toBe("2026-04-13");
    expect(selectedWeek("2026-04-19", zone).toISODate()).toBe("2026-04-13");
  });

  it("falls back to this week for a missing or bad date", () => {
    const thisWeek = DateTime.now().setZone(zone).startOf("week").toISODate();
    expect(selectedWeek(undefined, zone).toISODate()).toBe(thisWeek);
    expect(selectedWeek("next tuesday", zone).toISODate()).toBe(thisWeek);
    expect(selectedWeek("2026-13-45", zone).toISODate()).toBe(thisWeek);
  });

  it("links to the weeks either side", () => {
    expect(weekNavigation(monday)).toMatchObject({ previous: "2026-04-06", next: "2026-04-20", isThisWeek: false });
    expect(weekNavigation(DateTime.now().setZone(zone).startOf("week")).isThisWeek).toBe(true);
  });

  it("crosses into a new year", () => {
    expect(weekNavigation(at("2026-12-28T00:00")).next).toBe("2027-01-04");
  });
});

describe("itemsOnDay", () => {
  const items = weekItems(shifts, bookings, events, zone);

  it("puts shifts (AC 1), bookings (AC 2) and calendar events (AC 3) on the same day, by time", () => {
    expect(itemsOnDay(items, monday).map((item) => item.id)).toEqual([
      "event-e2", // all day first
      "shift-s1",
      "booking-b1", // same start as the shift: shift, then booking
      "event-e1",
    ]);
  });

  it("shows an all-day event on every day it covers", () => {
    expect(itemsOnDay(items, at("2026-04-14T00:00")).map((item) => item.id)).toEqual(["event-e2"]);
    expect(itemsOnDay(items, at("2026-04-15T00:00"))).toEqual([]);
  });

  it("shows an overnight shift on the day it starts", () => {
    expect(itemsOnDay(items, at("2026-04-17T00:00")).map((item) => item.id)).toEqual(["shift-s2"]);
    expect(itemsOnDay(items, at("2026-04-18T00:00"))).toEqual([]);
  });

  it("places items by the zone the week is shown in", () => {
    // 01:00 UTC Tuesday is still Monday evening in Los Angeles.
    const utc: MyShift = {
      id: "s3",
      position: "Late",
      start: DateTime.fromISO("2026-04-14T01:00", { zone: "utc" }),
      end: DateTime.fromISO("2026-04-14T03:00", { zone: "utc" }),
    };
    const late = weekItems([utc], [], [], zone);
    expect(itemsOnDay(late, monday).map((item) => item.id)).toEqual(["shift-s3"]);
    expect(timeRange(late[0]!)).toBe("18:00–20:00");
  });
});

describe("labels", () => {
  it("formats times in 24-hour", () => {
    expect(timeRange({ start: at("2026-04-17T22:00"), end: at("2026-04-18T06:00") })).toBe("22:00–06:00");
  });

  it("describes the week like the Figma", () => {
    expect(weekRangeLabel(monday)).toBe("Monday, April 13 – Sunday, April 19");
    expect(weekRangeLabel(at("2026-04-27T00:00"))).toBe("Monday, April 27 – Sunday, May 3");
    expect(weekRangeLabel(at("2026-12-28T00:00"))).toBe("Monday, December 28, 2026 – Sunday, January 3, 2027");
  });
});
