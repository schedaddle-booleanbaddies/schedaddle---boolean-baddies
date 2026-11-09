"use server";

import { refresh } from "next/cache";
import { getMembershipFor, getMemberships } from "@/lib/auth/current-user";
import { getSupabase } from "@/lib/supabase/client";
import { isWeekStart, teamDefaultsProblem, type WeekStart } from "@/lib/teams/team-defaults";

/**
 * PB-24: save a team's defaults (AC 1, AC 3).
 *
 * Settings binds the team it showed, so switching team in another tab in
 * between can't send these values to a different team (AC 4), the same way
 * PB-18's changeRole works. The member is looked up for that team here.
 *
 * Server actions can be called with a plain POST, so this checks the values
 * again, and save_team_defaults (migrations 021 and 023) checks them once
 * more along with the member token, that they're an admin or manager, and
 * that they signed in (the shared demo teams can't be changed).
 */

export type SaveDefaultsResult = { ok: boolean; message: string } | null;

/** Messages raised by migration 021 that are safe and useful to show. */
const KNOWN_ERRORS = [
  "Only a team admin or manager can change team defaults",
  "Invalid time zone",
  "Invalid week start",
  "Invalid shift length",
];

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

export async function saveTeamDefaults(
  teamId: string,
  _previous: SaveDefaultsResult,
  formData: FormData,
): Promise<SaveDefaultsResult> {
  const weekStart = Number(field(formData, "weekStart"));
  const defaults = {
    timeZone: field(formData, "timeZone"),
    weekStart: (isWeekStart(weekStart) ? weekStart : 0) as WeekStart,
    defaultShiftMinutes: Number(field(formData, "defaultShiftMinutes")),
  };

  const problem = teamDefaultsProblem(defaults);
  if (problem) return { ok: false, message: problem };

  const [{ isDemo }, me] = await Promise.all([getMemberships(), getMembershipFor(teamId)]);
  // The demo teams are shared by everyone who isn't on a team.
  if (isDemo) return { ok: false, message: "Sign in to change team defaults." };
  if (!me) return { ok: false, message: "You're not on this team any more. Refresh the page." };

  const { error } = await getSupabase().rpc("save_team_defaults", {
    p_member_id: me.memberId,
    p_member_token: me.memberToken,
    p_time_zone: defaults.timeZone,
    p_week_start: defaults.weekStart,
    p_default_shift_minutes: defaults.defaultShiftMinutes,
  });

  if (error) {
    const known = KNOWN_ERRORS.find((text) => error.message.includes(text));
    if (!known) console.error("Saving team defaults failed:", error);
    return { ok: false, message: known ? `${error.message}.` : "That didn't save. Try again." };
  }

  refresh();
  return { ok: true, message: `Saved. New polls and schedules in ${me.teamName} use these.` };
}
