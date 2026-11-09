import { DateTime } from "luxon";

/**
 * An Outlook all-day event's date as midnight in `timeZone`. Graph sends
 * all-day events as midnight UTC on the date, so reading them as instants
 * would move the day by the zone's offset: a Los Angeles "out of office"
 * Tuesday would cover Monday 16:00 to Tuesday 16:00 instead of Tuesday.
 * Same rule outlook-events.ts uses for My Week.
 */
export function allDayStart(graphDateTime: string, timeZone: string): Date {
  return DateTime.fromISO(graphDateTime.slice(0, 10), { zone: timeZone }).toJSDate();
}
