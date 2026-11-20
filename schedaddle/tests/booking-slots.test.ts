import { describe, expect, it } from "vitest";
import { DateTime } from "luxon";
import { bookableSlots, isValidSlug, slugify, type BookingRules } from "../src/lib/booking/slots";
import type { WeeklyWindow } from "../src/lib/availability/weekly";

const ZONE = "America/Los_Angeles";
// Monday, April 20, 2026, 08:00 in Los Angeles.
const NOW = DateTime.fromISO("2026-04-20T08:00", { zone: ZONE }).toJSDate();
const RULES: BookingRules = { durationMinutes: 30, bufferMinutes: 10, maxPerDay: null, horizonDays: 7 };

// Tuesdays 09:00–11:00.
const TUESDAY_MORNING: WeeklyWindow[] = [{ weekday: 2, startMinute: 540, endMinute: 660 }];

const at = (iso: string) => DateTime.fromISO(iso, { zone: ZONE }).toJSDate();
const times = (slots: Date[]) => slots.map((slot) => DateTime.fromJSDate(slot).setZone(ZONE).toFormat("ccc HH:mm"));

describe("bookableSlots", () => {
  it("steps through each window by length + buffer, ending inside it", () => {
    // 09:00, 09:40, 10:20 (10:20–10:50 fits); 11:00 would end after 11:00.
    expect(times(bookableSlots(TUESDAY_MORNING, ZONE, RULES, [], NOW))).toEqual([
      "Tue 09:00",
      "Tue 09:40",
      "Tue 10:20",
    ]);
  });

  it("hides slots within the buffer of an existing booking", () => {
    const busy = [{ start: at("2026-04-21T09:40"), end: at("2026-04-21T10:10"), sameLink: false }];
    // 09:00–09:30 + 10 min buffer touches 09:40 exactly: allowed. 10:20 starts 10 after 10:10: allowed.
    expect(times(bookableSlots(TUESDAY_MORNING, ZONE, RULES, busy, NOW))).toEqual(["Tue 09:00", "Tue 10:20"]);

    const tight = [{ start: at("2026-04-21T09:35"), end: at("2026-04-21T09:45"), sameLink: false }];
    expect(times(bookableSlots(TUESDAY_MORNING, ZONE, RULES, tight, NOW))).toEqual(["Tue 10:20"]);
  });

  it("only offers future slots within the horizon", () => {
    const tuesdayAt10 = at("2026-04-21T10:00");
    expect(times(bookableSlots(TUESDAY_MORNING, ZONE, RULES, [], tuesdayAt10))).toEqual([
      "Tue 10:20",
      // The horizon ends next Tuesday at 10:00, so 09:00 and 09:40 fit but 10:20 doesn't.
      "Tue 09:00",
      "Tue 09:40",
    ]);
    // From Monday 08:00, one day ahead ends before Tuesday 09:00; two days reaches it.
    expect(bookableSlots(TUESDAY_MORNING, ZONE, { ...RULES, horizonDays: 1 }, [], NOW)).toEqual([]);
    expect(bookableSlots(TUESDAY_MORNING, ZONE, { ...RULES, horizonDays: 2 }, [], NOW)).toHaveLength(3);
  });

  it("stops offering a day once this link hits its daily limit", () => {
    const busy = [{ start: at("2026-04-21T09:00"), end: at("2026-04-21T09:30"), sameLink: true }];
    expect(bookableSlots(TUESDAY_MORNING, ZONE, { ...RULES, maxPerDay: 1 }, busy, NOW)).toEqual([]);

    // Another link's booking doesn't count towards this link's limit.
    const other = [{ ...busy[0], sameLink: false }];
    expect(times(bookableSlots(TUESDAY_MORNING, ZONE, { ...RULES, maxPerDay: 1 }, other, NOW))).toEqual([
      "Tue 09:40",
      "Tue 10:20",
    ]);
  });

  it("offers nothing without saved availability", () => {
    expect(bookableSlots([], ZONE, RULES, [], NOW)).toEqual([]);
  });

  it("never offers a time someone already booked to the next visitor", () => {
    const before = times(bookableSlots(TUESDAY_MORNING, ZONE, RULES, [], NOW));
    const booked = [{ start: at("2026-04-21T09:40"), end: at("2026-04-21T10:10"), sameLink: true }];
    const after = times(bookableSlots(TUESDAY_MORNING, ZONE, RULES, booked, NOW));
    expect(before).toContain("Tue 09:40");
    expect(after).not.toContain("Tue 09:40");
    expect(after).toEqual(["Tue 09:00", "Tue 10:20"]);
  });

  it("PB-13 AC 4: hides times that clash with a shift or calendar event, with the buffer", () => {
    // A shift (or calendar busy time) 10:00–10:15 arrives as busy, not on this link.
    const shift = [{ start: at("2026-04-21T10:00"), end: at("2026-04-21T10:15"), sameLink: false }];
    // 09:40–10:10 overlaps it, and 10:20 starts inside its 10-minute buffer (10:15 + 10 = 10:25).
    expect(times(bookableSlots(TUESDAY_MORNING, ZONE, RULES, shift, NOW))).toEqual(["Tue 09:00"]);
  });
});

describe("slugify / isValidSlug", () => {
  it("turns a link name into an address", () => {
    expect(slugify("30 min chat")).toBe("30-min-chat");
    expect(slugify("  Office hours · 15 min! ")).toBe("office-hours-15-min");
    expect(isValidSlug("30min")).toBe(true);
    expect(isValidSlug("30-min-chat")).toBe(true);
    expect(isValidSlug("Bad Slug")).toBe(false);
    expect(isValidSlug("double--dash")).toBe(false);
    expect(isValidSlug("")).toBe(false);
  });
});
