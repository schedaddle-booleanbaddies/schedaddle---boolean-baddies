import { DateTime } from "luxon";

/**
 * PB-18: team roles and what each one can do.
 *
 * A member's role lives on team_members.role (migration 018). The database
 * functions enforce these rules; the helpers here decide what the Teams
 * screen offers and explains, so they must agree with the migrations (018,
 * and 019 for invite codes).
 */

export const TEAM_ROLES = ["admin", "manager", "member"] as const;

export type TeamRole = (typeof TEAM_ROLES)[number];

export function isTeamRole(value: unknown): value is TeamRole {
  return typeof value === "string" && (TEAM_ROLES as readonly string[]).includes(value);
}

const LABELS: Record<TeamRole, string> = { admin: "Admin", manager: "Manager", member: "Member" };

export function roleLabel(role: TeamRole): string {
  return LABELS[role];
}

/** Build and publish shifts and approve swaps (PB-05, PB-06), through get_schedule_link. */
export function canManageSchedule(role: TeamRole): boolean {
  return role === "admin" || role === "manager";
}

/** Through set_member_role. */
export function canChangeRoles(role: TeamRole): boolean {
  return role === "admin";
}

/** See, share and regenerate the team's invite code (PB-19), through get_team_invite. */
export function canInvite(role: TeamRole): boolean {
  return role === "admin" || role === "manager";
}

const SUMMARIES: Record<TeamRole, string> = {
  admin:
    "Admins can open the schedule to build and publish shifts, approve swaps, invite people, and change anyone's role.",
  manager:
    "Managers can open the schedule to build and publish shifts, approve swaps, and invite people, but can't change roles.",
  member: "Members can see the team and post announcements, but can't open the schedule or change roles.",
};

/** What the role can do, in one sentence, for the "Your role" card. */
export function roleSummary(role: TeamRole): string {
  return SUMMARIES[role];
}

/** The permission matrix (AC 3), one row per action, with the roles allowed it. */
export const ROLE_PERMISSIONS: readonly { label: string; roles: readonly TeamRole[] }[] = [
  { label: "See the team, its members and their roles", roles: ["admin", "manager", "member"] },
  { label: "Post announcements", roles: ["admin", "manager", "member"] },
  { label: "Open the schedule: build and publish shifts, approve swaps", roles: ["admin", "manager"] },
  { label: "Invite people with the team code", roles: ["admin", "manager"] },
  { label: "Change members' roles", roles: ["admin"] },
];

const RANK: Record<TeamRole, number> = { admin: 0, manager: 1, member: 2 };

/** Admins, then managers, then members, each by name, as get_team_overview lists them. */
export function compareMembers(
  a: { role: TeamRole; displayName: string },
  b: { role: TeamRole; displayName: string },
): number {
  return RANK[a.role] - RANK[b.role] || a.displayName.localeCompare(b.displayName);
}

/**
 * "Shift Lead · You": the member's job title, and You for the current user.
 * Empty when there's neither. The role isn't repeated here: every member's
 * role is on a badge beside their name (PB-18 AC 1), title or not.
 */
export function memberSubtitle(member: { title: string | null; isMe: boolean }): string {
  const parts = [member.title?.trim()].filter(Boolean);
  if (member.isMe) parts.push("You");
  return parts.join(" · ");
}

/** "RC" for Riley Chen: the first letters of the first two words. */
export function initialsOf(name: string): string {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => [...word][0]!.toUpperCase())
    .join("");
  return initials || "?";
}

/** Limits match the checks in migration 018. */
export const TEAM_NAME_MAX = 80;
export const TEAM_DESCRIPTION_MAX = 280;

/** Counted the way Postgres's char_length does, so emoji count once. */
function characters(text: string): number {
  return [...text].length;
}

/** The first problem with a new team, or null if it can be created (AC 1). */
export function createTeamProblem(name: string, description: string): string | null {
  if (!name.trim()) return "Give the team a name.";
  if (characters(name.trim()) > TEAM_NAME_MAX) return `Team names can be up to ${TEAM_NAME_MAX} characters.`;
  if (characters(description.trim()) > TEAM_DESCRIPTION_MAX) {
    return `Descriptions can be up to ${TEAM_DESCRIPTION_MAX} characters.`;
  }
  return null;
}

/** "created Apr 2", or "created Apr 2, 2025" in another year, in the team's time zone. */
export function teamCreatedLabel(createdAt: string, zone: string, now: DateTime = DateTime.now()): string {
  const created = DateTime.fromISO(createdAt).setZone(zone).setLocale("en-US");
  const current = now.setZone(zone);
  return `created ${created.toFormat(created.year === current.year ? "LLL d" : "LLL d, yyyy")}`;
}

export function memberCountLabel(count: number): string {
  return `${count} ${count === 1 ? "member" : "members"}`;
}
