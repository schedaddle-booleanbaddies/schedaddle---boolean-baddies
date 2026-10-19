import { DateTime } from "luxon";
import type { CalendarEvent } from "./week-events";

const API = "https://www.googleapis.com/calendar/v3/calendars/primary";

type GoogleTime = { dateTime?: string; date?: string };
type GoogleEvent = { id: string; summary?: string; status?: string; start: GoogleTime; end: GoogleTime };

async function get<T>(url: string, accessToken: string): Promise<T> {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Google Calendar ${response.status}: ${await response.text()}`);
  return (await response.json()) as T;
}

/** The time zone set on the user's primary Google calendar, e.g. "America/Los_Angeles". */
export async function fetchGoogleTimeZone(accessToken: string): Promise<string | null> {
  const calendar = await get<{ timeZone?: string }>(API, accessToken);
  return calendar.timeZone ?? null;
}

/** Events on the primary calendar between `from` and `to`, in `from`'s zone. */
export async function fetchGoogleEvents(
  accessToken: string,
  from: DateTime,
  to: DateTime,
): Promise<CalendarEvent[]> {
  const zone = from.zoneName ?? "UTC";
  const params = new URLSearchParams({
    timeMin: from.toISO()!,
    timeMax: to.toISO()!,
    timeZone: zone,
    singleEvents: "true", // expand repeating events into each occurrence
    orderBy: "startTime",
    maxResults: "250",
  });
  const { items = [] } = await get<{ items?: GoogleEvent[] }>(`${API}/events?${params}`, accessToken);

  return items
    .filter((item) => item.status !== "cancelled")
    .map((item) => {
      // All-day events have a `date` ("2026-04-14"); timed ones a `dateTime`.
      const allDay = Boolean(item.start.date);
      const parse = (time: GoogleTime) =>
        time.date ? DateTime.fromISO(time.date, { zone }) : DateTime.fromISO(time.dateTime!).setZone(zone);

      return {
        id: item.id,
        title: item.summary?.trim() || "(No title)",
        allDay,
        start: parse(item.start),
        end: parse(item.end),
      };
    });
}
