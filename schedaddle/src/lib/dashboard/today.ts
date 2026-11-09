import type { DateTime } from "luxon";

/**
 * The Dashboard's greeting and calendar for today (Figma 6:2), instead of the
 * Figma's sample "Friday, 17 April" and April 2026. Pure so they're tested.
 */

/** "Good Morning" before noon, "Good Afternoon" until 17:00, then "Good Evening". */
export function greetingFor(now: DateTime): string {
  if (now.hour < 12) return "Good Morning";
  if (now.hour < 17) return "Good Afternoon";
  return "Good Evening";
}

/** "Sunday, 8 November". */
export function todayLabel(now: DateTime): string {
  return now.toFormat("cccc, d MMMM");
}

/**
 * The month containing `today` as weeks of day numbers, Sunday first as the
 * card's S M T W T F S header reads. Days outside the month are null.
 */
export function monthWeeks(today: DateTime): (number | null)[][] {
  const first = today.startOf("month");
  // Luxon weekdays are Monday 1 ... Sunday 7; the card starts on Sunday.
  const blanks = first.weekday % 7;
  const cells: (number | null)[] = [
    ...Array.from({ length: blanks }, () => null),
    ...Array.from({ length: first.daysInMonth ?? 30 }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}
