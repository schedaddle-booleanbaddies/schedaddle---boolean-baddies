"use server";

import { revalidatePath } from "next/cache";
import { getMembershipFor } from "@/lib/auth/current-user";
import { normalizeLayout, sameLayout, DEFAULT_LAYOUT, type LayoutEntry } from "@/lib/dashboard/layout";
import { getSupabase } from "@/lib/supabase/client";

/**
 * PB-14: save the signed-in member's Dashboard layout.
 *
 * Server actions can be called with a plain POST, so the layout is
 * normalized here and save_my_dashboard_layout (migration 013) checks the
 * member token and the shape again. The default layout is stored as null, so
 * a member who resets picks up cards added later with their default settings.
 */

export type SaveLayoutResult = { ok: true } | { ok: false; message: string };

export async function saveDashboardLayout(teamId: string, layout: LayoutEntry[]): Promise<SaveLayoutResult> {
  const normalized = normalizeLayout(layout);
  // The Dashboard binds the team it showed (layouts are per team membership
  // since PB-18), so switching team in another tab can't save it to another.
  const me = await getMembershipFor(teamId);
  if (!me) return { ok: false, message: "You're not on this team any more. Refresh the page." };

  const { error } = await getSupabase().rpc("save_my_dashboard_layout", {
    p_member_id: me.memberId,
    p_member_token: me.memberToken,
    p_layout: sameLayout(normalized, DEFAULT_LAYOUT) ? null : normalized,
  });

  if (error) {
    console.error("Saving dashboard layout failed:", error);
    return { ok: false, message: "Your layout didn't save. Try again." };
  }

  revalidatePath("/dashboard");
  return { ok: true };
}
