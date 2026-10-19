import { DateTime } from "luxon";
import type { CalendarEvent } from "./week-events";

type GraphTime = { dateTime: string; timeZone: string };
type GraphEvent = {
  id: string;
  subject?: string;
  isAllDay?: boolean;
  isCancelled?: boolean;
  start: GraphTime;
  end: GraphTime;
};

/**
 * Events on the user's Outlook calendar between `from` and `to` (Microsoft
 * Graph calendarView, which expands repeating events). Graph is asked for UTC
 * and the times are converted to `from`'s zone.
 */
export async function fetchOutlookEvents(
  accessToken: string,
  from: DateTime,
  to: DateTime,
): Promise<CalendarEvent[]> {
  const zone = from.zoneName ?? "UTC";
  const params = new URLSearchParams({
    startDateTime: from.toUTC().toISO()!,
    endDateTime: to.toUTC().toISO()!,
    $select: "id,subject,isAllDay,isCancelled,start,end",
    $orderby: "start/dateTime",
    $top: "250",
  });

  const response = await fetch(`https://graph.microsoft.com/v1.0/me/calendarView?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}`, Prefer: 'outlook.timezone="UTC"' },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Microsoft Graph ${response.status}: ${await response.text()}`);
  const { value = [] } = (await response.json()) as { value?: GraphEvent[] };

  return value
    .filter((item) => !item.isCancelled)
    .map((item) => {
      const allDay = Boolean(item.isAllDay);
      // All-day events are whole dates, not instants: keep the date as-is
      // rather than shifting midnight UTC into the local zone.
      const parse = (time: GraphTime) =>
        allDay
          ? DateTime.fromISO(time.dateTime.slice(0, 10), { zone })
          : DateTime.fromISO(time.dateTime, { zone: "utc" }).setZone(zone);

      return {
        id: item.id,
        title: item.subject?.trim() || "(No title)",
        allDay,
        start: parse(item.start),
        end: parse(item.end),
      };
    });
}
