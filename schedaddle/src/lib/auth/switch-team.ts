"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { getMemberships } from "./current-user";
import { TEAM_COOKIE } from "./demo-memberships";

/**
 * Switch which team the app acts in (the Team pill in the header): one of
 * the signed-in user's teams, or Riley's demo teams when they aren't on one
 * (see ./current-user.ts). Server actions can be called with a plain POST,
 * so only a team from that list is accepted. The choice lives in this
 * browser only, so it never changes what anyone else sees.
 */
export async function switchTeam(teamId: string): Promise<{ ok: boolean }> {
  const { memberships } = await getMemberships();
  if (!memberships.some((membership) => membership.teamId === teamId)) return { ok: false };

  (await cookies()).set(TEAM_COOKIE, teamId, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
  });
  refresh();
  return { ok: true };
}
