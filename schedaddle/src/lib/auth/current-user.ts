import { cache } from "react";
import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { CURRENT_USER } from "@/components/app/navigation";
import { initialsOf, type TeamRole } from "@/lib/teams/roles";
import { loadMyTeams } from "@/lib/teams/teams-data";
import { getSignedInAccount, type SignedInAccount } from "./account";
import { DEMO_MEMBERSHIPS, pickTeam, TEAM_COOKIE } from "./demo-memberships";

/**
 * Who is using the app, and which team they're acting in.
 *
 * Signed in and on at least one team (PB-18): their member on the team
 * picked with the Team pill in the header, else on the team they joined
 * most recently. Their teams come from get_my_teams, found by the account
 * key (./account.ts).
 *
 * Otherwise (signed out, signed in but not on a team yet, or their teams
 * couldn't be loaded) it's the demo user, Riley Chen, on Riley's demo teams
 * (./demo-memberships.ts), so every screen still works as a demo.
 *
 * This is the auth seam: database functions check the member token, the
 * same way PB-05's manager link works. Only import it from server code, so
 * tokens never reach the browser.
 */

export type CurrentUser = {
  memberId: string;
  teamId: string;
  teamName: string;
  memberToken: string;
  name: string;
  initials: string;
  role: TeamRole;
  title: string | null;
  /** Acting as the demo user rather than the signed-in account's own member. */
  isDemo: boolean;
};

/** A team the user can act in, and who they are on it. */
export type TeamChoice = {
  teamId: string;
  teamName: string;
  memberId: string;
  memberToken: string;
  role: TeamRole;
  title: string | null;
  name: string;
};

const DEMO_CHOICES: readonly TeamChoice[] = DEMO_MEMBERSHIPS.map((membership) => ({
  ...membership,
  name: CURRENT_USER.name,
}));

/**
 * The teams the user can act in: their real memberships when signed in and
 * on at least one team, else the demo ones. teamsFailed says the demo is
 * only there because the signed-in account's teams couldn't be loaded, so
 * the Teams screen doesn't tell them they aren't on a team.
 */
export const getMemberships = cache(
  async (): Promise<{
    isDemo: boolean;
    account: SignedInAccount | null;
    teamsFailed: boolean;
    memberships: TeamChoice[];
  }> => {
    const account = await getSignedInAccount();
    if (account) {
      // loadMyTeams logs and returns null when the database refuses; this catches anything else.
      const memberships = await loadMyTeams(account.accountKey).catch((error: unknown) => {
        unstable_rethrow(error);
        console.error("Failed to load teams:", error);
        return null;
      });
      if (memberships && memberships.length > 0) {
        return {
          isDemo: false,
          account,
          teamsFailed: false,
          memberships: memberships.map((membership) => ({
            teamId: membership.teamId,
            teamName: membership.teamName,
            memberId: membership.memberId,
            memberToken: membership.memberToken,
            role: membership.role,
            title: membership.title,
            name: membership.displayName,
          })),
        };
      }
      if (!memberships) return { isDemo: true, account, teamsFailed: true, memberships: [...DEMO_CHOICES] };
    }
    return { isDemo: true, account, teamsFailed: false, memberships: [...DEMO_CHOICES] };
  },
);

/** The team picked with the Team pill, else the first: the newest real team, or Scrum 1 in the demo. */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const [{ isDemo, memberships }, cookieStore] = await Promise.all([getMemberships(), cookies()]);
  const membership = pickTeam(memberships, cookieStore.get(TEAM_COOKIE)?.value);

  return {
    memberId: membership.memberId,
    teamId: membership.teamId,
    teamName: membership.teamName,
    memberToken: membership.memberToken,
    name: membership.name,
    initials: isDemo ? CURRENT_USER.initials : initialsOf(membership.name),
    role: membership.role,
    title: membership.title,
    isDemo,
  };
});

/** The user's membership of a team, or null when they aren't on it. */
export async function getMembershipFor(teamId: string): Promise<TeamChoice | null> {
  return (await getMemberships()).memberships.find((membership) => membership.teamId === teamId) ?? null;
}
