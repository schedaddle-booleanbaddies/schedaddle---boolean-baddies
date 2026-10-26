import type { DateTime } from "luxon";
import { selectedWeek } from "@/lib/my-week/week";
import { getCalendarAccess, type CalendarProvider } from "./calendar-access";
import { fetchGoogleTimeZone, fetchGoogleEvents } from "./google-events";
import { fetchOutlookEvents } from "./outlook-events";

/** Outlook doesn't report a time zone without an extra permission; this is the team's zone. */
export const DEFAULT_ZONE = "America/Los_Angeles";

/** One calendar event, with times already in the zone the week is shown in. */
export type CalendarEvent = {
  id: string;
  title: string;
  allDay: boolean;
  start: DateTime;
  /** Exclusive. For all-day events, midnight after the last day. */
  end: DateTime;
};

export type WeekCalendar = { weekStart: DateTime } & (
  | { status: "not-connected" }
  | { status: "error"; provider: CalendarProvider }
  | { status: "connected"; provider: CalendarProvider; events: CalendarEvent[] }
);

/**
 * A week's events from whichever calendar the user signed in with (PB-07
 * AC 2): Google Calendar for Google sign-ins, Outlook for Microsoft ones.
 * `week` is any date in the week (My Week's ?week=, PB-15 AC 4); without it,
 * this week.
 */
export async function loadWeekCalendar(week?: string): Promise<WeekCalendar> {
  const access = await getCalendarAccess();
  if (!access) return { status: "not-connected", weekStart: selectedWeek(week, DEFAULT_ZONE) };

  const { provider, accessToken } = access;
  try {
    const zone =
      provider === "google" ? ((await fetchGoogleTimeZone(accessToken)) ?? DEFAULT_ZONE) : DEFAULT_ZONE;
    const weekStart = selectedWeek(week, zone);
    const weekEnd = weekStart.plus({ weeks: 1 });

    const events =
      provider === "google"
        ? await fetchGoogleEvents(accessToken, weekStart, weekEnd)
        : await fetchOutlookEvents(accessToken, weekStart, weekEnd);

    return { status: "connected", provider, weekStart, events };
  } catch (error) {
    console.error(`Loading ${provider} calendar failed`, error);
    return { status: "error", provider, weekStart: selectedWeek(week, DEFAULT_ZONE) };
  }
}

/** Events to show on `day`: all-day events covering it, then timed events starting on it. */
export function eventsOnDay(events: CalendarEvent[], day: DateTime): CalendarEvent[] {
  return events
    .filter((event) =>
      event.allDay ? event.start <= day && day < event.end : event.start.hasSame(day, "day"),
    )
    .sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.toMillis() - b.start.toMillis());
}
