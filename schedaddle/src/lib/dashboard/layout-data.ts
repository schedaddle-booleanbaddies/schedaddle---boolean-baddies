import { connection } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getSupabase } from "@/lib/supabase/client";
import { normalizeLayout, type LayoutEntry } from "./layout";

/**
 * Loads the signed-in member's Dashboard layout (PB-14) through
 * get_my_dashboard_layout, which checks their member token (migration 013).
 *
 * Never fails the Dashboard: if the layout can't be loaded (say migration 013
 * hasn't run) the default layout is shown, and `loaded` is false so
 * Customise can warn that saving may not work.
 */
export async function loadDashboardLayout(): Promise<{ layout: LayoutEntry[]; loaded: boolean }> {
  // The layout changes between visits (AC 3), so never prerender it.
  await connection();

  const user = await getCurrentUser();
  const { data, error } = await getSupabase().rpc("get_my_dashboard_layout", {
    p_member_id: user.memberId,
    p_member_token: user.memberToken,
  });

  if (error) {
    console.error("Failed to load dashboard layout:", error);
    return { layout: normalizeLayout(null), loaded: false };
  }

  return { layout: normalizeLayout(data), loaded: true };
}
