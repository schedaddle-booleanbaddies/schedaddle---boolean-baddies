import type { CalendarConnection } from "./calendar-access";

/**
 * PB-23: the Dashboard's second chance to connect a calendar.
 *
 * The reminder shows for someone signed in whose calendar isn't connected
 * (they skipped or refused it at sign-in, AC 1), until they connect it
 * (AC 3) or dismiss it (AC 4). A dismissal is a cookie in this browser
 * holding which account dismissed it, so a different account signing in on
 * the same browser still gets its own reminder. It lasts DISMISS_DAYS, then
 * the reminder offers its second chance again.
 */

export const REMINDER_COOKIE = "schedaddle-calendar-reminder-dismissed";

export const DISMISS_DAYS = 30;

/** Who a dismissal belongs to: the provider and the account's email. */
export function reminderKey(connection: Pick<CalendarConnection, "provider" | "email">): string {
  return `${connection.provider}:${connection.email ?? ""}`;
}

/** Whether the Dashboard shows the reminder, given the connection and the dismissal cookie's value. */
export function showCalendarReminder(connection: CalendarConnection | null, dismissedFor: string | undefined): boolean {
  if (!connection || connection.connected) return false;
  return dismissedFor !== reminderKey(connection);
}
