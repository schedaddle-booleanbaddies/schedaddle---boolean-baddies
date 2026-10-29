"use server";

import { refresh, revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSignedInAccount } from "@/lib/auth/account";
import { displayNameFor } from "@/lib/auth/account-key";
import { getMembershipFor, getMemberships } from "@/lib/auth/current-user";
import { TEAM_COOKIE } from "@/lib/auth/demo-memberships";
import { looksLikeId } from "@/lib/scheduling/schedule-data";
import { getSupabase } from "@/lib/supabase/client";
import { createTeamProblem, isTeamRole } from "@/lib/teams/roles";

/**
 * PB-18: create a team (AC 1) and change a member's role (AC 3).
 *
 * Server actions can be called with a plain POST, so everything is checked
 * again here, and create_team and set_member_role (migration 018) check the
 * account key or member token, and the rules, once more.
 */

export type CreateTeamResult = { ok: false; message: string } | null;

export type ChangeRoleResult = { ok: boolean; message: string } | null;

/** Messages raised by create_team (migration 018) that are safe and useful to show. */
const CREATE_ERRORS = [
  "Sign in again to continue",
  "Give the team a name",
  "Team names can be up to 80 characters",
  "Descriptions can be up to 280 characters",
  "Add your name before creating a team",
  "You've created or joined too many teams today. Try again tomorrow",
  "You can be on at most 50 teams",
];

/** Messages raised by set_member_role (migration 018) that are safe and useful to show. */
const ROLE_ERRORS = [
  "Only a team admin can change roles",
  "Choose admin, manager or member",
  "Member is not on this team",
  "A team needs at least one admin. Make someone else an admin first",
];

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/** The signed-in account becomes the new team's admin, and the app switches to it. */
export async function createTeam(_previous: CreateTeamResult, formData: FormData): Promise<CreateTeamResult> {
  const name = field(formData, "name");
  const description = field(formData, "description");

  const account = await getSignedInAccount();
  if (!account) return { ok: false, message: "Sign in to create a team." };

  const problem = createTeamProblem(name, description);
  if (problem) return { ok: false, message: problem };

  const { data, error } = await getSupabase().rpc("create_team", {
    p_account_key: account.accountKey,
    p_name: name.trim(),
    p_description: description.trim() || null,
    // The creator appears on the team under their account name.
    p_display_name: displayNameFor(account.name, account.email),
  });

  if (error || !data) {
    const known = CREATE_ERRORS.find((message) => error?.message.includes(message));
    if (!known) console.error("Creating team failed:", error);
    return { ok: false, message: known ? `${error!.message}.` : "Your team wasn't created. Try again." };
  }

  // Same cookie as the Team pill (lib/auth/switch-team.ts), so the app opens on the new team.
  const { team_id: teamId } = data as { team_id: string; member_id: string };
  (await cookies()).set(TEAM_COOKIE, teamId, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
  });

  // Every screen shows the current team, so all of them change.
  revalidatePath("/", "layout");
  redirect("/teams");
}

/**
 * An admin changes a member's role on the team the Teams screen showed.
 * TeamsScreen binds teamId, so switching team in another tab in between
 * can't point the change at a different team.
 */
export async function changeRole(
  teamId: string,
  _previous: ChangeRoleResult,
  formData: FormData,
): Promise<ChangeRoleResult> {
  const memberId = field(formData, "memberId");
  const role = field(formData, "role");

  const [{ isDemo }, me] = await Promise.all([getMemberships(), getMembershipFor(teamId)]);
  // The demo teams are shared by everyone who isn't on a team, so nobody manages them.
  if (isDemo) return { ok: false, message: "Sign in to manage a team." };
  if (!me) return { ok: false, message: "You're not on this team." };
  if (!isTeamRole(role)) return { ok: false, message: "Choose admin, manager or member." };
  if (!looksLikeId(memberId)) return { ok: false, message: "Member is not on this team." };

  const { error } = await getSupabase().rpc("set_member_role", {
    p_member_id: me.memberId,
    p_member_token: me.memberToken,
    p_target_member_id: memberId,
    p_role: role,
  });

  if (error) {
    const known = ROLE_ERRORS.find((message) => error.message.includes(message));
    if (!known) console.error("Changing role failed:", error);
    return { ok: false, message: known ? `${error.message}.` : "The role didn't change. Try again." };
  }

  // The member list, the sidebar and the Open Schedule button can all change.
  refresh();
  return { ok: true, message: "Role updated." };
}
