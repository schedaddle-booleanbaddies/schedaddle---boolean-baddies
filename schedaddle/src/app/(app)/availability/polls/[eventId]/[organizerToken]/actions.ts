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
