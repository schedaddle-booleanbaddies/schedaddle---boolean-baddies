import { connection } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getSupabase } from "@/lib/supabase/client";
import { windowsFromRows, type WeeklyWindow, type WindowRow } from "./weekly";

/**
 * Loads the signed-in member's saved availability (PB-02) through
 * get_my_availability, which checks their member token (migration 006).
 */

export type MyAvailability = {
  member: { id: string; displayName: string; title: string | null };
  team: { id: string; name: string; timeZone: string };
  windows: WeeklyWindow[];
  /** When the pattern was last saved, or null if it never has been. */
  updatedAt: string | null;
};

type AvailabilityRow = {
  member: { id: string; display_name: string; title: string | null };
  team: { id: string; name: string; time_zone: string };
  windows: WindowRow[];
  updated_at: string | null;
};

/** Null when it can't be loaded, so the page can say so instead of crashing. */
export async function loadMyAvailability(): Promise<MyAvailability | null> {
  // Saved availability changes between visits (AC 2), so never prerender it.
  await connection();

  const user = await getCurrentUser();
  const { data, error } = await getSupabase().rpc("get_my_availability", {
    p_member_id: user.memberId,
    p_member_token: user.memberToken,
  });

  if (error || !data) {
    console.error("Failed to load saved availability:", error);
    return null;
  }

  const row = data as AvailabilityRow;
  return {
    member: { id: row.member.id, displayName: row.member.display_name, title: row.member.title },
    team: { id: row.team.id, name: row.team.name, timeZone: row.team.time_zone },
    windows: windowsFromRows(row.windows),
    updatedAt: row.updated_at,
  };
}
