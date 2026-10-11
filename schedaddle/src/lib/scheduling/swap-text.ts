import { describeGaps } from "./schedule-week";
import type { ShiftCheck } from "./shift-conflicts";
import type { SwapStatus } from "./shift-swaps";

/**
 * Wording for PB-06 swaps, shared by the member and manager screens so a
 * request reads the same to everyone involved.
 */

export type Tone = "ok" | "warn" | "bad";

/**
 * One person's PB-05 check against the shift they'd take, in a sentence.
 * Pass `isYou` when the reader is that person: "You're available…".
 */
export function checkSentence(
  name: string,
  check: ShiftCheck,
  zone: string,
  isYou = false,
): { text: string; tone: Tone } {
  const who = isYou ? "You" : name;
  const would = isYou ? "you'd" : "they'd";

  if (check.status === "available") {
    return { text: `${who} ${isYou ? "are" : "is"} available for the shift ${would} take.`, tone: "ok" };
  }
  if (check.status === "no-availability") {
    return { text: `${who} ${isYou ? "haven't" : "hasn't"} submitted availability for that week.`, tone: "warn" };
  }
  const parts: string[] = [];
  if (check.unavailable.length > 0) {
    parts.push(`${isYou ? "aren't" : "isn't"} available ${describeGaps(check.unavailable, zone)}`);
  }
  if (check.overlapping.length > 0) parts.push("would be double-booked");
  return { text: `${who} ${parts.join(" and ")} on the shift ${would} take.`, tone: "bad" };
}

/** Where a swap is up to, e.g. "Waiting for Maya Alvarez". */
export function statusText(status: SwapStatus, teammateName: string, managerName: string): string {
  switch (status) {
    case "pending_teammate":
      return `Waiting for ${teammateName}`;
    case "pending_manager":
      return `Waiting for ${managerName}`;
    case "approved":
      return "Approved";
    case "declined":
      return "Declined";
    case "cancelled":
      return "Cancelled";
  }
}
