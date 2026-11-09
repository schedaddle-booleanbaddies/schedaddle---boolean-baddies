import { fetchBusyRanges } from "@/lib/booking/calendar-busy";
import { getCalendarAccess, type CalendarProvider } from "@/lib/calendar/calendar-access";
import type { TimeRange } from "@/lib/scheduling/shift-conflicts";

/** Busy times for Add Availability's conflict warnings, as plain strings for a client component. */
export type CalendarConflicts = {
  provider: CalendarProvider;
  busy: { start: string; end: string }[];
};

/**
 * PB-08: the signed-in user's calendar busy times between `from` and `to`,
 * read live (they're on the page, so their own calendar access works) and
 * never stored. Times only, never titles.
 *
 * Null when no calendar is connected (AC 3: availability works without one)
 * or the calendar can't be read, so the page never breaks over it.
 */
export async function loadCalendarConflicts(
  from: Date,
  to: Date,
  timeZone: string,
): Promise<CalendarConflicts | null> {
  const access = await getCalendarAccess();
  if (!access) return null;

  try {
    // The zone places Outlook all-day events on the right day.
    const busy = await fetchBusyRanges(access, from, to, timeZone);
    return { provider: access.provider, busy: busy.map(toStrings) };
  } catch (error) {
    console.error("Couldn't read calendar for conflict warnings:", error);
    return null;
  }
}

function toStrings(range: TimeRange) {
  return { start: range.start.toISOString(), end: range.end.toISOString() };
}
