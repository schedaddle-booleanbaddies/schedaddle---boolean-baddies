import type { TeamRole } from "../teams/roles";

/**
 * The teams the demo user, Riley Chen, belongs to. The app acts as Riley on
 * these when nobody is signed in, or the signed-in account isn't on a team
 * yet (see ./current-user.ts).
 *
 * A member is per team (team_members), so Riley has one member ID and token
 * in each. Scrum 1 is the full demo team (supabase/seeds/pb05_demo_team.sql,
 * token from pb02_demo_availability.sql). Project 5 is the empty team for
 * PB-21's empty states (supabase/seeds/pb21_demo_empty_team.sql). Roles and
 * titles match those seeds: Riley is a member of Scrum 1 and the manager of
 * Project 5 (PB-18).
 *
 * The first one is the default, so anyone who never switches stays on
 * Scrum 1 and every other demo works as before.
 */

export type DemoMembership = {
  teamId: string;
  teamName: string;
  memberId: string;
  memberToken: string;
  role: TeamRole;
  title: string | null;
};

export const DEMO_MEMBERSHIPS: readonly DemoMembership[] = [
  {
    teamId: "a0000000-0000-4000-8000-000000000001",
    teamName: "Scrum 1",
    memberId: "b0000000-0000-4000-8000-000000000006",
    memberToken: "f26f6963-30b4-4aa5-a9f6-4a1c381ec91d",
    role: "member",
    title: "Shift Lead",
  },
  {
    teamId: "a0000000-0000-4000-8000-000000000021",
    teamName: "Project 5",
    memberId: "b0000000-0000-4000-8000-000000000021",
    memberToken: "77bc5d63-e46e-422f-9fd8-7d39cc88b94b",
    role: "manager",
    title: "Shift Lead",
  },
];

/**
 * Cookie holding the chosen team's ID. It only ever selects from the user's
 * own teams, or the list above for the demo (see ./current-user.ts).
 */
export const TEAM_COOKIE = "schedaddle-team";

/**
 * The chosen team from a non-empty list, or the list's first team (the
 * default) when the choice is missing or isn't one of them. getCurrentUser
 * uses it for real teams too, which come newest first.
 */
export function pickTeam<T extends { teamId: string }>(memberships: readonly T[], teamId: string | undefined | null): T {
  return memberships.find((membership) => membership.teamId === teamId) ?? memberships[0]!;
}

/** The membership for a chosen team, or the default when the choice is missing or unknown. */
export function pickMembership(teamId: string | undefined | null): DemoMembership {
  return pickTeam(DEMO_MEMBERSHIPS, teamId);
}
