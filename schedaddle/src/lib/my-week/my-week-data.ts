import { DateTime } from "luxon";
import { connection } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getSupabase } from "@/lib/supabase/client";
import type { MyBooking, MyShift } from "./week";

/**
 * Loads the signed-in member's published shifts and the bookings on their
 * links for one week (PB-15) through get_my_week, which checks their member
 * token (migration 016).
 */

export type MyWeekData = {
  team: { id: string; name: string; timeZone: string };
  shifts: MyShift[];
  bookings: MyBooking[];
};

type MyWeekRow = {
  team: { id: string; name: string; time_zone: string };
  shifts: { id: string; position: string; starts_at: string; ends_at: string }[];
  bookings: { id: string; starts_at: string; ends_at: string; guest_name: string; link_name: string }[];
};

/**
 * Asks for the week plus a day either side, so nothing is lost to time zone
 * differences; itemsOnDay picks out what belongs on each day.
 * Null when it can't be loaded, so the page can say so instead of crashing.
 */
export async function loadMyWeek(weekStart: DateTime): Promise<MyWeekData | null> {
  // Shifts and bookings change all the time, so never prerender.
  await connection();

  const user = await getCurrentUser();
  const { data, error } = await getSupabase().rpc("get_my_week", {
    p_member_id: user.memberId,
    p_member_token: user.memberToken,
    p_from: weekStart.minus({ days: 1 }).toUTC().toISO(),
    p_to: weekStart.plus({ days: 8 }).toUTC().toISO(),
  });

  if (error || !data) {
    console.error("Failed to load my week:", error);
    return null;
  }

  const row = data as MyWeekRow;
  return {
    team: { id: row.team.id, name: row.team.name, timeZone: row.team.time_zone },
    shifts: row.shifts.map((s) => ({
      id: s.id,
      position: s.position,
      start: DateTime.fromISO(s.starts_at),
      end: DateTime.fromISO(s.ends_at),
    })),
    bookings: row.bookings.map((b) => ({
      id: b.id,
      guestName: b.guest_name,
      linkName: b.link_name,
      start: DateTime.fromISO(b.starts_at),
      end: DateTime.fromISO(b.ends_at),
    })),
  };
}
