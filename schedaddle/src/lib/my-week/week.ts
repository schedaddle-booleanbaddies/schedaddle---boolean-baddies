import { DateTime } from "luxon";
import type { CalendarEvent } from "../calendar/week-events";
import { weekStartFor } from "../scheduling/schedule-week";

/**
 * PB-15: one member's week from one place — Schedaddle shifts, bookings on
 * their booking links, and their own calendar's events.
 *
 * Pure so the page, the Dashboard card and the tests agree on which day
 * everything lands on and in what order.
 */

export type MyShift = { id: string; position: string; start: DateTime; end: DateTime };
export type MyBooking = { id: string; guestName: string; linkName: string; start: DateTime; end: DateTime };

export type WeekItem =
  | { kind: "shift"; id: string; start: DateTime; end: DateTime; allDay: false; title: string }
  | { kind: "booking"; id: string; start: DateTime; end: DateTime; allDay: false; title: string; detail: string }
  | { kind: "event"; id: string; start: DateTime; end: DateTime; allDay: boolean; title: string };

/**
 * The Monday the `week` search param points at (any date in that week), or
 * this week's. Garbage falls back to this week rather than an error page.
 */
export function selectedWeek(week: string | undefined, zone: string): DateTime {
  return weekStartFor(week && /^\d{4}-\d{2}-\d{2}$/.test(week) ? week : undefined, zone);
}

/** `?week=` values for the week before and after, and whether this is the current week. */
export function weekNavigation(weekStart: DateTime): { previous: string; next: string; isThisWeek: boolean } {
  const thisWeek = DateTime.now().setZone(weekStart.zone).startOf("week");
  return {
    previous: weekStart.minus({ weeks: 1 }).toISODate()!,
    next: weekStart.plus({ weeks: 1 }).toISODate()!,
    isThisWeek: weekStart.hasSame(thisWeek, "day"),
  };
}

/** "Monday 13 – Sunday 19 April", or across months "Monday 27 April – Sunday 3 May". */
export function weekRangeLabel(weekStart: DateTime): string {
  const weekEnd = weekStart.plus({ days: 6 });
  if (weekStart.year !== weekEnd.year) {
    return `${weekStart.toFormat("cccc d MMMM yyyy")} – ${weekEnd.toFormat("cccc d MMMM yyyy")}`;
  }
  return weekStart.month === weekEnd.month
    ? `${weekStart.toFormat("cccc d")} – ${weekEnd.toFormat("cccc d MMMM")}`
    : `${weekStart.toFormat("cccc d MMMM")} – ${weekEnd.toFormat("cccc d MMMM")}`;
}

/** Everything on the board, with times in the zone the week is shown in. */
export function weekItems(
  shifts: MyShift[],
  bookings: MyBooking[],
  events: CalendarEvent[],
  zone: string,
): WeekItem[] {
  return [
    ...shifts.map((s): WeekItem => ({
      kind: "shift",
      id: `shift-${s.id}`,
      start: s.start.setZone(zone),
      end: s.end.setZone(zone),
      allDay: false,
      title: s.position,
    })),
    ...bookings.map((b): WeekItem => ({
      kind: "booking",
      id: `booking-${b.id}`,
      start: b.start.setZone(zone),
      end: b.end.setZone(zone),
      allDay: false,
      title: b.guestName,
      detail: b.linkName,
    })),
    ...events.map((e): WeekItem => ({
      kind: "event",
      id: `event-${e.id}`,
      start: e.start.setZone(zone),
      end: e.end.setZone(zone),
      allDay: e.allDay,
      title: e.title,
    })),
  ];
}

/**
 * What to show on `day`: all-day events covering it first, then everything
 * that starts that day by start time. A shift past midnight shows on the day
 * it starts, like the schedule (PB-05).
 */
export function itemsOnDay(items: WeekItem[], day: DateTime): WeekItem[] {
  const order = { shift: 0, booking: 1, event: 2 };
  return items
    .filter((item) => (item.allDay ? item.start <= day && day < item.end : item.start.hasSame(day, "day")))
    .sort(
      (a, b) =>
        Number(b.allDay) - Number(a.allDay) ||
        a.start.toMillis() - b.start.toMillis() ||
        order[a.kind] - order[b.kind],
    );
}

/** "09:00–12:00", or "22:00–06:00" for one that ends the next day. */
export function timeRange(item: { start: DateTime; end: DateTime }): string {
  return `${item.start.toFormat("HH:mm")}–${item.end.toFormat("HH:mm")}`;
}
