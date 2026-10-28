"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { DEMO_MEMBERSHIPS, TEAM_COOKIE } from "./demo-memberships";

/**
 * Switch which of Riley's demo teams the app acts in (the Team pill in the
 * header). Server actions can be called with a plain POST, so only a team
 * from the demo list is accepted. The choice lives in this browser only, so
 * it never changes what anyone else sees.
 */
export async function switchTeam(teamId: string): Promise<{ ok: boolean }> {
  if (!DEMO_MEMBERSHIPS.some((membership) => membership.teamId === teamId)) return { ok: false };

  (await cookies()).set(TEAM_COOKIE, teamId, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
  });
  refresh();
  return { ok: true };
}
