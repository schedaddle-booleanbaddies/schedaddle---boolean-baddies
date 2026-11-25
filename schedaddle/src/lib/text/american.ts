/**
 * Some messages come straight from database functions written in British
 * English (e.g. migration 004's "can no longer be cancelled", or 019's
 * "This code expired on 13 April."). The app matches on their exact text,
 * so the database keeps them; this turns them into American English just
 * before they're shown.
 */

const MONTHS =
  "January|February|March|April|May|June|July|August|September|October|November|December";

export function americanMessage(message: string): string {
  return (
    message
      // cancelled / cancelling -> canceled / canceling, keeping the capital.
      .replace(/\b([Cc])ancell(ed|ing)\b/g, "$1ancel$2")
      // "13 April" -> "April 13"
      .replace(new RegExp(`\\b(\\d{1,2}) (${MONTHS})\\b`, "g"), "$2 $1")
  );
}
