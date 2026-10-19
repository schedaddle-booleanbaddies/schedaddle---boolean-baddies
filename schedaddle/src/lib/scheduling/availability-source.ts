import type { DateTime } from "luxon";
import { expandWindows, windowsFromRows, type WindowRow } from "../availability/weekly";
import { getSupabase } from "../supabase/client";
import type { TimeRange } from "./shift-conflicts";

/**
 * Where PB-05 and PB-06 get each member's availability: the weekly hours
 * they saved once with PB-02 (migration 006), expanded into the week on
 * screen. Editing hours on /availability/edit changes the schedule's checks.
 *
 * The manager's schedule reads them with the manager token; a member's swap
 * page reads them with their member token (migration 010).
 */

/** Member ID to their availability that week, or null if they haven't submitted any. */
export type TeamAvailability = Record<string, TimeRange[] | null>;

/** Which link is asking: the manager's schedule or a member's swap page. */
export type AvailabilityAccess =
  | { teamId: string; managerToken: string }
  | { memberToken: string };

type TeamAvailabilityRow = {
  time_zone: string;
  members: Record<string, WindowRow[] | null>;
};

async function loadRows(access: AvailabilityAccess) {
  return "managerToken" in access
    ? getSupabase().rpc("get_team_weekly_availability", {
        p_team_id: access.teamId,
        p_manager_token: access.managerToken,
      })
    : getSupabase().rpc("get_member_team_weekly_availability", {
        p_member_token: access.memberToken,
      });
}

/**
 * Availability for every member of a team during the week starting at
 * `weekStart`, which should be a Monday at midnight in the team's time zone.
 * If it can't be read, everyone shows as "no availability", so nothing is
 * marked clear by mistake.
 */
export async function getTeamAvailability(
  access: AvailabilityAccess,
  memberIds: string[],
  weekStart: DateTime,
): Promise<TeamAvailability> {
  const { data, error } = await loadRows(access);
  if (error) console.error("Failed to load team availability:", error);
  const saved = (data as TeamAvailabilityRow | null)?.members ?? {};

  const availability: TeamAvailability = {};
  for (const id of memberIds) {
    const rows = saved[id];
    // A day either side, so overnight shifts at the edges of the week are covered.
    availability[id] = rows ? expandWindows(windowsFromRows(rows), weekStart.minus({ days: 1 }), 9) : null;
  }
  return availability;
}
