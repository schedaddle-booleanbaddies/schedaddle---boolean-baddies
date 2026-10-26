import { connection } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getSupabase } from "@/lib/supabase/client";
import { looksLikeId } from "@/lib/scheduling/schedule-data";
import { windowsFromRows, type WeeklyWindow, type WindowRow } from "@/lib/availability/weekly";
import type { TimeRange } from "@/lib/scheduling/shift-conflicts";
import type { SlotMinutes } from "@/lib/scheduling/event-grid";
import type { PendingData } from "./pending";
import type { PollBounds } from "./polls";

/**
 * PB-04 reads. Each goes through a migration 007/009 function that checks
 * a member, invite or organizer token. All return null when the poll or team
 * can't be loaded, so pages can 404 or explain without saying which.
 *
 * A poll's hours, slot size and time zone are the event's (008, 009).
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
  /** The current user's own link, for polls they were asked to answer (010). */
  myInviteToken: string | null;
  iResponded: boolean;
};

/** A poll as every read returns it (009's pb04_poll_json). */
export type PollInfo = PollBounds & {
  title: string;
  slotMinutes: SlotMinutes;
  closesAt: string;
  closedAt: string | null;
  isClosed: boolean;
  teamName: string;
  invited: number;
  responded: number;
};

export type InvitePoll = {
  poll: PollInfo;
  invitee: { displayName: string; title: string | null; isRequired: boolean };
  respondedAt: string | null;
  ranges: TimeRange[];
  savedWindows: WeeklyWindow[];
  /** Everyone else still to answer. */
  waiting: string[];
};

/** Someone a poll asked, and what they answered. */
export type PollAnswer = {
  memberId: string;
  displayName: string;
  title: string | null;
  isRequired: boolean;
  /** Only for the organizer. */
  inviteToken: string | null;
  respondedAt: string | null;
  ranges: TimeRange[];
};

export type PollStatus = {
  poll: PollInfo & { id: string };
  invitees: PollAnswer[];
};

export type InviteResults = {
  poll: PollInfo;
  invitees: PollAnswer[];
};

type RangeRow = { start_time: string; end_time: string };

type PollRow = {
  id?: string;
  title: string;
  start_date: string;
  end_date: string;
  day_start_hour: number;
  day_end_hour: number;
  slot_minutes: number;
  time_zone: string;
  closes_at: string;
  closed_at: string | null;
  is_closed: boolean;
  team_name: string;
  invited: number;
  responded: number;
};

type AnswerRow = {
  member_id: string;
  display_name: string;
  title: string | null;
  is_required: boolean;
  invite_token: string | null;
  responded_at: string | null;
  ranges: RangeRow[];
};

function toRanges(rows: RangeRow[] | null | undefined): TimeRange[] {
  return (rows ?? []).map((row) => ({ start: new Date(row.start_time), end: new Date(row.end_time) }));
}

function toSlotMinutes(value: number): SlotMinutes {
  return value === 15 || value === 60 ? value : 30;
}

function toPoll(row: PollRow): PollInfo {
  return {
    title: row.title,
    startDate: row.start_date,
    endDate: row.end_date,
    earliestMinute: row.day_start_hour * 60,
    latestMinute: row.day_end_hour * 60,
    slotMinutes: toSlotMinutes(row.slot_minutes),
    timeZone: row.time_zone,
    closesAt: row.closes_at,
    closedAt: row.closed_at,
    isClosed: row.is_closed,
    teamName: row.team_name,
    invited: Number(row.invited),
    responded: Number(row.responded),
  };
}

function toAnswers(rows: AnswerRow[] | null | undefined): PollAnswer[] {
  return (rows ?? []).map((row) => ({
    memberId: row.member_id,
    displayName: row.display_name,
    title: row.title,
    isRequired: row.is_required,
    inviteToken: row.invite_token,
    respondedAt: row.responded_at,
    ranges: toRanges(row.ranges),
  }));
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
      // Added in 010. Missing if that migration hasn't been run yet.
      my_invite_token?: string | null;
      i_responded?: boolean;
    }[]
  ).map((poll) => ({
    id: poll.id,
    title: poll.title,
    closesAt: poll.closes_at,
    isClosed: poll.is_closed,
    invited: poll.invited,
    responded: poll.responded,
    organizerToken: poll.organizer_token,
    myInviteToken: poll.my_invite_token ?? null,
    iResponded: poll.i_responded ?? false,
  }));
}

/** PB-16: outstanding responses in both directions, through get_pending_responses (017). */
export async function loadPendingResponses(): Promise<PendingData | null> {
  await connection();
  const user = await getCurrentUser();
  const { data, error } = await getSupabase().rpc("get_pending_responses", {
    p_member_id: user.memberId,
    p_member_token: user.memberToken,
  });
  if (error || !data) {
    console.error("Failed to load pending responses:", error);
    return null;
  }

  const row = data as {
    waiting_on_you: {
      event_id: string;
      title: string;
      sent_at: string;
      organizer_name: string | null;
      invite_token: string;
    }[];
    waiting_on_others: {
      event_id: string;
      title: string;
      sent_at: string;
      organizer_token: string;
      member_id: string;
      display_name: string;
    }[];
  };
  return {
    waitingOnYou: row.waiting_on_you.map((poll) => ({
      eventId: poll.event_id,
      title: poll.title,
      sentAt: poll.sent_at,
      organizerName: poll.organizer_name,
      inviteToken: poll.invite_token,
    })),
    waitingOnOthers: row.waiting_on_others.map((person) => ({
      eventId: person.event_id,
      title: person.title,
      sentAt: person.sent_at,
      organizerToken: person.organizer_token,
      memberId: person.member_id,
      displayName: person.display_name,
    })),
  };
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
    invitee: { display_name: string; title: string | null; is_required: boolean };
    responded_at: string | null;
    ranges: RangeRow[];
    saved_windows: WindowRow[];
    waiting: string[];
  };
  return {
    poll: toPoll(row.poll),
    invitee: {
      displayName: row.invitee.display_name,
      title: row.invitee.title,
      isRequired: row.invitee.is_required,
    },
    respondedAt: row.responded_at,
    ranges: toRanges(row.ranges),
    savedWindows: windowsFromRows(row.saved_windows),
    waiting: row.waiting ?? [],
  };
}

/** Everyone's answers, for someone the poll asked ("View Results"). */
export async function loadInviteResults(inviteToken: string): Promise<InviteResults | null> {
  if (!looksLikeId(inviteToken)) return null;
  const { data, error } = await getSupabase().rpc("get_poll_results_for_invitee", {
    p_invite_token: inviteToken,
  });
  if (error || !data) {
    if (error && !error.message.includes("Poll not found")) console.error("Failed to load poll results:", error);
    return null;
  }

  const row = data as { poll: PollRow; invitees: AnswerRow[] };
  return { poll: toPoll(row.poll), invitees: toAnswers(row.invitees) };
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

  const row = data as { poll: PollRow & { id: string }; invitees: AnswerRow[] };
  return {
    poll: { ...toPoll(row.poll), id: row.poll.id },
    invitees: toAnswers(row.invitees),
  };
}
