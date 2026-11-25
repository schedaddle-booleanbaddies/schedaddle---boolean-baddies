import { describe, expect, it } from "vitest";
import {
  checkShift,
  uncoveredParts,
  validateShiftTimes,
  type TimeRange,
} from "../src/lib/scheduling/shift-conflicts";

/** Monday, April 13, 2026, UTC, so the tests don't depend on the machine's zone. */
const at = (day: number, hour: number, minute = 0) =>
  new Date(Date.UTC(2026, 3, 13 + day, hour, minute));

const range = (day: number, from: number, to: number): TimeRange => ({
  start: at(day, from),
  end: at(day, to),
});

describe("checkShift against availability", () => {
  it("accepts a member whose availability covers the whole shift (AC 2)", () => {
    const result = checkShift(range(0, 9, 12), [range(0, 8, 17)]);
    expect(result).toEqual({ status: "available", unavailable: [], overlapping: [] });
  });

  it("treats touching ranges as continuous cover", () => {
    const result = checkShift(range(0, 9, 17), [range(0, 9, 12), range(0, 12, 17)]);
    expect(result.status).toBe("available");
  });

  it("flags a member who isn't available at all during the shift (AC 3)", () => {
    const result = checkShift(range(0, 9, 12), [range(0, 13, 17)]);
    expect(result.status).toBe("conflict");
    expect(result.unavailable).toEqual([range(0, 9, 12)]);
  });

  it("flags a shift that is only partly covered and names the gap", () => {
    const result = checkShift(range(0, 9, 17), [range(0, 9, 13)]);
    expect(result.status).toBe("conflict");
    expect(result.unavailable).toEqual([range(0, 13, 17)]);
  });

  it("finds gaps in the middle and at both ends", () => {
    const gaps = uncoveredParts(range(0, 8, 18), [range(0, 9, 11), range(0, 13, 17)]);
    expect(gaps).toEqual([range(0, 8, 9), range(0, 11, 13), range(0, 17, 18)]);
  });

  it("merges overlapping ranges that arrive out of order", () => {
    const result = checkShift(range(0, 9, 17), [range(0, 12, 17), range(0, 8, 13)]);
    expect(result.status).toBe("available");
  });

  it("reports no availability, not a conflict, when the member hasn't submitted any", () => {
    const result = checkShift(range(0, 9, 12), null);
    expect(result).toEqual({ status: "no-availability", unavailable: [], overlapping: [] });
  });

  it("treats submitted-but-empty availability as unavailable", () => {
    const result = checkShift(range(0, 9, 12), []);
    expect(result.status).toBe("conflict");
    expect(result.unavailable).toEqual([range(0, 9, 12)]);
  });

  it("covers an overnight shift with availability on both days", () => {
    const shift = { start: at(0, 22), end: at(1, 6) };
    const result = checkShift(shift, [{ start: at(0, 20), end: at(1, 0) }, range(1, 0, 7)]);
    expect(result.status).toBe("available");
  });
});

describe("checkShift against the member's other shifts", () => {
  const availableAllDay = [range(0, 0, 24)];

  it("flags double-booking even when availability is fine", () => {
    const result = checkShift({ id: "a", ...range(0, 9, 12) }, availableAllDay, [
      { id: "b", ...range(0, 11, 14) },
    ]);
    expect(result.status).toBe("conflict");
    expect(result.overlapping).toEqual(["b"]);
  });

  it("allows back-to-back shifts", () => {
    const result = checkShift({ id: "a", ...range(0, 9, 12) }, availableAllDay, [
      { id: "b", ...range(0, 12, 15) },
    ]);
    expect(result.status).toBe("available");
  });

  it("doesn't count the shift as overlapping itself", () => {
    const shift = { id: "a", ...range(0, 9, 12) };
    expect(checkShift(shift, availableAllDay, [shift]).status).toBe("available");
  });

  it("flags double-booking for a member with no availability submitted", () => {
    const result = checkShift({ id: "a", ...range(0, 9, 12) }, null, [
      { id: "b", ...range(0, 10, 11) },
    ]);
    expect(result.status).toBe("conflict");
  });
});

describe("validateShiftTimes", () => {
  it("accepts a normal shift", () => {
    expect(validateShiftTimes(at(0, 9), at(0, 17))).toBeNull();
  });

  it("rejects a shift that ends before or when it starts", () => {
    expect(validateShiftTimes(at(0, 17), at(0, 9))).toMatch(/end after it starts/);
    expect(validateShiftTimes(at(0, 9), at(0, 9))).toMatch(/end after it starts/);
  });

  it("rejects a shift longer than 24 hours", () => {
    expect(validateShiftTimes(at(0, 9), at(1, 10))).toMatch(/24 hours/);
  });

  it("rejects missing times", () => {
    expect(validateShiftTimes(new Date(NaN), at(0, 9))).toMatch(/start and end/);
  });
});
