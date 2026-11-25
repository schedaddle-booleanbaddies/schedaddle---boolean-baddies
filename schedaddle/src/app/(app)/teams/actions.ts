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
import { inviteCodeProblem } from "@/lib/teams/invites";
import { americanMessage } from "@/lib/text/american";
import { createTeamProblem, isTeamRole } from "@/lib/teams/roles";

/**
 * PB-18: create a team (AC 1) and change a member's role (AC 3). PB-19:
 * join a team with its invite code (AC 2, AC 3) and replace that code.
 *
 * Server actions can be called with a plain POST, so everything is checked
 * again here, and the database functions (migrations 018 and 019) check the
 * account key or member token, and the rules, once more.
 */

export type CreateTeamResult = { ok: false; message: string } | null;

export type ChangeRoleResult = { ok: boolean; message: string } | null;

export type JoinTeamResult = { ok: false; message: string } | null;

export type RegenerateInviteResult = { ok: boolean; message: string } | null;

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

/** Messages raised by join_team_with_code (migration 019) that are safe and useful to show (AC 3). */
const JOIN_ERRORS = [
  "Sign in again to continue",
  "Enter an invite code",
  "That code doesn't match a team. Check it and try again",
  "That code has been replaced. Ask a team admin for the new one",
  // "This code expired on 13 April. Ask a team admin to send you a new one": the date changes.
  "This code expired on ",
  "Add your name before joining a team",
  "You've created or joined too many teams today. Try again tomorrow",
  "You can be on at most 50 teams",
  "This team is full",
  "This team has had a lot of new members today. Try again tomorrow",
];

/** Messages raised by regenerate_team_invite (migration 019) that are safe and useful to show. */
const REGENERATE_ERRORS = [
  "Only a team admin or manager can invite people",
  "You've made too many new codes today. Try again tomorrow",
  "Couldn't make a new code. Try again",
];

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

/** Same cookie as the Team pill (lib/auth/switch-team.ts), so the app opens on that team. */
async function openTeam(teamId: string) {
  (await cookies()).set(TEAM_COOKIE, teamId, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 365,
  });
}

/**
 * The signed-in account becomes the new team's admin, and the app switches
 * to it. Invite Members opens next, with the new team's code (PB-19).
 */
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

  const { team_id: teamId } = data as { team_id: string; member_id: string };
  await openTeam(teamId);

  // Every screen shows the current team, so all of them change.
  revalidatePath("/", "layout");
  redirect(`/teams/${teamId}/invite?created=1`);
}

/**
 * The signed-in account joins the team whose invite code was entered, as a
 * member (PB-19 AC 2), and the app switches to it. Someone already on that
 * team is just taken there. A code that doesn't match, was replaced or has
 * expired adds nobody, and join_team_with_code says which (AC 3).
 */
export async function joinTeam(_previous: JoinTeamResult, formData: FormData): Promise<JoinTeamResult> {
  const code = field(formData, "code");

  const account = await getSignedInAccount();
  if (!account) return { ok: false, message: "Sign in to join a team." };

  const problem = inviteCodeProblem(code);
  if (problem) return { ok: false, message: problem };

  const { data, error } = await getSupabase().rpc("join_team_with_code", {
    p_account_key: account.accountKey,
    p_code: code,
    // They appear on the team under their account name, as a team's creator does.
    p_display_name: displayNameFor(account.name, account.email),
  });

  if (error || !data) {
    const known = JOIN_ERRORS.find((message) => error?.message.includes(message));
    if (!known) console.error("Joining team failed:", error);
    return { ok: false, message: known ? `${americanMessage(error!.message)}.` : "We couldn't add you to the team. Try again." };
  }

  const { team_id: teamId, already_member: already } = data as {
    team_id: string;
    team_name: string;
    member_id: string;
    already_member: boolean;
  };
  await openTeam(teamId);

  revalidatePath("/", "layout");
  // The team goes in the address, so the notice there only shows while that team is on screen.
  redirect(`/teams?${already ? "already" : "joined"}=${teamId}`);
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

/**
 * An admin or manager replaces the team's invite code (Regenerate Code), so
 * the old one stops working at once. Bound to the team on screen, like
 * changeRole. It reads no form fields.
 */
export async function regenerateInvite(teamId: string): Promise<RegenerateInviteResult> {
  const [{ isDemo }, me] = await Promise.all([getMemberships(), getMembershipFor(teamId)]);
  // The demo teams are shared by everyone who isn't on a team, so nobody invites people to them.
  if (isDemo) return { ok: false, message: "Sign in to invite people to your team." };
  if (!me) return { ok: false, message: "You're not on this team." };

  const { error } = await getSupabase().rpc("regenerate_team_invite", {
    p_member_id: me.memberId,
    p_member_token: me.memberToken,
  });

  if (error) {
    const known = REGENERATE_ERRORS.find((message) => error.message.includes(message));
    if (!known) console.error("Regenerating invite code failed:", error);
    return { ok: false, message: known ? `${error.message}.` : "The code didn't change. Try again." };
  }

  // Invite Members shows the new code.
  refresh();
  return { ok: true, message: "New code ready. The old one no longer works." };
}

/** Messages raised by remove_team_member (migration 027) that are safe and useful to show. */
const REMOVE_ERRORS = [
  "Only a team admin can remove members",
  "You can't remove yourself",
  "Member is not on this team",
  "A team needs at least one admin. Make someone else an admin first",
];

export type RemoveMemberResult = { ok: boolean; message: string } | null;

/**
 * An admin removes a member from the team the Teams screen showed (bound,
 * like changeRole). remove_team_member checks everything again: admins who
 * signed in only, not themselves, never the last admin.
 */
export async function removeMember(
  teamId: string,
  _previous: RemoveMemberResult,
  formData: FormData,
): Promise<RemoveMemberResult> {
  const memberId = field(formData, "memberId");

  const [{ isDemo }, me] = await Promise.all([getMemberships(), getMembershipFor(teamId)]);
  if (isDemo) return { ok: false, message: "Sign in to manage a team." };
  if (!me) return { ok: false, message: "You're not on this team." };
  if (!looksLikeId(memberId)) return { ok: false, message: "Member is not on this team." };

  const { error } = await getSupabase().rpc("remove_team_member", {
    p_member_id: me.memberId,
    p_member_token: me.memberToken,
    p_target_member_id: memberId,
  });

  if (error) {
    const known = REMOVE_ERRORS.find((message) => error.message.includes(message));
    if (!known) console.error("Removing member failed:", error);
    return { ok: false, message: known ? `${error.message}.` : "They weren't removed. Try again." };
  }

  refresh();
  return { ok: true, message: "Removed from the team." };
}
