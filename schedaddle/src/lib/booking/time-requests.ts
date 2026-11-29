/**
 * PB-20: when a booking link is fully booked, a visitor asks for a time
 * instead (Figma 509:2, "Ask for a time instead"). The request reaches the
 * host on Availability -> Booking Links until they mark it handled
 * (migration 029).
 *
 * Pure helpers, so the form, the server action and the tests agree. The
 * database checks the same rules again.
 */

export const NAME_MAX = 100;
export const EMAIL_MAX = 254;
export const PREFERRED_MAX = 500;

export type TimeRequestInput = {
  name: string;
  email: string;
  /** When suits them, in their own words, e.g. "Any morning next week". */
  preferred: string;
};

/** A pending request, as the host sees it. */
export type TimeRequest = {
  id: string;
  linkId: string;
  linkName: string;
  guestName: string;
  guestEmail: string;
  preferred: string;
  createdAt: string;
};

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** What's wrong with a request, in words, or null if it can be sent. */
export function timeRequestProblem(input: TimeRequestInput): string | null {
  const preferred = input.preferred.trim();
  const name = input.name.trim();
  const email = input.email.trim();
  if (!preferred) return "Say when suits you.";
  if (preferred.length > PREFERRED_MAX) return `Keep it to ${PREFERRED_MAX} characters.`;
  if (!name) return "Enter your name.";
  if (name.length > NAME_MAX) return `Keep your name to ${NAME_MAX} characters.`;
  if (!email) return "Enter your email.";
  if (email.length > EMAIL_MAX || !EMAIL.test(email)) return "Enter a valid email address.";
  return null;
}

type Row = {
  id: string;
  link_id: string;
  link_name: string;
  guest_name: string;
  guest_email: string;
  preferred: string;
  created_at: string;
};

/** Rows from get_my_time_requests (029), skipping any that are malformed. */
export function timeRequestsFromRows(rows: unknown): TimeRequest[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter(
      (row): row is Row =>
        typeof row === "object" &&
        row !== null &&
        typeof (row as Row).id === "string" &&
        typeof (row as Row).guest_name === "string" &&
        typeof (row as Row).guest_email === "string" &&
        typeof (row as Row).preferred === "string",
    )
    .map((row) => ({
      id: row.id,
      linkId: row.link_id,
      linkName: row.link_name,
      guestName: row.guest_name,
      guestEmail: row.guest_email,
      preferred: row.preferred,
      createdAt: row.created_at,
    }));
}

/** A mailto: link back to the visitor, so the host can reply with a time. */
export function replyHref(request: Pick<TimeRequest, "guestEmail" | "linkName" | "preferred">): string {
  const subject = `Re: your request for ${request.linkName}`;
  const body = `You asked for: ${request.preferred}\n\n`;
  return `mailto:${request.guestEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
