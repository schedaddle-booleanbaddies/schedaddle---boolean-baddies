import { connection } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getSignedInName } from "@/lib/auth/display-user";
import { windowsFromRows, type WeeklyWindow, type WindowRow } from "@/lib/availability/weekly";
import { looksLikeId } from "@/lib/scheduling/schedule-data";
import { getSupabase } from "@/lib/supabase/client";
import { syncCalendarBusy } from "./calendar-busy";
import type { BookingRules, BusyTime } from "./slots";
import { timeRequestsFromRows, type TimeRequest } from "./time-requests";

/**
 * PB-09 booking links, through the functions in migration 011. Member reads
 * check the member token (the current-user stand-in); the public booking page
 * and confirmation need no account.
 */

/** The public address of a link, e.g. /book/riley/30min. */
export function bookingPath(handle: string, slug: string): string {
  return `/book/${handle}/${slug}`;
}

export type BookingLinkSummary = BookingRules & {
  id: string;
  handle: string;
  slug: string;
  name: string;
  bookedThisWeek: number;
  /** Hide times that clash with the host's shifts or calendar (PB-13 AC 4). */
  blockConflicts: boolean;
};

export type MyBookingLinks = {
  /** The handle the member's links use (or a new one would). */
  handle: string;
  links: BookingLinkSummary[];
  /** When the host's calendar busy times were last saved; null if never. */
  calendarSyncedAt: string | null;
};

type RulesRow = {
  duration_minutes: number;
  buffer_minutes: number;
  max_per_day: number | null;
  horizon_days: number;
};

function rulesFromRow(row: RulesRow): BookingRules {
  return {
    durationMinutes: row.duration_minutes,
    bufferMinutes: row.buffer_minutes,
    maxPerDay: row.max_per_day,
    horizonDays: row.horizon_days,
  };
}

/** Null when it can't be loaded (for example before migration 011 has run). */
export async function loadMyBookingLinks(): Promise<MyBookingLinks | null> {
  await connection();

  const [user, hostName] = await Promise.all([getCurrentUser(), getSignedInName()]);
  const { data, error } = await getSupabase().rpc("get_my_booking_links", {
    p_member_id: user.memberId,
    p_member_token: user.memberToken,
    // So the address shown for a new link uses the signed-in name (migration 012).
    p_host_name: hostName,
  });

  if (error || !data) {
    console.error("Failed to load booking links:", error);
    return null;
  }

  const row = data as {
    handle: string;
    calendar_synced_at?: string | null;
    links: (RulesRow & {
      id: string;
      handle: string;
      slug: string;
      name: string;
      booked_this_week: number;
      block_conflicts?: boolean;
    })[];
  };

  // PB-13: refresh the calendar busy times booking pages avoid (at most every ten minutes).
  const calendarSyncedAt = await syncCalendarBusy(user, row.calendar_synced_at ?? null);

  return {
    handle: row.handle,
    calendarSyncedAt,
    links: row.links.map((link) => ({
      ...rulesFromRow(link),
      id: link.id,
      handle: link.handle,
      slug: link.slug,
      name: link.name,
      bookedThisWeek: Number(link.booked_this_week),
      blockConflicts: link.block_conflicts ?? true,
    })),
  };
}

export type BookingPage = {
  handle: string;
  slug: string;
  name: string;
  rules: BookingRules;
  hostName: string;
  timeZone: string;
  windows: WeeklyWindow[];
  busy: BusyTime[];
};

/** "not-found" for an unknown address; null when the database can't be reached. */
export async function loadBookingPage(handle: string, slug: string): Promise<BookingPage | "not-found" | null> {
  await connection();

  const { data, error } = await getSupabase().rpc("get_booking_page", { p_handle: handle, p_slug: slug });
  if (error) {
    console.error("Failed to load booking page:", error);
    return null;
  }
  if (!data) return "not-found";

  const row = data as {
    link: RulesRow & { handle: string; slug: string; name: string };
    host: { display_name: string };
    time_zone: string;
    windows: WindowRow[];
    busy: { starts_at: string; ends_at: string; same_link: boolean }[];
  };
  return {
    handle: row.link.handle,
    slug: row.link.slug,
    name: row.link.name,
    rules: rulesFromRow(row.link),
    hostName: row.host.display_name,
    timeZone: row.time_zone,
    windows: windowsFromRows(row.windows),
    busy: row.busy.map((b) => ({ start: new Date(b.starts_at), end: new Date(b.ends_at), sameLink: b.same_link })),
  };
}

export type BookingConfirmation = {
  start: Date;
  end: Date;
  guestName: string;
  linkName: string;
  handle: string;
  slug: string;
  durationMinutes: number;
  hostName: string;
  timeZone: string;
};

export async function loadBookingConfirmation(bookingId: string): Promise<BookingConfirmation | null> {
  if (!looksLikeId(bookingId)) return null;
  await connection();

  const { data, error } = await getSupabase().rpc("get_booking_confirmation", { p_booking_id: bookingId });
  if (error || !data) {
    if (error) console.error("Failed to load booking:", error);
    return null;
  }

  const row = data as {
    starts_at: string;
    ends_at: string;
    guest_name: string;
    link: { name: string; handle: string; slug: string; duration_minutes: number };
    host: { display_name: string };
    time_zone: string;
  };
  return {
    start: new Date(row.starts_at),
    end: new Date(row.ends_at),
    guestName: row.guest_name,
    linkName: row.link.name,
    handle: row.link.handle,
    slug: row.link.slug,
    durationMinutes: row.link.duration_minutes,
    hostName: row.host.display_name,
    timeZone: row.time_zone,
  };
}

/**
 * PB-20: the member's pending time requests across their links (migration
 * 029), newest first. Null when they can't be loaded (for example before 029
 * has run), so the rest of the page still works.
 */
export async function loadMyTimeRequests(): Promise<TimeRequest[] | null> {
  await connection();
  const user = await getCurrentUser();
  const { data, error } = await getSupabase().rpc("get_my_time_requests", {
    p_member_id: user.memberId,
    p_member_token: user.memberToken,
  });
  if (error) {
    console.error("Failed to load time requests:", error);
    return null;
  }
  return timeRequestsFromRows(data);
}
