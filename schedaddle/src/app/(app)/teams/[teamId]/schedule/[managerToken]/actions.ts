"use server";

import { refresh } from "next/cache";
import { getMembershipFor } from "@/lib/auth/current-user";
import { getSupabase } from "@/lib/supabase/client";
import { loadScheduleLink } from "@/lib/teams/teams-data";
import { loadTeamWeek, looksLikeId } from "@/lib/scheduling/schedule-data";
import { shiftRangeFromForm, summarizeWeek } from "@/lib/scheduling/schedule-week";
import { validateShiftTimes } from "@/lib/scheduling/shift-conflicts";

/**
 * PB-05 schedule mutations.
 *
 * Server actions can be called with a plain POST, so none of these trust the
 * page: each one passes the manager token to a database function that checks
 * it (migration 003).
 *
 * Two ways in:
 *   - createShift, assignShift, ... take the token from a shared manager link
 *     (/teams/<id>/schedule/<token>), like the demo team's.
 *   - The *ForTeam versions are for /teams/<id>/schedule, a signed-in admin's
 *     or manager's own page. The page binds only the team; the token is
 *     looked up here, for whoever is signed in, so it never appears in the
 *     address bar, history or logs, and someone who has lost the role
 *     (PB-18) is refused straight away.
 */

export type ActionResult = { ok: boolean; message: string } | null;

const BAD_LINK: ActionResult = {
  ok: false,
  message: "This schedule link isn't valid. Ask your manager for a new one.",
};

/** Messages raised by migration 003 that are safe and useful to show. */
const KNOWN_ERRORS = [
  "Position cannot be",
  "Invalid time range",
  "A shift cannot be longer",
  "Member is not on this team",
  "Too many shifts",
  "Shift not found",
  "no longer open",
  "has not approved this swap yet",
  "have changed since the swap was requested",
];

function failure(error: { message: string }): ActionResult {
  if (error.message.includes("Team not found")) return BAD_LINK;
  const known = KNOWN_ERRORS.find((text) => error.message.includes(text));
  if (!known) console.error("Schedule update failed:", error);
  return { ok: false, message: known ? `${error.message}.` : "That didn't save. Try again." };
}

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function createShift(
  teamId: string,
  managerToken: string,
  week: string,
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const teamWeek = await loadTeamWeek(teamId, managerToken, week);
  if (!teamWeek) return BAD_LINK;

  const position = field(formData, "position");
  if (!position) return { ok: false, message: "Say what the shift covers, like Front Desk." };

  const range = shiftRangeFromForm(
    field(formData, "day"),
    field(formData, "start"),
    field(formData, "end"),
    teamWeek.team.timeZone,
  );
  const invalid = range ? validateShiftTimes(range.start, range.end) : "Enter a start and end time.";
  if (invalid || !range) return { ok: false, message: invalid ?? "Enter a start and end time." };

  const memberId = field(formData, "memberId");
  if (memberId && !looksLikeId(memberId)) return { ok: false, message: "Pick someone from the list." };

  const { error } = await getSupabase().rpc("create_shift", {
    p_team_id: teamId,
    p_manager_token: managerToken,
    p_position: position,
    p_starts_at: range.start.toISOString(),
    p_ends_at: range.end.toISOString(),
    p_member_id: memberId || null,
  });
  if (error) return failure(error);

  refresh();
  return { ok: true, message: `Added ${position}.` };
}

export async function assignShift(
  teamId: string,
  managerToken: string,
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const shiftId = field(formData, "shiftId");
  const memberId = field(formData, "memberId");
  if (!looksLikeId(shiftId) || (memberId && !looksLikeId(memberId))) {
    return { ok: false, message: "That shift couldn't be updated." };
  }

  const { error } = await getSupabase().rpc("assign_shift", {
    p_team_id: teamId,
    p_manager_token: managerToken,
    p_shift_id: shiftId,
    p_member_id: memberId || null,
  });
  if (error) return failure(error);

  refresh();
  return { ok: true, message: "Saved." };
}

