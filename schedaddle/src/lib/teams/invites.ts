import { DateTime } from "luxon";

/**
 * PB-19: team invite codes, like SCRUM1-A4F2-K9QM.
 *
 * Migration 019 makes the codes and has the final say on joining
 * (join_team_with_code); these helpers read what someone typed the way it
 * does, and word what Invite Members and Join a Team show.
 */

/** Room for a code typed with spaces. Also the most of ?code= that Join a Team keeps. */
export const INVITE_CODE_INPUT_MAX = 40;

/** Capitals and digits only, as join_team_with_code compares codes, so "scrum1 a4f2-k9qm" matches. */
export function normalizeInviteCode(input: string): string {
  return input.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

/** The problem with a code before it's sent, or null (AC 3). The database checks the rest. */
export function inviteCodeProblem(input: string): string | null {
  return normalizeInviteCode(input) ? null : "Enter an invite code.";
}

/** ?code= from an invite link, to fill in Join a Team: trimmed, and at most INVITE_CODE_INPUT_MAX characters. */
export function prefillCode(value: string | string[] | undefined): string {
  return typeof value === "string" ? value.trim().slice(0, INVITE_CODE_INPUT_MAX) : "";
}

/** The invite link: Join a Team with the code filled in. */
export function joinPath(code: string): string {
  return code ? `/teams/join?code=${encodeURIComponent(code)}` : "/teams/join";
}

/** "S C R U M 1, A 4 F 2, K 9 Q M": a character at a time, so screen readers don't read it as words. */
export function spokenCode(code: string): string {
  return code
    .split("-")
    .map((group) => [...group].join(" "))
    .join(", ");
}

/**
 * "Expires 20 April · 7 days from now", or "· tomorrow" or "· today" near
 * the end, counting days in the team's time zone (AC 1).
 */
export function expiryLabel(expiresAt: string, zone: string, now: DateTime = DateTime.now()): string {
  const expires = DateTime.fromISO(expiresAt).setZone(zone).setLocale("en-GB");
  const date = expires.toFormat("d MMMM");
  if (expires.toMillis() <= now.toMillis()) return `Expired ${date}`;

  // Rounded, as a day across a clock change isn't 24 hours.
  const days = Math.round(expires.startOf("day").diff(now.setZone(zone).startOf("day"), "days").days);
  if (days <= 0) return `Expires ${date} · today`;
  if (days === 1) return `Expires ${date} · tomorrow`;
  return `Expires ${date} · ${days} days from now`;
}
