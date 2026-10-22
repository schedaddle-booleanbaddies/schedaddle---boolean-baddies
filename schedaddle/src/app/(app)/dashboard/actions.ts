"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/current-user";
import { normalizeLayout, sameLayout, DEFAULT_LAYOUT, type LayoutEntry } from "@/lib/dashboard/layout";
import { getSupabase } from "@/lib/supabase/client";

/**
 * PB-14: save the signed-in member's Dashboard layout.
 *
 * Server actions can be called with a plain POST, so the layout is
 * normalised here and save_my_dashboard_layout (migration 013) checks the
 * member token and the shape again. The default layout is stored as null, so
 * a member who resets picks up cards added later with their default settings.
 */

export type SaveLayoutResult = { ok: true } | { ok: false; message: string };

export async function saveDashboardLayout(layout: LayoutEntry[]): Promise<SaveLayoutResult> {
  const normalized = normalizeLayout(layout);
  const user = await getCurrentUser();

  const { error } = await getSupabase().rpc("save_my_dashboard_layout", {
    p_member_id: user.memberId,
    p_member_token: user.memberToken,
    p_layout: sameLayout(normalized, DEFAULT_LAYOUT) ? null : normalized,
  });

  if (error) {
    console.error("Saving dashboard layout failed:", error);
    return { ok: false, message: "Your layout didn't save. Try again." };
  }

  revalidatePath("/dashboard");
  return { ok: true };
}
