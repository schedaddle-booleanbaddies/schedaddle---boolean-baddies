"use server";

import { refresh } from "next/cache";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getSupabase } from "@/lib/supabase/client";
import { isWeekStart, teamDefaultsProblem, type WeekStart } from "@/lib/teams/team-defaults";

/**
 * PB-24: save the current team's defaults (AC 1, AC 3).
 *
 * Server actions can be called with a plain POST, so this checks the values
 * again, and save_team_defaults (migration 021) checks them once more along
 * with the member token and that they're an admin or manager.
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

  const user = await getCurrentUser();
  const { error } = await getSupabase().rpc("save_team_defaults", {
    p_member_id: user.memberId,
    p_member_token: user.memberToken,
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
  return { ok: true, message: `Saved. New polls and schedules in ${user.teamName} use these.` };
}
