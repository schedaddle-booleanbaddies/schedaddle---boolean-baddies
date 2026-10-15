"use server";

import { refresh } from "next/cache";
import type { AvailabilityInputResult } from "@/components/availability/AvailabilityInput";
import { validateWindows, windowsToRows, type Weekday, type WeeklyWindow } from "@/lib/availability/weekly";
import { loadInvitePoll } from "@/lib/polls/poll-data";
import { validatePollRanges } from "@/lib/polls/polls";
import { getSupabase } from "@/lib/supabase/client";
import type { TimeRange } from "@/lib/scheduling/shift-conflicts";

/**
 * PB-04 AC 1: answer a poll from a personal invite link, no account needed.
 *
 * Server actions can be called with a plain POST, so this re-checks the
 * answer against the poll, and submit_poll_response checks it again and
 * refuses closed polls (AC 3, migrations 007 and 009). With Repeat Weekly
 * on, the answer is also saved as the person's weekly hours (PB-02).
 */

/** Messages raised by migrations 006, 007 and 009 that are safe and useful to show. */
const KNOWN_ERRORS = [
  "This poll is closed",
  "Time range is outside the poll",
  "Availability ranges overlap",
  "Too many availability ranges",
  "Availability windows overlap",
  "Too many availability windows",
];

function readJsonArray(raw: FormDataEntryValue | null): Record<string, unknown>[] | null {
  if (typeof raw !== "string") return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.every((item) => typeof item === "object" && item !== null)
      ? (parsed as Record<string, unknown>[])
      : null;
  } catch {
    return null;
  }
}

function readRanges(raw: FormDataEntryValue | null): TimeRange[] | null {
  const items = readJsonArray(raw);
  if (!items) return null;
  const ranges: TimeRange[] = [];
  for (const { start, end } of items) {
    if (typeof start !== "string" || typeof end !== "string") return null;
    const range = { start: new Date(start), end: new Date(end) };
    if (Number.isNaN(range.start.getTime()) || Number.isNaN(range.end.getTime())) return null;
    ranges.push(range);
  }
  return ranges;
}

function readWindows(raw: FormDataEntryValue | null): WeeklyWindow[] | null {
  const items = readJsonArray(raw);
  if (!items) return null;
  const windows: WeeklyWindow[] = [];
  for (const { weekday, startMinute, endMinute } of items) {
    if (typeof weekday !== "number" || typeof startMinute !== "number" || typeof endMinute !== "number") return null;
    windows.push({ weekday: weekday as Weekday, startMinute, endMinute });
  }
  return windows;
}

function failure(error: { message: string }, fallback: string): AvailabilityInputResult {
  const known = KNOWN_ERRORS.find((text) => error.message.includes(text));
  if (!known) console.error("Answering poll failed:", error);
  return { ok: false, message: known ? `${error.message}.` : fallback };
}

/** "Marcus", "Daniel and Marcus", "the 3 others". */
function waitingFor(names: string[]): string {
  const first = names.map((name) => name.split(/\s+/)[0]);
  if (first.length === 1) return first[0];
  if (first.length === 2) return `${first[0]} and ${first[1]}`;
  return `the ${first.length} others`;
}

export async function submitPollResponse(
  inviteToken: string,
  _previous: AvailabilityInputResult,
  formData: FormData,
): Promise<AvailabilityInputResult> {
  const invite = await loadInvitePoll(inviteToken);
  if (!invite) return { ok: false, message: "This poll link isn't valid. Ask for a new one." };
  if (invite.poll.isClosed) return { ok: false, message: "This poll is closed, so it isn't taking answers." };

  const ranges = readRanges(formData.get("ranges"));
  if (!ranges) return { ok: false, message: "That didn't send. Try again." };

  const invalid = validatePollRanges(ranges, invite.poll);
  if (invalid) return { ok: false, message: invalid };

  const repeatWeekly = formData.get("repeatWeekly") === "on";
  const windows = repeatWeekly ? readWindows(formData.get("windows")) : [];
  if (!windows) return { ok: false, message: "That didn't send. Try again." };
  const invalidWindows = repeatWeekly ? validateWindows(windows) : null;
  if (invalidWindows) return { ok: false, message: invalidWindows };

  const { error } = await getSupabase().rpc("submit_poll_response", {
    p_invite_token: inviteToken,
    p_ranges: ranges.map((range) => ({
      start_time: range.start.toISOString(),
      end_time: range.end.toISOString(),
    })),
  });
  if (error) return failure(error, "That didn't send. Try again.");

  if (repeatWeekly) {
    const { error: weeklyError } = await getSupabase().rpc("save_weekly_from_invite", {
      p_invite_token: inviteToken,
      p_windows: windowsToRows(windows),
    });
    if (weeklyError) return failure(weeklyError, "Your answer was sent, but your weekly hours didn't save. Try again.");
  }

  refresh();

  // Counts after this answer, for "that's 5 of 6 responses in".
  const after = (await loadInvitePoll(inviteToken)) ?? invite;
  const { responded, invited, title } = after.poll;
  const body =
    ranges.length === 0
      ? `Thanks - we've noted none of these times work for you. ${
          after.waiting.length > 0
            ? `We'll surface the best time as soon as ${waitingFor(after.waiting)} ${after.waiting.length === 1 ? "replies" : "reply"}.`
            : "Everyone has answered, so the best time is ready."
        }`
      : after.waiting.length > 0
        ? `Thanks - that's ${responded} of ${invited} responses in for ${title}. We'll surface the best time as soon as ${waitingFor(after.waiting)} ${after.waiting.length === 1 ? "replies" : "reply"}.`
        : `Thanks - that's all ${invited} responses in for ${title}, so the best time is ready.`;

  return {
    ok: true,
    title: "Availability submitted",
    body,
    secondary: { label: "Back to Dashboard", href: "/dashboard" },
    primary: { label: "View Results", href: `/poll/${inviteToken}/results` },
  };
}
