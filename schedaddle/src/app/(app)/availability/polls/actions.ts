"use server";

import { revalidatePath } from "next/cache";
import type { DeleteResult } from "@/app/(app)/availability/booking-links/actions";
import { getMembershipFor } from "@/lib/auth/current-user";
import { getSupabase } from "@/lib/supabase/client";

/**
 * Deletes a team poll the member created, with everyone's answers
 * (migration 030). Signed-in members only, so the shared demo stays intact.
 *
 * Bound to the team the page showed, so switching team in another tab can't
 * send it to the other membership.
 */
export async function deletePoll(teamId: string, pollId: string): Promise<DeleteResult> {
  const me = await getMembershipFor(teamId);
  if (!me) return { ok: false, message: "You're not on this team any more. Refresh the page." };

  const { error } = await getSupabase().rpc("delete_poll", {
    p_member_id: me.memberId,
    p_member_token: me.memberToken,
    p_poll_id: pollId,
  });
  // Already gone (deleted in another tab): just refresh.
  if (error && !error.message.includes("Poll not found")) {
    console.error("Failed to delete poll:", error);
    return {
      ok: false,
      message: error.message.includes("Sign in") ? "Sign in to delete polls." : "That poll wasn't deleted. Try again.",
    };
  }

  revalidatePath("/availability");
  return null;
}
