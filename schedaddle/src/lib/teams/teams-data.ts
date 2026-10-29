import { connection } from "next/server";
import { getSupabase } from "@/lib/supabase/client";
import { compareMembers, isTeamRole, type TeamRole } from "./roles";

/**
 * PB-18 reads, through migration 018's functions, and PB-19's invite code
 * (019). get_my_teams checks the signed-in account's key
 * (lib/auth/account.ts); the others check a member token. Only import this
 * file from server code: memberships carry tokens.
 */

export type Membership = {
  teamId: string;
  teamName: string;
  memberId: string;
  memberToken: string;
  role: TeamRole;
  title: string | null;
  displayName: string;
  joinedAt: string;
};

export type TeamOverview = {
  team: { id: string; name: string; description: string | null; timeZone: string; createdAt: string };
  me: { id: string; role: TeamRole };
  members: {
    id: string;
    displayName: string;
    title: string | null;
    role: TeamRole;
    isMe: boolean;
    /** Linked to a Google or Microsoft account. */
    signedIn: boolean;
    joinedAt: string;
  }[];
};

export type ScheduleLink =
  | { ok: true; teamId: string; managerToken: string }
  | { ok: false; reason: "not-allowed" | "error" };

export type TeamInvite =
  | { ok: true; invite: { code: string; expiresAt: string; createdAt: string; teamName: string; timeZone: string } }
  | { ok: false; reason: "not-allowed" | "error" };

/** Roles the app doesn't know yet are treated as the least powerful. */
function toRole(value: unknown): TeamRole {
  return isTeamRole(value) ? value : "member";
}

/** The account's teams, most recently joined first. */
export async function loadMyTeams(accountKey: string): Promise<Membership[] | null> {
  await connection();
  const { data, error } = await getSupabase().rpc("get_my_teams", { p_account_key: accountKey });
  if (error || !data) {
    console.error("Failed to load teams:", error);
    return null;
  }

  const row = data as {
    teams: {
      team_id: string;
      team_name: string;
      member_id: string;
      member_token: string;
      role: string;
      title: string | null;
      display_name: string;
      joined_at: string;
    }[];
  };
  return row.teams.map((team) => ({
    teamId: team.team_id,
    teamName: team.team_name,
    memberId: team.member_id,
    memberToken: team.member_token,
    role: toRole(team.role),
    title: team.title,
    displayName: team.display_name,
    joinedAt: team.joined_at,
  }));
}

/** The team and everyone on it with their roles (AC 2). */
export async function loadTeamOverview(member: {
  memberId: string;
  memberToken: string;
}): Promise<TeamOverview | null> {
  await connection();
  const { data, error } = await getSupabase().rpc("get_team_overview", {
    p_member_id: member.memberId,
    p_member_token: member.memberToken,
  });
  if (error || !data) {
    console.error("Failed to load team overview:", error);
    return null;
  }

  const row = data as {
    team: { id: string; name: string; description: string | null; time_zone: string; created_at: string };
    me: { id: string; role: string };
    members: {
      id: string;
      display_name: string;
      title: string | null;
      role: string;
      is_me: boolean;
      signed_in: boolean;
      joined_at: string;
    }[];
  };
  return {
    team: {
      id: row.team.id,
      name: row.team.name,
      description: row.team.description,
      timeZone: row.team.time_zone,
      createdAt: row.team.created_at,
    },
    me: { id: row.me.id, role: toRole(row.me.role) },
    members: row.members
      .map((m) => ({
        id: m.id,
        displayName: m.display_name,
        title: m.title,
        role: toRole(m.role),
        isMe: m.is_me,
        signedIn: m.signed_in,
        joinedAt: m.joined_at,
      }))
      .sort(compareMembers),
  };
}

/**
 * The team's manager link, for admins and managers only (AC 3). A member is
 * refused by the database, which isn't an error worth logging.
 */
export async function loadScheduleLink(member: { memberId: string; memberToken: string }): Promise<ScheduleLink> {
  await connection();
  const { data, error } = await getSupabase().rpc("get_schedule_link", {
    p_member_id: member.memberId,
    p_member_token: member.memberToken,
  });
  if (error || !data) {
    if (error?.message.includes("Only a team admin or manager")) return { ok: false, reason: "not-allowed" };
    console.error("Failed to load schedule link:", error);
    return { ok: false, reason: "error" };
  }

  const row = data as { team_id: string; manager_token: string };
  return { ok: true, teamId: row.team_id, managerToken: row.manager_token };
}

/**
 * The team's invite code, made now if it has none that works (PB-19 AC 1),
 * for admins and managers only. A member is refused by the database, which
 * isn't an error worth logging.
 */
export async function loadTeamInvite(member: { memberId: string; memberToken: string }): Promise<TeamInvite> {
  await connection();
  const { data, error } = await getSupabase().rpc("get_team_invite", {
    p_member_id: member.memberId,
    p_member_token: member.memberToken,
  });
  if (error || !data) {
    if (error?.message.includes("Only a team admin or manager")) return { ok: false, reason: "not-allowed" };
    console.error("Failed to load team invite:", error);
    return { ok: false, reason: "error" };
  }

  const row = data as { code: string; expires_at: string; created_at: string; team_name: string; time_zone: string };
  return {
    ok: true,
    invite: {
      code: row.code,
      expiresAt: row.expires_at,
      createdAt: row.created_at,
      teamName: row.team_name,
      timeZone: row.time_zone,
    },
  };
}
