import { cookies } from "next/headers";
import { CURRENT_USER } from "@/components/app/navigation";
import { TEAM_COOKIE, pickMembership } from "./demo-memberships";

/**
 * Who is using the app.
 *
 * STAND-IN until login exists. Everyone is Riley Chen, on whichever of
 * Riley's demo teams was picked with the Team pill in the header (Scrum 1
 * unless switched; see ./demo-memberships.ts). Database functions check the
 * member token, the same way PB-05's manager link works.
 *
 * This is the auth seam: when login lands, replace the body of
 * getCurrentUser with the signed-in member and nothing that calls it needs
 * to change. Only import it from server code, so the token never reaches
 * the browser.
 */

export type CurrentUser = {
  memberId: string;
  teamId: string;
  teamName: string;
  memberToken: string;
  name: string;
  initials: string;
};

export async function getCurrentUser(): Promise<CurrentUser> {
  const membership = pickMembership((await cookies()).get(TEAM_COOKIE)?.value);
  return {
    memberId: membership.memberId,
    teamId: membership.teamId,
    teamName: membership.teamName,
    memberToken: membership.memberToken,
    name: CURRENT_USER.name,
    initials: CURRENT_USER.initials,
  };
}
