import type { DateTime } from "luxon";
import { getSupabase } from "@/lib/supabase/client";
import { loadTeamDefaults } from "@/lib/teams/team-defaults-data";
import { getTeamAvailability, type TeamAvailability } from "./availability-source";
import {
  looksLikeId,
  toMember,
  toShift,
  windowAround,
  type MemberRow,
  type ShiftRow,
  type TeamRow,
} from "./schedule-data";
import { shiftsInWeek, weekStartFor, type Member, type Shift } from "./schedule-week";
import type { SwapStatus } from "./shift-swaps";

/**
 * Loads PB-06 swap data. Members reach it through their own link
 * (get_member_swaps); the manager through theirs (get_team_swaps). Both are
 * in supabase/migrations/004_pb06_shift_swaps.sql.
 */

export type Swap = {
  id: string;
  status: SwapStatus;
  reason: string;
  requesterId: string;
  teammateId: string;
  createdAt: Date;
  requesterShift: Shift | null;
  teammateShift: Shift | null;
};

type SwapRow = {
  id: string;
  status: SwapStatus;
  reason: string;
  requester_id: string;
  teammate_id: string;
  created_at: string;
  requester_shift: ShiftRow | null;
  teammate_shift: ShiftRow | null;
};

function toSwap(row: SwapRow): Swap {
  return {
    id: row.id,
    status: row.status,
    reason: row.reason,
    requesterId: row.requester_id,
    teammateId: row.teammate_id,
    createdAt: new Date(row.created_at),
    requesterShift: row.requester_shift ? toShift(row.requester_shift) : null,
    teammateShift: row.teammate_shift ? toShift(row.teammate_shift) : null,
  };
}

export type MemberSwapWeek = {
  me: Member;
  team: { id: string; name: string; timeZone: string };
  members: Member[];
  weekStart: DateTime;
  /** Published shifts starting this week. Members never see drafts. */
  weekShifts: Shift[];
  allShifts: Shift[];
  swaps: Swap[];
  shiftsInOpenSwaps: Set<string>;
  availability: TeamAvailability;
};

export async function loadMemberSwapWeek(
  memberToken: string,
  week: string | undefined,
): Promise<MemberSwapWeek | null> {
  if (!looksLikeId(memberToken)) return null;

  const range = windowAround(week);
  const { data, error } = await getSupabase().rpc("get_member_swaps", {
    p_member_token: memberToken,
    p_from: range.from,
    p_to: range.to,
  });

  if (error || !data) {
    if (error && !error.message.includes("Member not found")) {
      console.error("Failed to load swaps:", error);
    }
    return null;
  }

  const row = data as {
    me: MemberRow;
    team: TeamRow;
    members: MemberRow[];
    shifts: ShiftRow[];
    swaps: SwapRow[];
    shifts_in_open_swaps: string[];
  };
  // Weeks start where the team's do (PB-24), so a shift sits in the same
  // week here as on the manager's schedule. Monday if that can't be loaded.
  const teamDefaults = await loadTeamDefaults({ memberId: row.me.id, memberToken });
  const weekStart = weekStartFor(week, row.team.time_zone, teamDefaults?.defaults.weekStart ?? 1);
  const allShifts = row.shifts.map(toShift);
  const members = row.members.map(toMember);

  return {
    me: toMember(row.me),
    team: { id: row.team.id, name: row.team.name, timeZone: row.team.time_zone },
    members,
    weekStart,
    weekShifts: shiftsInWeek(allShifts, weekStart),
    allShifts,
    swaps: row.swaps.map(toSwap),
    shiftsInOpenSwaps: new Set(row.shifts_in_open_swaps),
    availability: await getTeamAvailability({ memberToken }, members.map((member) => member.id), weekStart),
  };
}

/** Open swaps and ones decided in the last two weeks, for the manager. */
export async function loadTeamSwaps(teamId: string, managerToken: string): Promise<Swap[]> {
  const { data, error } = await getSupabase().rpc("get_team_swaps", {
    p_team_id: teamId,
    p_manager_token: managerToken,
  });
  if (error) {
    console.error("Failed to load team swaps:", error);
    return [];
  }
  return ((data ?? []) as SwapRow[]).map(toSwap);
}

export type MemberLink = { memberId: string; displayName: string; token: string };

/** Each member's private swap link, which only the manager can read. */
export async function loadMemberLinks(teamId: string, managerToken: string): Promise<MemberLink[]> {
  const { data, error } = await getSupabase().rpc("get_member_links", {
    p_team_id: teamId,
    p_manager_token: managerToken,
  });
  if (error) {
    console.error("Failed to load member links:", error);
    return [];
  }
  return ((data ?? []) as { member_id: string; display_name: string; member_token: string }[]).map((link) => ({
    memberId: link.member_id,
    displayName: link.display_name,
    token: link.member_token,
  }));
}

/** Whether both of a swap's shifts start in the week, so its checks can run. */
export function swapInWeek(swap: Swap, weekStart: DateTime): boolean {
  const shifts = [swap.requesterShift, swap.teammateShift].filter((shift): shift is Shift => shift !== null);
  return shifts.length === 2 && shiftsInWeek(shifts, weekStart).length === 2;
}
