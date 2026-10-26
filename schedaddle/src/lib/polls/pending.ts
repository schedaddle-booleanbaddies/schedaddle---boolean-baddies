/**
 * PB-16: who is waiting on whom, for the dashboard's Pending responses card.
 *
 * The data comes from get_pending_responses (migration 017) in both
 * directions: polls waiting on you, and people who haven't answered your
 * polls. These helpers turn it into the card's rows, oldest wait first, with
 * how long each has been waiting (AC 3).
 */

export type PendingData = {
  /** Open polls you were asked and haven't answered (AC 5). */
  waitingOnYou: {
    eventId: string;
    title: string;
    sentAt: string;
    organizerName: string | null;
    inviteToken: string;
  }[];
  /** People who haven't answered your open polls, one row per person (AC 1). */
  waitingOnOthers: {
    eventId: string;
    title: string;
    sentAt: string;
    organizerToken: string;
    memberId: string;
    displayName: string;
  }[];
};

export type PendingRow = {
  key: string;
  /** First name, as the Figma card shows it. */
  name: string;
  sentAt: string;
  /** The poll's name. */
  detail: string;
  href: string;
};

/** Rows shown per group before "+ N more". */
export const ROWS_PER_GROUP = 3;

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? "" : "s"} ago`;
}

/** "just now", "5 minutes ago", "3 hours ago", "yesterday", "4 days ago", "2 weeks ago". */
export function waitingTime(sentAt: string, now: Date): string {
  const elapsed = now.getTime() - Date.parse(sentAt);
  if (!Number.isFinite(elapsed) || elapsed < MINUTE) return "just now";
  if (elapsed < HOUR) return plural(Math.floor(elapsed / MINUTE), "minute");
  if (elapsed < DAY) return plural(Math.floor(elapsed / HOUR), "hour");
  const days = Math.floor(elapsed / DAY);
  if (days === 1) return "yesterday";
  if (days < 14) return plural(days, "day");
  return plural(Math.floor(days / 7), "week");
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || name;
}

export function waitingOnYouRows(data: PendingData): PendingRow[] {
  return data.waitingOnYou.map((poll) => ({
    key: poll.eventId,
    name: poll.organizerName ? firstName(poll.organizerName) : "Your team",
    sentAt: poll.sentAt,
    detail: poll.title,
    href: `/poll/${poll.inviteToken}`,
  }));
}

export function waitingOnOthersRows(data: PendingData): PendingRow[] {
  return data.waitingOnOthers.map((person) => ({
    key: `${person.eventId}:${person.memberId}`,
    name: firstName(person.displayName),
    sentAt: person.sentAt,
    detail: person.title,
    href: `/availability/polls/${person.eventId}/${person.organizerToken}`,
  }));
}

/** The first `max` rows, and how many more there are. */
export function limitRows<T>(rows: T[], max = ROWS_PER_GROUP): { shown: T[]; more: number } {
  return { shown: rows.slice(0, max), more: Math.max(0, rows.length - max) };
}
