import { describe, expect, it } from "vitest";
import { reminderKey, showCalendarReminder } from "../src/lib/calendar/reminder";
import type { CalendarConnection } from "../src/lib/calendar/calendar-access";

const skipped: CalendarConnection = { provider: "google", email: "riley@example.com", connected: false };

describe("showCalendarReminder", () => {
  it("shows for someone signed in who skipped connecting a calendar (AC 1)", () => {
    expect(showCalendarReminder(skipped, undefined)).toBe(true);
  });

  it("hides once the calendar is connected (AC 3)", () => {
    expect(showCalendarReminder({ ...skipped, connected: true }, undefined)).toBe(false);
  });

  it("hides after this account dismisses it (AC 4)", () => {
    expect(showCalendarReminder(skipped, reminderKey(skipped))).toBe(false);
  });

  it("still shows for a different account on the same browser", () => {
    const other: CalendarConnection = { provider: "microsoft-entra-id", email: "maya@example.com", connected: false };
    expect(showCalendarReminder(other, reminderKey(skipped))).toBe(true);
  });

  it("doesn't show when nobody is signed in, since there's no calendar to connect yet", () => {
    expect(showCalendarReminder(null, undefined)).toBe(false);
  });

  it("keys a dismissal by provider and email, even with no email", () => {
    expect(reminderKey(skipped)).toBe("google:riley@example.com");
    expect(reminderKey({ provider: "google", email: null })).toBe("google:");
  });
});
