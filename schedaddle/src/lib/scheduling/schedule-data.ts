import { DateTime } from "luxon";
import { getSupabase } from "@/lib/supabase/client";
import { getTeamAvailability, type TeamAvailability } from "./availability-source";
import { shiftsInWeek, weekStartFor, type Member, type Shift } from "./schedule-week";

/**
 * Loads one team's week for the PB-05 schedule screen and its server actions.
 * Every call goes through get_team_schedule, which checks the manager token
 * (see supabase/migrations/003_pb05_shift_scheduling.sql).
 */

export type TeamWeek = {
  team: { id: string; name: string; timeZone: string };
  members: Member[];
  weekStart: DateTime;
  /** Shifts starting this week: what's shown and what publishing covers. */
  weekShifts: Shift[];
  /** This week plus a margin either side, for double-booking checks. */
  allShifts: Shift[];
  availability: TeamAvailability;
};

type ScheduleRow = {
  team: { id: string; name: string; time_zone: string };
  members: { id: string; display_name: string; title: string | null; role: "manager" | "member" }[];
  shifts: {
    id: string;
    position: string;
    starts_at: string;
    ends_at: string;
    member_id: string | null;
    published_at: string | null;
  }[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function looksLikeId(value: string): boolean {
  return UUID.test(value);
}

/**
 * Returns null when the team doesn't exist or the token is wrong, so the
 * page can 404 without saying which.
 */
export async function loadTeamWeek(
  teamId: string,
  managerToken: string,
  week: string | undefined,
): Promise<TeamWeek | null> {
  if (!looksLikeId(teamId) || !looksLikeId(managerToken)) return null;

  // The team's time zone decides where its week starts, and we don't know it
  // until the first query. Ask for a window wide enough for any zone.
  const anchor = (week && DateTime.fromISO(week, { zone: "utc" }).isValid
    ? DateTime.fromISO(week, { zone: "utc" })
    : DateTime.utc()
  ).startOf("day");

  const { data, error } = await getSupabase().rpc("get_team_schedule", {
    p_team_id: teamId,
    p_manager_token: managerToken,
    p_from: anchor.minus({ days: 8 }).toISO(),
    p_to: anchor.plus({ days: 9 }).toISO(),
  });

  if (error || !data) {
    if (error && !error.message.includes("Team not found")) {
      console.error("Failed to load team schedule:", error);
    }
    return null;
  }

  const row = data as ScheduleRow;
  const zone = row.team.time_zone;
  const weekStart = weekStartFor(week, zone);

  const allShifts: Shift[] = row.shifts.map((shift) => ({
    id: shift.id,
    position: shift.position,
    start: new Date(shift.starts_at),
    end: new Date(shift.ends_at),
    memberId: shift.member_id,
    publishedAt: shift.published_at ? new Date(shift.published_at) : null,
  }));

  const members: Member[] = row.members.map((member) => ({
    id: member.id,
    displayName: member.display_name,
    title: member.title,
    role: member.role,
  }));

  return {
    team: { id: row.team.id, name: row.team.name, timeZone: zone },
    members,
    weekStart,
    weekShifts: shiftsInWeek(allShifts, weekStart),
    allShifts,
    availability: await getTeamAvailability(
      row.team.id,
      members.map((member) => member.id),
      weekStart,
    ),
  };
}
