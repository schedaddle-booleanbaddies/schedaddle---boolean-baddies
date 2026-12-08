"use server";

import { revalidatePath } from "next/cache";
import { getMembershipFor } from "@/lib/auth/current-user";
import { getSupabase } from "@/lib/supabase/client";

/**
 * PB-20 AC 3: the host marks a time request handled, and it leaves their
 * list. resolve_time_request (migration 029) checks the request is on one of
 * this member's links.
 *
 * Bound to the team the page showed, like PB-24's and PB-17's actions, so
 * switching team in another tab can't send it to the other membership.
 */

export type ResolveRequestResult = { ok: false; message: string } | null;

export async function resolveTimeRequest(teamId: string, requestId: string): Promise<ResolveRequestResult> {
  const me = await getMembershipFor(teamId);
  if (!me) return { ok: false, message: "You're not on this team any more. Refresh the page." };

  const { error } = await getSupabase().rpc("resolve_time_request", {
    p_member_id: me.memberId,
    p_member_token: me.memberToken,
    p_request_id: requestId,
  });
  if (error) {
    // Already gone (handled in another tab, or the link was deleted): just refresh.
    if (!error.message.includes("Request not found")) {
      console.error("Failed to mark time request handled:", error);
      return { ok: false, message: "That request wasn't marked handled. Try again." };
    }
  }

  revalidatePath("/availability");
  return null;
}

export type DeleteResult = { ok: false; message: string } | null;

/**
 * Deletes one of the member's own booking links, with its bookings and time
 * requests (migration 030). Signed-in members only, so the shared demo stays
 * intact.
 */
export async function deleteBookingLink(teamId: string, linkId: string): Promise<DeleteResult> {
  const me = await getMembershipFor(teamId);
  if (!me) return { ok: false, message: "You're not on this team any more. Refresh the page." };

  const { error } = await getSupabase().rpc("delete_booking_link", {
    p_member_id: me.memberId,
    p_member_token: me.memberToken,
    p_link_id: linkId,
  });
  // Already gone (deleted in another tab): just refresh.
  if (error && !error.message.includes("Booking link not found")) {
    console.error("Failed to delete booking link:", error);
    return {
      ok: false,
      message: error.message.includes("Sign in") ? "Sign in to delete booking links." : "That link wasn't deleted. Try again.",
    };
  }

  revalidatePath("/availability");
  return null;
}
