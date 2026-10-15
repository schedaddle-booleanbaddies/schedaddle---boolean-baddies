import { connection } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getSupabase } from "@/lib/supabase/client";
import { looksLikeId } from "@/lib/scheduling/schedule-data";
import { windowsFromRows, type WeeklyWindow, type WindowRow } from "@/lib/availability/weekly";
import type { TimeRange } from "@/lib/scheduling/shift-conflicts";
import type { PollBounds } from "./polls";

/**
 * PB-04 reads. Each goes through a migration 007 function that checks a
 * member, invite or organizer token. All return null when the poll or team
 * can't be loaded, so pages can 404 or explain without saying which.
 */

export type TeamMember = { id: string; displayName: string; title: string | null };

export type MyTeam = {
  team: { id: string; name: string; timeZone: string };
  members: TeamMember[];
};

export type PollSummary = {
  id: string;
  title: string;
  closesAt: string;
  isClosed: boolean;
  invited: number;
  responded: number;
  /** Only for polls the current user created. */
  organizerToken: string | null;
};

export type InvitePoll = {
  poll: PollBounds & { title: string; closesAt: string; isClosed: boolean; teamName: string };
  invitee: { displayName: string; title: string | null };
  respondedAt: string | null;
  ranges: TimeRange[];
  savedWindows: WeeklyWindow[];
};

export type PollStatus = {
  poll: PollBounds & {
    id: string;
    title: string;
    closesAt: string;
    closedAt: string | null;
    isClosed: boolean;
    teamName: string;
  };
  invitees: {
    memberId: string;
    displayName: string;
    title: string | null;
    inviteToken: string;
    respondedAt: string | null;
    ranges: TimeRange[];
  }[];
};

type RangeRow = { start_time: string; end_time: string };

type PollRow = {
  title: string;
  start_date: string;
  end_date: string;
  earliest_minute: number;
  latest_minute: number;
  closes_at: string;
  is_closed: boolean;
  team_name: string;
  time_zone: string;
};

function toRanges(rows: RangeRow[] | null | undefined): TimeRange[] {
  return (rows ?? []).map((row) => ({ start: new Date(row.start_time), end: new Date(row.end_time) }));
}

function toPoll(row: PollRow) {
  return {
    title: row.title,
    startDate: row.start_date,
    endDate: row.end_date,
    earliestMinute: row.earliest_minute,
    latestMinute: row.latest_minute,
    timeZone: row.time_zone,
    closesAt: row.closes_at,
    isClosed: row.is_closed,
    teamName: row.team_name,
  };
}

export async function loadMyTeam(): Promise<MyTeam | null> {
  await connection();
  const user = await getCurrentUser();
  const { data, error } = await getSupabase().rpc("get_my_team", {
    p_member_id: user.memberId,
    p_member_token: user.memberToken,
  });
  if (error || !data) {
    console.error("Failed to load team:", error);
    return null;
  }

  const row = data as {
    team: { id: string; name: string; time_zone: string };
    members: { id: string; display_name: string; title: string | null }[];
  };
  return {
    team: { id: row.team.id, name: row.team.name, timeZone: row.team.time_zone },
    // Not the person asking: you don't poll yourself (Figma "Create Poll").
    members: row.members
      .filter((member) => member.id !== user.memberId)
      .map((member) => ({ id: member.id, displayName: member.display_name, title: member.title })),
  };
}

export async function loadTeamPolls(): Promise<PollSummary[] | null> {
  await connection();
  const user = await getCurrentUser();
  const { data, error } = await getSupabase().rpc("list_team_polls", {
    p_member_id: user.memberId,
    p_member_token: user.memberToken,
  });
  if (error || !data) {
    console.error("Failed to load team polls:", error);
    return null;
  }

  return (
    data as {
      id: string;
      title: string;
      closes_at: string;
      is_closed: boolean;
      invited: number;
      responded: number;
      organizer_token: string | null;
    }[]
  ).map((poll) => ({
    id: poll.id,
    title: poll.title,
    closesAt: poll.closes_at,
    isClosed: poll.is_closed,
    invited: poll.invited,
    responded: poll.responded,
    organizerToken: poll.organizer_token,
  }));
}

export async function loadInvitePoll(inviteToken: string): Promise<InvitePoll | null> {
  if (!looksLikeId(inviteToken)) return null;
  const { data, error } = await getSupabase().rpc("get_poll_for_invitee", { p_invite_token: inviteToken });
  if (error || !data) {
    if (error && !error.message.includes("Poll not found")) console.error("Failed to load poll:", error);
    return null;
  }

  const row = data as {
    poll: PollRow;
    invitee: { display_name: string; title: string | null };
    responded_at: string | null;
    ranges: RangeRow[];
    saved_windows: WindowRow[];
  };
  return {
    poll: toPoll(row.poll),
    invitee: { displayName: row.invitee.display_name, title: row.invitee.title },
    respondedAt: row.responded_at,
    ranges: toRanges(row.ranges),
    savedWindows: windowsFromRows(row.saved_windows),
  };
}

export async function loadPollStatus(eventId: string, organizerToken: string): Promise<PollStatus | null> {
  if (!looksLikeId(eventId) || !looksLikeId(organizerToken)) return null;
  const { data, error } = await getSupabase().rpc("get_poll_status", {
    p_event_id: eventId,
    p_organizer_token: organizerToken,
  });
  if (error || !data) {
    if (error && !error.message.includes("Poll not found")) console.error("Failed to load poll status:", error);
    return null;
  }

  const row = data as {
    poll: PollRow & { id: string; closed_at: string | null };
    invitees: {
      member_id: string;
      display_name: string;
      title: string | null;
      invite_token: string;
      responded_at: string | null;
      ranges: RangeRow[];
    }[];
  };
  return {
    poll: { ...toPoll(row.poll), id: row.poll.id, closedAt: row.poll.closed_at },
    invitees: row.invitees.map((invitee) => ({
      memberId: invitee.member_id,
      displayName: invitee.display_name,
      title: invitee.title,
      inviteToken: invitee.invite_token,
      respondedAt: invitee.responded_at,
      ranges: toRanges(invitee.ranges),
    })),
  };
}