export async function deleteShift(
  teamId: string,
  managerToken: string,
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const shiftId = field(formData, "shiftId");
  if (!looksLikeId(shiftId)) return { ok: false, message: "That shift couldn't be removed." };

  const { error } = await getSupabase().rpc("delete_shift", {
    p_team_id: teamId,
    p_manager_token: managerToken,
    p_shift_id: shiftId,
  });
  if (error) return failure(error);

  refresh();
  return { ok: true, message: "Removed." };
}

/**
 * Publishes the week's drafts, but only once nothing conflicts (AC 3). The
 * check runs here, on fresh data, rather than trusting what the page showed.
 */
export async function publishWeek(
  teamId: string,
  managerToken: string,
  week: string,
): Promise<ActionResult> {
  const teamWeek = await loadTeamWeek(teamId, managerToken, week);
  if (!teamWeek) return BAD_LINK;

  const summary = summarizeWeek(teamWeek.weekShifts, teamWeek.allShifts, teamWeek.availability);
  if (summary.conflicts.length > 0) {
    const count = summary.conflicts.length;
    return {
      ok: false,
      message: `Fix ${count} ${count === 1 ? "conflict" : "conflicts"} before publishing.`,
    };
  }
  if (summary.drafts === 0) return { ok: true, message: "Everything this week is already published." };

  const { data, error } = await getSupabase().rpc("publish_shifts", {
    p_team_id: teamId,
    p_manager_token: managerToken,
    p_from: teamWeek.weekStart.toISO(),
    p_to: teamWeek.weekStart.plus({ weeks: 1 }).toISO(),
  });
  if (error) return failure(error);

  refresh();
  const published = Number(data ?? 0);
  return { ok: true, message: `Published ${published} ${published === 1 ? "shift" : "shifts"}.` };
}

/**
 * PB-06 AC 3: the manager's answer to a swap. Approving swaps the people on
 * both shifts; the database refuses unless the teammate approved first.
 */
export async function decideSwap(
  teamId: string,
  managerToken: string,
  _previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const swapId = field(formData, "swapId");
  const approve = field(formData, "decision") === "approve";
  if (!looksLikeId(swapId)) return { ok: false, message: "That request couldn't be found." };

  const { error } = await getSupabase().rpc("decide_swap", {
    p_team_id: teamId,
    p_manager_token: managerToken,
    p_swap_id: swapId,
    p_approve: approve,
  });
  if (error) return failure(error);

  refresh();
  return { ok: true, message: approve ? "Approved. The shifts have swapped." : "Declined." };
}

const NOT_ALLOWED: ActionResult = {
  ok: false,
  message: "Only team admins and managers can change the schedule. Refresh the page.",
};

/** The team's manager token, if the current user may open its schedule (PB-18). Found on the server. */
async function managerTokenFor(teamId: string): Promise<string | null> {
  if (!looksLikeId(teamId)) return null;
  const member = await getMembershipFor(teamId);
  if (!member) return null;
  const link = await loadScheduleLink(member);
  return link.ok && link.teamId === teamId ? link.managerToken : null;
}

export async function createShiftForTeam(
  teamId: string,
  week: string,
  previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const token = await managerTokenFor(teamId);
  return token ? createShift(teamId, token, week, previous, formData) : NOT_ALLOWED;
}

export async function assignShiftForTeam(
  teamId: string,
  previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const token = await managerTokenFor(teamId);
  return token ? assignShift(teamId, token, previous, formData) : NOT_ALLOWED;
}

export async function deleteShiftForTeam(
  teamId: string,
  previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const token = await managerTokenFor(teamId);
  return token ? deleteShift(teamId, token, previous, formData) : NOT_ALLOWED;
}

export async function publishWeekForTeam(teamId: string, week: string): Promise<ActionResult> {
  const token = await managerTokenFor(teamId);
  return token ? publishWeek(teamId, token, week) : NOT_ALLOWED;
}

export async function decideSwapForTeam(
  teamId: string,
  previous: ActionResult,
  formData: FormData,
): Promise<ActionResult> {
  const token = await managerTokenFor(teamId);
  return token ? decideSwap(teamId, token, previous, formData) : NOT_ALLOWED;
}
