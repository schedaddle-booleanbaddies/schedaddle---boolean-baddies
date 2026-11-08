import type { CurrentUser } from "@/lib/auth/current-user";
import { getCalendarAccess, type CalendarAccess, type CalendarProvider } from "@/lib/calendar/calendar-access";
import { getSupabase } from "@/lib/supabase/client";

/**
 * PB-13 AC 4: the host's calendar busy times, saved so booking pages can avoid
 * them (save_my_calendar_busy, migration 022).
 *
 * A guest opening a booking page can't read the host's calendar, so this
 * runs when the host opens Availability: it asks Google or Microsoft for
 * when they're busy over the next 60 days and saves the start and end of
 * each busy time. Never titles or details: Google's free/busy lookup doesn't
 * even return them, and for Outlook only the times are kept.
 */

export type BusyRange = { start: Date; end: Date };

const SYNC_DAYS = 60;
/** Re-sync at most this often, so opening Availability stays quick. */
const STALE_AFTER_MS = 10 * 60_000;

async function googleBusy(accessToken: string, from: Date, to: Date): Promise<BusyRange[]> {
  const busy: BusyRange[] = [];
  // Asked in 30-day pieces to stay well inside Google's free/busy limits.
  for (let start = from.getTime(); start < to.getTime(); start += 30 * 86_400_000) {
    const end = Math.min(start + 30 * 86_400_000, to.getTime());
    const response = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        timeMin: new Date(start).toISOString(),
        timeMax: new Date(end).toISOString(),
        items: [{ id: "primary" }],
      }),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Google free/busy ${response.status}: ${await response.text()}`);
    const json = (await response.json()) as { calendars?: { primary?: { busy?: { start: string; end: string }[] } } };
    for (const range of json.calendars?.primary?.busy ?? []) {
      busy.push({ start: new Date(range.start), end: new Date(range.end) });
    }
  }
  return busy;
}

async function outlookBusy(accessToken: string, from: Date, to: Date): Promise<BusyRange[]> {
  type GraphEvent = { showAs?: string; isCancelled?: boolean; start: { dateTime: string }; end: { dateTime: string } };
  const params = new URLSearchParams({
    startDateTime: from.toISOString(),
    endDateTime: to.toISOString(),
    $select: "start,end,showAs,isCancelled",
    $top: "500",
  });
  let url: string | undefined = `https://graph.microsoft.com/v1.0/me/calendarView?${params}`;
  const busy: BusyRange[] = [];

  // Follow Graph's paging, with a cap so one huge calendar can't stall the page.
  for (let page = 0; url && page < 10; page++) {
    const response: Response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}`, Prefer: 'outlook.timezone="UTC"' },
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Microsoft Graph ${response.status}: ${await response.text()}`);
    const json = (await response.json()) as { value?: GraphEvent[]; "@odata.nextLink"?: string };
    for (const event of json.value ?? []) {
      // "free" events (and cancelled ones) don't make the host busy.
      if (event.isCancelled || event.showAs === "free") continue;
      busy.push({ start: new Date(`${event.start.dateTime}Z`), end: new Date(`${event.end.dateTime}Z`) });
    }
    url = json["@odata.nextLink"];
  }
  return busy;
}

/** When the user is busy between `from` and `to`, from whichever calendar they connected. Times only. */
export function fetchBusyRanges(access: CalendarAccess, from: Date, to: Date): Promise<BusyRange[]> {
  return access.provider === "google"
    ? googleBusy(access.accessToken, from, to)
    : outlookBusy(access.accessToken, from, to);
}

/**
 * Saves the signed-in member's calendar busy times if they're more than ten
 * minutes old. Returns when they were last synced (now, if it just ran), or
 * the old time if it couldn't run. Never throws: a failed sync only means the
 * booking page uses the last saved times.
 */
export async function syncCalendarBusy(user: CurrentUser, syncedAt: string | null): Promise<string | null> {
  // The demo user isn't the signed-in person, so never put their calendar on it.
  if (user.isDemo) return syncedAt;
  if (syncedAt && Date.now() - Date.parse(syncedAt) < STALE_AFTER_MS) return syncedAt;

  const access = await getCalendarAccess();
  if (!access) return syncedAt;

  const from = new Date();
  const to = new Date(from.getTime() + SYNC_DAYS * 86_400_000);
  try {
    const busy = await fetchBusyRanges(access, from, to);

    const { error } = await getSupabase().rpc("save_my_calendar_busy", {
      p_member_id: user.memberId,
      p_member_token: user.memberToken,
      p_provider: access.provider satisfies CalendarProvider,
      p_from: from.toISOString(),
      p_to: to.toISOString(),
      p_busy: busy.slice(0, 3000).map((range) => ({
        starts_at: range.start.toISOString(),
        ends_at: range.end.toISOString(),
      })),
    });
    if (error) throw error;
    return new Date().toISOString();
  } catch (error) {
    console.error("Calendar busy sync failed:", error);
    return syncedAt;
  }
}
