import type { TeamAvailability } from "./availability-source";
import type { Shift } from "./schedule-week";
import { checkShift, type ShiftCheck } from "./shift-conflicts";

/**
 * PB-06: swapping two shifts between teammates.
 *
 * A swap exchanges the people on two shifts. It needs the teammate's yes and
 * then the manager's, and nothing on the schedule changes until both have
 * said yes. The database enforces the order (migration 004); these functions
 * decide what to offer and what to warn about.
 */

export type SwapStatus = "pending_teammate" | "pending_manager" | "approved" | "declined" | "cancelled";

export const OPEN_SWAP_STATUSES: readonly SwapStatus[] = ["pending_teammate", "pending_manager"];

export function isOpenSwap(status: SwapStatus): boolean {
  return OPEN_SWAP_STATUSES.includes(status);
}

/**
 * Why `mine` can't be offered for `theirs`, or null if it can. Shifts that
 * are already in an open swap are listed in `shiftsInOpenSwaps`.
 */
export function whyNotSwappable(
  mine: Shift,
  theirs: Shift,
  shiftsInOpenSwaps: ReadonlySet<string>,
  now: Date = new Date(),
): string | null {
  if (!mine.memberId || !theirs.memberId) return "Both shifts need someone on them.";
  if (mine.memberId === theirs.memberId) return "Pick a teammate's shift, not one of yours.";
  if (!mine.publishedAt || !theirs.publishedAt) return "Only published shifts can be swapped.";
  if (mine.start <= now || theirs.start <= now) return "That shift has already started.";
  if (shiftsInOpenSwaps.has(mine.id) || shiftsInOpenSwaps.has(theirs.id)) {
    return "One of those shifts is already in a swap request.";
  }
  return null;
}

/**
 * Checks each person against the shift they'd take, as PB-05 does for an
 * assignment. The shift someone gives away no longer counts against them, so
 * swapping two shifts at the same time isn't reported as double-booking.
 */
export function checkSwap(
  requesterShift: Shift,
  teammateShift: Shift,
  allShifts: Shift[],
  availability: TeamAvailability,
): { requester: ShiftCheck; teammate: ShiftCheck } | null {
  const requesterId = requesterShift.memberId;
  const teammateId = teammateShift.memberId;
  if (!requesterId || !teammateId) return null;

  const swapped = new Set([requesterShift.id, teammateShift.id]);
  const othersFor = (memberId: string) =>
    allShifts.filter((shift) => shift.memberId === memberId && !swapped.has(shift.id));

  return {
    requester: checkShift(teammateShift, availability[requesterId] ?? null, othersFor(requesterId)),
    teammate: checkShift(requesterShift, availability[teammateId] ?? null, othersFor(teammateId)),
  };
}
