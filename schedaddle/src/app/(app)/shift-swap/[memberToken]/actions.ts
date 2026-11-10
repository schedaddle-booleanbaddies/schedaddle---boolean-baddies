"use server";

import { refresh } from "next/cache";
import { getMembershipFor } from "@/lib/auth/current-user";
import { getSupabase } from "@/lib/supabase/client";
import { looksLikeId } from "@/lib/scheduling/schedule-data";
import { americanMessage } from "@/lib/text/american";

/**
 * PB-06 actions for a team member. Like the PB-05 actions, these trust
 * nothing from the page: each passes the member's token to a database
 * function that checks who they are and whether the step is allowed
 * (migration 004).
 *
 * Two ways in:
 *   - requestSwap / answerSwap / cancelSwap take the token from a private
 *     member link (/shift-swap/<token>), for members without an account.
 *   - The *ForTeam versions are for /shift-swap, the signed-in member's own
 *     page. The page binds only the team; the token is looked up here on
 *     the server, so it never appears in the address bar, history or logs.
 */

export type SwapActionResult = { ok: boolean; message: string } | null;

const BAD_LINK: SwapActionResult = {
  ok: false,
  message: "This swap link isn't valid. Ask your manager for a new one.",
};

/** Messages raised by migration 004 that are safe and useful to show. */
const KNOWN_ERRORS = [
  "Give a reason",
  "Reason cannot be longer",
  "That shift is not yours",
  "Pick a teammate",
  "Only published shifts",
  "already started",
  "already in a swap request",
  "Too many open swap requests",
  "no longer waiting for you",
  "can no longer be cancelled",
];

function failure(error: { message: string }): SwapActionResult {
  if (error.message.includes("Member not found")) return BAD_LINK;
  const known = KNOWN_ERRORS.find((text) => error.message.includes(text));
  if (!known) console.error("Swap update failed:", error);
  return { ok: false, message: known ? `${americanMessage(error.message)}.` : "That didn't save. Try again." };
}

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** AC 1: saves the request as waiting for the teammate. */
export async function requestSwap(
  memberToken: string,
  _previous: SwapActionResult,
  formData: FormData,
): Promise<SwapActionResult> {
  const myShiftId = field(formData, "myShiftId");
  const theirShiftId = field(formData, "theirShiftId");
  const reason = field(formData, "reason");

  if (!looksLikeId(memberToken)) return BAD_LINK;
  if (!looksLikeId(myShiftId) || !looksLikeId(theirShiftId)) {
    return { ok: false, message: "Pick one of your shifts and one of a teammate's." };
  }
  if (!reason) return { ok: false, message: "Give a reason for the swap." };

  const { error } = await getSupabase().rpc("request_swap", {
    p_member_token: memberToken,
    p_my_shift_id: myShiftId,
    p_their_shift_id: theirShiftId,
    p_reason: reason,
  });
  if (error) return failure(error);

  refresh();
  return { ok: true, message: "Swap request sent." };
}

/** AC 2: the teammate's answer. Approving passes it to the manager. */
export async function answerSwap(
  memberToken: string,
  _previous: SwapActionResult,
  formData: FormData,
): Promise<SwapActionResult> {
  const swapId = field(formData, "swapId");
  const approve = field(formData, "decision") === "approve";
  if (!looksLikeId(memberToken)) return BAD_LINK;
  if (!looksLikeId(swapId)) return { ok: false, message: "That request couldn't be found." };

  const { error } = await getSupabase().rpc("answer_swap", {
    p_member_token: memberToken,
    p_swap_id: swapId,
    p_approve: approve,
  });
  if (error) return failure(error);

  refresh();
  return { ok: true, message: approve ? "Approved. It's with the manager now." : "Declined." };
}

export async function cancelSwap(
  memberToken: string,
  _previous: SwapActionResult,
  formData: FormData,
): Promise<SwapActionResult> {
  const swapId = field(formData, "swapId");
  if (!looksLikeId(memberToken)) return BAD_LINK;
  if (!looksLikeId(swapId)) return { ok: false, message: "That request couldn't be found." };

  const { error } = await getSupabase().rpc("cancel_swap", {
    p_member_token: memberToken,
    p_swap_id: swapId,
  });
  if (error) return failure(error);

  refresh();
  return { ok: true, message: "Canceled." };
}

const NOT_ON_TEAM: SwapActionResult = {
  ok: false,
  message: "You're not on this team any more. Refresh the page.",
};

/** The current user's member token on `teamId`, found on the server. Null if they aren't on it. */
async function myTokenOn(teamId: string): Promise<string | null> {
  if (!looksLikeId(teamId)) return null;
  return (await getMembershipFor(teamId))?.memberToken ?? null;
}

export async function requestSwapForTeam(
  teamId: string,
  previous: SwapActionResult,
  formData: FormData,
): Promise<SwapActionResult> {
  const token = await myTokenOn(teamId);
  return token ? requestSwap(token, previous, formData) : NOT_ON_TEAM;
}

export async function answerSwapForTeam(
  teamId: string,
  previous: SwapActionResult,
  formData: FormData,
): Promise<SwapActionResult> {
  const token = await myTokenOn(teamId);
  return token ? answerSwap(token, previous, formData) : NOT_ON_TEAM;
}

export async function cancelSwapForTeam(
  teamId: string,
  previous: SwapActionResult,
  formData: FormData,
): Promise<SwapActionResult> {
  const token = await myTokenOn(teamId);
  return token ? cancelSwap(token, previous, formData) : NOT_ON_TEAM;
}
