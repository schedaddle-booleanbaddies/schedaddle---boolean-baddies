import { DateTime } from "luxon";
import { expandWindows, type WeeklyWindow } from "../availability/weekly";

/**
 * PB-09: which start times a booking link offers.
 *
 * Mirrors book_slot in migration 011, which re-checks every rule when a guest
 * books, so the page never offers a slot the database would refuse:
 *
 *   - slots start at the beginning of each weekly window, then every
 *     length + buffer minutes, and must end inside the window
 *   - only future slots, no later than horizonDays from now
 *   - nothing within the buffer of the host's other bookings (any link)
 *   - at most maxPerDay bookings of this link per day, in the host's zone
 *
 * Pure, so it can be tested; times are Dates, days are in `zone`.
 */

export type BookingRules = {
  durationMinutes: number;
  bufferMinutes: number;
  /** Null means no daily limit. */
  maxPerDay: number | null;
  horizonDays: number;
};

/** One of the host's existing bookings. sameLink: booked through this link. */
export type BusyTime = { start: Date; end: Date; sameLink: boolean };

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export function bookableSlots(
  windows: WeeklyWindow[],
  zone: string,
  rules: BookingRules,
  busy: BusyTime[],
  now: Date,
): Date[] {
  const length = rules.durationMinutes * MINUTE;
  const buffer = rules.bufferMinutes * MINUTE;
  const step = length + buffer;
  const earliest = now.getTime();
  const latest = earliest + rules.horizonDays * DAY;

  const dayOf = (instant: Date) => DateTime.fromJSDate(instant).setZone(zone).toISODate()!;
  const bookedPerDay = new Map<string, number>();
  for (const booking of busy) {
    if (!booking.sameLink) continue;
    const day = dayOf(booking.start);
    bookedPerDay.set(day, (bookedPerDay.get(day) ?? 0) + 1);
  }

  const today = DateTime.fromJSDate(now).setZone(zone).startOf("day");
  const slots: Date[] = [];

  // One extra day either side so nothing at the horizon's edge is missed.
  for (const range of expandWindows(windows, today, rules.horizonDays + 2)) {
    for (let start = range.start.getTime(); start + length <= range.end.getTime(); start += step) {
      if (start <= earliest || start > latest) continue;

      const end = start + length;
      const clashes = busy.some(
        (booking) => booking.start.getTime() < end + buffer && booking.end.getTime() + buffer > start,
      );
      if (clashes) continue;

      const slot = new Date(start);
      if (rules.maxPerDay !== null && (bookedPerDay.get(dayOf(slot)) ?? 0) >= rules.maxPerDay) continue;

      slots.push(slot);
    }
  }

  return slots;
}

/** "30 min chat" → "30-min-chat": a starting point for the link's address. */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

/** Same rule as migration 011: lowercase letters, numbers and single dashes. */
export function isValidSlug(slug: string): boolean {
  return slug.length > 0 && slug.length <= 40 && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug);
}
