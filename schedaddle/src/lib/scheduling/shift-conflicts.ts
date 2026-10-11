/**
 * PB-05: does a team member's submitted availability cover a shift?
 *
 * Availability is stored as the ranges someone marked available (PB-02,
 * PB-10, PB-11), so anything outside those ranges counts as unavailable. A
 * shift is only clear when its whole span is covered. A shift that is mostly
 * covered still conflicts, because the manager needs to see the gap before
 * the schedule goes out.
 *
 * Ranges are half-open, [start, end): 9–12 and 12–5 together cover 9–5, and a
 * shift ending at 12 does not overlap one starting at 12.
 */

export type TimeRange = { start: Date; end: Date };

export type ShiftCheckStatus = "available" | "conflict" | "no-availability";

export type ShiftCheck = {
  status: ShiftCheckStatus;
  /** Parts of the shift outside the member's availability, in time order. */
  unavailable: TimeRange[];
  /** IDs of the member's other shifts that overlap this one. */
  overlapping: string[];
};

/** Longest shift we accept, matching the 24-hour cap on availability ranges. */
export const MAX_SHIFT_HOURS = 24;

/** Returns a message explaining what's wrong with a shift's times, or null. */
export function validateShiftTimes(start: Date, end: Date): string | null {
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return "Enter a start and end time.";
  }
  if (end <= start) {
    return "The shift has to end after it starts.";
  }
  if (end.getTime() - start.getTime() > MAX_SHIFT_HOURS * 60 * 60 * 1000) {
    return `A shift can't be longer than ${MAX_SHIFT_HOURS} hours.`;
  }
  return null;
}

function overlaps(a: TimeRange, b: TimeRange): boolean {
  return a.start < b.end && b.start < a.end;
}

/** Sorts ranges and joins any that overlap or touch. */
function merge(ranges: TimeRange[]): TimeRange[] {
  const sorted = ranges
    .filter((range) => range.end > range.start)
    .sort((a, b) => a.start.getTime() - b.start.getTime());

  const merged: TimeRange[] = [];
  for (const range of sorted) {
    const last = merged[merged.length - 1];
    if (last && range.start <= last.end) {
      if (range.end > last.end) last.end = range.end;
    } else {
      merged.push({ start: range.start, end: range.end });
    }
  }
  return merged;
}

/** The parts of `shift` that no availability range covers. */
export function uncoveredParts(shift: TimeRange, availability: TimeRange[]): TimeRange[] {
  const gaps: TimeRange[] = [];
  let cursor = shift.start;

  for (const range of merge(availability)) {
    if (range.end <= cursor) continue;
    if (range.start >= shift.end) break;
    if (range.start > cursor) gaps.push({ start: cursor, end: range.start });
    if (range.end > cursor) cursor = range.end;
    if (cursor >= shift.end) break;
  }

  if (cursor < shift.end) gaps.push({ start: cursor, end: shift.end });
  return gaps;
}

/**
 * Checks one member against one shift.
 *
 * `availability` is null when the member hasn't submitted availability for the
 * period, which is different from submitting it with nothing free: we can't
 * call that a conflict, but the manager should know they're guessing.
 *
 * `otherShifts` are the member's other assignments, so double-booking someone
 * shows up as a conflict too. The shift itself is skipped by ID.
 */
export function checkShift(
  shift: TimeRange & { id?: string },
  availability: TimeRange[] | null,
  otherShifts: (TimeRange & { id: string })[] = [],
): ShiftCheck {
  const unavailable = availability === null ? [] : uncoveredParts(shift, availability);
  const overlapping = otherShifts
    .filter((other) => other.id !== shift.id && overlaps(shift, other))
    .map((other) => other.id);

  let status: ShiftCheckStatus = "available";
  if (unavailable.length > 0 || overlapping.length > 0) status = "conflict";
  else if (availability === null) status = "no-availability";

  return { status, unavailable, overlapping };
}
