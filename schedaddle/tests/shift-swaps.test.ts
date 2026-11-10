import { describe, expect, it } from "vitest";
import type { Shift } from "../src/lib/scheduling/schedule-week";
import { checkSwap, whyNotSwappable } from "../src/lib/scheduling/shift-swaps";

/** Monday, April 13, 2026, UTC. */
const at = (day: number, hour: number) => new Date(Date.UTC(2026, 3, 13 + day, hour));
const BEFORE = at(-7, 0);

function shift(id: string, memberId: string | null, day: number, from: number, to: number, published = true): Shift {
  return {
    id,
    position: "Front Desk",
    start: at(day, from),
    end: at(day, to),
    memberId,
    publishedAt: published ? BEFORE : null,
  };
}

const range = (day: number, from: number, to: number) => ({ start: at(day, from), end: at(day, to) });

describe("whyNotSwappable", () => {
  const mine = shift("mine", "riley", 2, 13, 18);
  const theirs = shift("theirs", "maya", 3, 13, 18);
  const none = new Set<string>();

  it("allows two published, future shifts held by different people", () => {
    expect(whyNotSwappable(mine, theirs, none, BEFORE)).toBeNull();
  });

  it("rejects swapping with yourself", () => {
    expect(whyNotSwappable(mine, shift("x", "riley", 4, 9, 12), none, BEFORE)).toMatch(/teammate's shift/);
  });

  it("rejects open shifts", () => {
    expect(whyNotSwappable(mine, shift("x", null, 4, 9, 12), none, BEFORE)).toMatch(/someone on them/);
  });

  it("rejects drafts, since only the published schedule is real", () => {
    expect(whyNotSwappable(mine, shift("x", "maya", 4, 9, 12, false), none, BEFORE)).toMatch(/published/);
  });

  it("rejects a shift that has started", () => {
    expect(whyNotSwappable(mine, theirs, none, at(3, 14))).toMatch(/already started/);
  });

  it("rejects a shift that's already in an open swap", () => {
    expect(whyNotSwappable(mine, theirs, new Set(["theirs"]), BEFORE)).toMatch(/already in a swap/);
  });
});

describe("checkSwap", () => {
  const rileyWed = shift("riley-wed", "riley", 2, 13, 18);
  const mayaThu = shift("maya-thu", "maya", 3, 13, 18);

  it("clears both people when each is free for the other's shift", () => {
    const result = checkSwap(rileyWed, mayaThu, [rileyWed, mayaThu], {
      riley: [range(3, 9, 18)],
      maya: [range(2, 9, 18)],
    });
    expect(result?.requester.status).toBe("available");
    expect(result?.teammate.status).toBe("available");
  });

  it("flags the requester when they aren't free for the shift they'd take", () => {
    const result = checkSwap(rileyWed, mayaThu, [rileyWed, mayaThu], {
      riley: [range(3, 9, 15)],
      maya: [range(2, 9, 18)],
    });
    expect(result?.requester.status).toBe("conflict");
    expect(result?.requester.unavailable).toEqual([range(3, 15, 18)]);
    expect(result?.teammate.status).toBe("available");
  });

  it("flags double-booking with a shift the person keeps", () => {
    const rileyThuMorning = shift("riley-thu", "riley", 3, 12, 14);
    const result = checkSwap(rileyWed, mayaThu, [rileyWed, mayaThu, rileyThuMorning], {
      riley: [range(3, 0, 24)],
      maya: [range(2, 0, 24)],
    });
    expect(result?.requester.status).toBe("conflict");
    expect(result?.requester.overlapping).toEqual(["riley-thu"]);
  });

  it("doesn't count the shift someone gives away as a clash", () => {
    const rileyThu = shift("riley-thu", "riley", 3, 13, 18);
    const mayaThuSameTime = shift("maya-thu", "maya", 3, 13, 18);
    const result = checkSwap(rileyThu, mayaThuSameTime, [rileyThu, mayaThuSameTime], {
      riley: [range(3, 0, 24)],
      maya: [range(3, 0, 24)],
    });
    expect(result?.requester.status).toBe("available");
    expect(result?.teammate.status).toBe("available");
  });

  it("reports no availability for someone who hasn't submitted any", () => {
    const result = checkSwap(rileyWed, mayaThu, [rileyWed, mayaThu], { riley: null, maya: [range(2, 0, 24)] });
    expect(result?.requester.status).toBe("no-availability");
  });
});
