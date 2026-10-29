import { DateTime } from "luxon";
import { getSupabase } from "@/lib/supabase/client";
import type { TeamRole } from "@/lib/teams/roles";
import type { TeamDefaults } from "@/lib/teams/team-defaults";
import { loadScheduleDefaults } from "@/lib/teams/team-defaults-data";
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
  /** The team's defaults (PB-24): where weeks start, and how long a new shift is. */
  defaults: TeamDefaults;
};

/** A shift as the database functions return it. */
export type ShiftRow = {
  id: string;
  position: string;
  starts_at: string;
  ends_at: string;
  member_id: string | null;
  published_at: string | null;
};

export type MemberRow = { id: string; display_name: string; title: string | null; role: TeamRole };

export type TeamRow = { id: string; name: string; time_zone: string };

type ScheduleRow = { team: TeamRow; members: MemberRow[]; shifts: ShiftRow[] };

export function toShift(row: ShiftRow): Shift {
  return {
    id: row.id,
    position: row.position,
    start: new Date(row.starts_at),
    end: new Date(row.ends_at),
    memberId: row.member_id,
    publishedAt: row.published_at ? new Date(row.published_at) : null,
  };
}

export function toMember(row: MemberRow): Member {
  return { id: row.id, displayName: row.display_name, title: row.title, role: row.role };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function looksLikeId(value: string): boolean {
  return UUID.test(value);
}

/**
 * The team's time zone decides where its week starts, and we don't know it
 * until the first query. This window is wide enough for the week in any zone.
 */
export function windowAround(week: string | undefined): { from: string; to: string } {
  const parsed = week ? DateTime.fromISO(week, { zone: "utc" }) : null;
  const anchor = (parsed?.isValid ? parsed : DateTime.utc()).startOf("day");
  return {
    from: anchor.minus({ days: 8 }).toISO() ?? "",
    to: anchor.plus({ days: 9 }).toISO() ?? "",
  };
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

  const range = windowAround(week);
  const [{ data, error }, defaults] = await Promise.all([
    getSupabase().rpc("get_team_schedule", {
      p_team_id: teamId,
      p_manager_token: managerToken,
      p_from: range.from,
      p_to: range.to,
    }),
    loadScheduleDefaults(teamId, managerToken),
  ]);

  if (error || !data) {
    if (error && !error.message.includes("Team not found")) {
      console.error("Failed to load team schedule:", error);
    }
    return null;
  }

  const row = data as ScheduleRow;
  const zone = row.team.time_zone;
  const weekStart = weekStartFor(week, zone, defaults.weekStart);
  const allShifts = row.shifts.map(toShift);
  const members = row.members.map(toMember);

  return {
    team: { id: row.team.id, name: row.team.name, timeZone: zone },
    members,
    weekStart,
    weekShifts: shiftsInWeek(allShifts, weekStart),
    allShifts,
    availability: await getTeamAvailability(
      { teamId: row.team.id, managerToken },
      members.map((member) => member.id),
      weekStart,
    ),
    defaults,
  };
}
