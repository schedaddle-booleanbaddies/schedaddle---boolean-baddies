"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { getCalendarConnection } from "./calendar-access";
import { DISMISS_DAYS, REMINDER_COOKIE, reminderKey } from "./reminder";

/**
 * PB-23 AC 4: dismiss the Dashboard's connect-a-calendar reminder for the
 * signed-in account. Server actions can be called with a plain POST, so the
 * account comes from the session, not from the page.
 */
export async function dismissCalendarReminder(): Promise<{ ok: boolean }> {
  const connection = await getCalendarConnection();
  if (!connection) return { ok: false };

  (await cookies()).set(REMINDER_COOKIE, reminderKey(connection), {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: DISMISS_DAYS * 24 * 60 * 60,
  });
  refresh();
  return { ok: true };
}
