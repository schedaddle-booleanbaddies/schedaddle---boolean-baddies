"use server";

import { refresh } from "next/cache";
import { looksLikeId } from "@/lib/scheduling/schedule-data";
import { getSupabase } from "@/lib/supabase/client";

/**
 * PB-04 AC 3: close a poll early. close_poll checks the organizer token
 * (migration 007), so this doesn't trust the page.
 */

export type ClosePollResult = { ok: boolean; message: string } | null;

export async function closePoll(eventId: string, organizerToken: string): Promise<ClosePollResult> {
  if (!looksLikeId(eventId) || !looksLikeId(organizerToken)) {
    return { ok: false, message: "This poll link isn't valid." };
  }

  const { error } = await getSupabase().rpc("close_poll", {
    p_event_id: eventId,
    p_organizer_token: organizerToken,
  });
  if (error) {
    if (!error.message.includes("Poll not found")) console.error("Closing poll failed:", error);
    return { ok: false, message: "The poll couldn't be closed. Try again." };
  }

  refresh();
  return { ok: true, message: "Poll closed. Answers already in are kept." };
}

/** Results (Figma 57:2): mark someone Required or Optional. set_poll_invitee_required checks the token (009). */
export async function setInviteeRequired(
  eventId: string,
  organizerToken: string,
  memberId: string,
  isRequired: boolean,
): Promise<{ ok: boolean; message: string }> {
  if (!looksLikeId(eventId) || !looksLikeId(organizerToken) || !looksLikeId(memberId)) {
    return { ok: false, message: "This poll link isn't valid." };
  }

  const { error } = await getSupabase().rpc("set_poll_invitee_required", {
    p_event_id: eventId,
    p_organizer_token: organizerToken,
    p_member_id: memberId,
    p_is_required: isRequired,
  });
  if (error) {
    console.error("Changing priority failed:", error);
    return { ok: false, message: "That didn't change. Try again." };
  }

  refresh();
  return { ok: true, message: isRequired ? "Marked required." : "Marked optional." };
}
