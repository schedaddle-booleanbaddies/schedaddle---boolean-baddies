"use server";

import { refresh } from "next/cache";
import { loadInvitePoll } from "@/lib/polls/poll-data";
import { validatePollRanges } from "@/lib/polls/polls";
import { getSupabase } from "@/lib/supabase/client";
import type { TimeRange } from "@/lib/scheduling/shift-conflicts";

/**
 * PB-04 AC 1: answer a poll from a personal invite link, no account needed.
 *
 * Server actions can be called with a plain POST, so this re-checks the
 * answer against the poll, and submit_poll_response checks it again and
 * refuses closed polls (AC 3, migration 007).
 */

export type SubmitResult = { ok: boolean; message: string } | null;

/** Messages raised by migration 007 that are safe and useful to show. */
const KNOWN_ERRORS = [
  "This poll is closed",
  "Time range is outside the poll",
  "Availability ranges overlap",
  "Too many availability ranges",
];

function readRanges(raw: FormDataEntryValue | null): TimeRange[] | null {
  if (typeof raw !== "string") return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed)) return null;

  const ranges: TimeRange[] = [];
  for (const item of parsed) {
    if (typeof item !== "object" || item === null) return null;
    const { start, end } = item as Record<string, unknown>;
    if (typeof start !== "string" || typeof end !== "string") return null;
    const range = { start: new Date(start), end: new Date(end) };
    if (Number.isNaN(range.start.getTime()) || Number.isNaN(range.end.getTime())) return null;
    ranges.push(range);
  }
  return ranges;
}

export async function submitPollResponse(
  inviteToken: string,
  _previous: SubmitResult,
  formData: FormData,
): Promise<SubmitResult> {
  const invite = await loadInvitePoll(inviteToken);
  if (!invite) return { ok: false, message: "This poll link isn't valid. Ask for a new one." };
  if (invite.poll.isClosed) return { ok: false, message: "This poll is closed, so it isn't taking answers." };

  const ranges = readRanges(formData.get("ranges"));
  if (!ranges) return { ok: false, message: "That didn't send. Try again." };

  const invalid = validatePollRanges(ranges, invite.poll);
  if (invalid) return { ok: false, message: invalid };

  const { error } = await getSupabase().rpc("submit_poll_response", {
    p_invite_token: inviteToken,
    p_ranges: ranges.map((range) => ({
      start_time: range.start.toISOString(),
      end_time: range.end.toISOString(),
    })),
  });

  if (error) {
    const known = KNOWN_ERRORS.find((text) => error.message.includes(text));
    if (!known) console.error("Answering poll failed:", error);
    return { ok: false, message: known ? `${error.message}.` : "That didn't send. Try again." };
  }

  refresh();
  return {
    ok: true,
    message: ranges.length > 0 ? "Thanks, your times were sent." : "Thanks, we've noted that none of these times work.",
  };
}
