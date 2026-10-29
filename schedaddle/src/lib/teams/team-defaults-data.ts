import { connection } from "next/server";
import { getSupabase } from "@/lib/supabase/client";
import { defaultsFromRow, FALLBACK_DEFAULTS, type TeamDefaults } from "./team-defaults";

/**
 * PB-24 reads, through migration 021. Only import this file from server
 * code: callers pass member or manager tokens.
 */

export type MemberTeamDefaults = {
  teamName: string;
  defaults: TeamDefaults;
  /** Admins and managers can change them (021). */
  canEdit: boolean;
};

type Row = {
  team_name: string;
  time_zone: string;
  week_start: number;
  default_shift_minutes: number;
  can_edit: boolean;
};

/** For Settings and Create Poll. Null when they can't be loaded. */
export async function loadTeamDefaults(member: {
  memberId: string;
  memberToken: string;
}): Promise<MemberTeamDefaults | null> {
  // Defaults change between visits (AC 3), so never prerender them.
  await connection();
  const { data, error } = await getSupabase().rpc("get_team_defaults", {
    p_member_id: member.memberId,
    p_member_token: member.memberToken,
  });
  if (error || !data) {
    console.error("Failed to load team defaults:", error);
    return null;
  }
  const row = data as Row;
  return { teamName: row.team_name, defaults: defaultsFromRow(row), canEdit: row.can_edit === true };
}

/**
 * For the shift schedule, which is reached with the manager token. Falls
 * back to Monday weeks and 8-hour shifts, so the schedule still works if
 * 021 isn't on the database yet.
 */
export async function loadScheduleDefaults(teamId: string, managerToken: string): Promise<TeamDefaults> {
  const { data, error } = await getSupabase().rpc("get_schedule_defaults", {
    p_team_id: teamId,
    p_manager_token: managerToken,
  });
  if (error || !data) {
    if (error && !error.message.includes("Team not found")) console.error("Failed to load team defaults:", error);
    return FALLBACK_DEFAULTS;
  }
  return defaultsFromRow(data as Row);
}
