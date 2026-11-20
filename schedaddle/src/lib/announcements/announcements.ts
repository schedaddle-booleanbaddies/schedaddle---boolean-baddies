import { DateTime } from "luxon";
import type { TeamRole } from "../teams/roles";

/**
 * PB-17: rules shared by the compose dialog, the post action and the feed.
 * Limits match the checks in migrations 014 and 015.
 */

export const TITLE_MAX = 120;
export const BODY_MAX = 2000;

/**
 * Languages an announcement can also be sent in (Figma "Compose
 * Announcement"). The main message is English.
 */
export const LANGUAGES = [
  { code: "es", name: "Español" },
  { code: "fr", name: "Français" },
  { code: "vi", name: "Tiếng Việt" },
  { code: "tl", name: "Tagalog" },
  { code: "zh", name: "中文" },
  { code: "ko", name: "한국어" },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];

export function languageName(code: string): string {
  return LANGUAGES.find((language) => language.code === code)?.name ?? code.toUpperCase();
}

export function isLanguageCode(code: string): code is LanguageCode {
  return LANGUAGES.some((language) => language.code === code);
}

export type Announcement = {
  id: string;
  title: string | null;
  body: string;
  /** The same message in another language, or null. */
  second: { language: string; body: string } | null;
  authorName: string;
  authorRole: TeamRole | null;
  createdAt: string;
  /** When the text last changed (migration 028), or null. */
  editedAt: string | null;
  /** Posted by the reader, so they can edit or delete it. */
  mine: boolean;
};

/**
 * The first problem with a draft announcement, or null if it can be posted
 * (AC 4). `second` is the other-language version when that's switched on.
 */
export function announcementProblem(
  title: string,
  body: string,
  second: { language: string; body: string } | null = null,
): string | null {
  if (!body.trim()) return "Write a message before posting. Blank announcements can't be posted.";
  if (body.trim().length > BODY_MAX) return `Keep the message under ${BODY_MAX} characters.`;
  if (title.trim().length > TITLE_MAX) return `Keep the title under ${TITLE_MAX} characters.`;
  if (second) {
    if (!isLanguageCode(second.language)) return "Choose a language from the list.";
    const name = languageName(second.language);
    if (!second.body.trim()) return `Add the ${name} message, or turn off the second language.`;
    if (second.body.trim().length > BODY_MAX) return `Keep the ${name} message under ${BODY_MAX} characters.`;
  }
  return null;
}

/** Newest first (AC 2); ties broken by id, as get_team_announcements does. */
export function newestFirst(announcements: readonly Announcement[]): Announcement[] {
  const time = (a: Announcement) => DateTime.fromISO(a.createdAt).toMillis();
  return [...announcements].sort((a, b) => time(b) - time(a) || b.id.localeCompare(a.id));
}

/**
 * "Just now", "5 min ago", "2h ago", "Yesterday", "3 days ago", then a date
 * like "Apr 14" (or "Apr 14, 2025" in another year), in the team's time zone.
 */
export function postedLabel(createdAt: string, now: DateTime, zone: string): string {
  const posted = DateTime.fromISO(createdAt).setZone(zone);
  const current = now.setZone(zone);
  const minutes = Math.floor(current.diff(posted, "minutes").minutes);

  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;

  const days = Math.round(current.startOf("day").diff(posted.startOf("day"), "days").days);
  if (days === 0) return `${Math.floor(minutes / 60)}h ago`;
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;

  return posted.toFormat(posted.year === current.year ? "LLL d" : "LLL d, yyyy");
}

export function initialOf(name: string): string {
  return name.trim()[0]?.toUpperCase() ?? "?";
}

/** The Figma's avatar tints (peach, sage, pink), picked by name so each author keeps one. */
const AVATAR_TINTS = ["#fde9dc", "#e4ece6", "#f6e1ef"] as const;

export function avatarTint(name: string): string {
  let hash = 0;
  for (const char of name.trim().toLowerCase()) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  return AVATAR_TINTS[hash % AVATAR_TINTS.length]!;
}
