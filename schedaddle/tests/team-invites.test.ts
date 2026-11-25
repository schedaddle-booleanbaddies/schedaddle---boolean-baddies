import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import {
  expiryLabel,
  INVITE_CODE_INPUT_MAX,
  inviteCodeProblem,
  joinPath,
  normalizeInviteCode,
  prefillCode,
  spokenCode,
} from "../src/lib/teams/invites";

describe("normalizeInviteCode (PB-19 AC 2)", () => {
  it("keeps capitals and digits, as join_team_with_code compares codes", () => {
    expect(normalizeInviteCode("SCRUM1-A4F2-K9QM")).toBe("SCRUM1A4F2K9QM");
    expect(normalizeInviteCode("scrum1-a4f2-k9qm")).toBe("SCRUM1A4F2K9QM");
    expect(normalizeInviteCode(" scrum1 a4f2k9qm ")).toBe("SCRUM1A4F2K9QM");
    expect(normalizeInviteCode("SCRUM1–A4F2 · K9QM")).toBe("SCRUM1A4F2K9QM");
  });

  it("drops letters outside A to Z before capitalizing, as the database does", () => {
    expect(normalizeInviteCode("straße")).toBe("STRAE");
  });
});

describe("inviteCodeProblem (PB-19 AC 3)", () => {
  it("needs a code", () => {
    expect(inviteCodeProblem("")).toBe("Enter an invite code.");
    expect(inviteCodeProblem("   ")).toBe("Enter an invite code.");
    expect(inviteCodeProblem(" - - ")).toBe("Enter an invite code.");
  });

  it("leaves everything else to the database", () => {
    expect(inviteCodeProblem("SCRUM1-A4F2-K9QM")).toBeNull();
    expect(inviteCodeProblem("nope")).toBeNull();
  });
});

describe("invite links (PB-19 AC 1)", () => {
  it("opens Join a Team with the code filled in", () => {
    expect(joinPath("SCRUM1-A4F2-K9QM")).toBe("/teams/join?code=SCRUM1-A4F2-K9QM");
    expect(joinPath("a b&c")).toBe("/teams/join?code=a%20b%26c");
    expect(joinPath("")).toBe("/teams/join");
  });

  it("takes the code back from ?code=", () => {
    expect(prefillCode("  SCRUM1-A4F2-K9QM ")).toBe("SCRUM1-A4F2-K9QM");
    expect(prefillCode(undefined)).toBe("");
    expect(prefillCode(["SCRUM1-A4F2-K9QM", "TEAM-AAAA-BBBB"])).toBe("");
    expect(prefillCode("x".repeat(100))).toHaveLength(INVITE_CODE_INPUT_MAX);
  });

  it("reads a code out a character at a time", () => {
    expect(spokenCode("SCRUM1-A4F2-K9QM")).toBe("S C R U M 1, A 4 F 2, K 9 Q M");
  });
});

describe("expiryLabel (PB-19 AC 1)", () => {
  const zone = "America/Los_Angeles";
  const now = DateTime.fromISO("2026-04-13T10:00:00", { zone });

  it("says when a new code expires, as the Figma does", () => {
    expect(expiryLabel("2026-04-20T17:00:00Z", zone, now)).toBe("Expires April 20 · 7 days from now");
    expect(expiryLabel("2026-04-15T17:00:00Z", zone, now)).toBe("Expires April 15 · 2 days from now");
  });

  it("says tomorrow and today near the end", () => {
    expect(expiryLabel("2026-04-14T17:00:00Z", zone, now)).toBe("Expires April 14 · tomorrow");
    expect(expiryLabel("2026-04-13T23:00:00Z", zone, now)).toBe("Expires April 13 · today");
  });

  it("counts days in the team's time zone", () => {
    // 2 AM UTC on April 15 is still April 14 in Los Angeles.
    expect(expiryLabel("2026-04-15T02:00:00Z", zone, now)).toBe("Expires April 14 · tomorrow");
  });

  it("counts the team's days when the server clock is in UTC", () => {
    // 3 AM UTC on April 14 is 8 PM on April 13 in Los Angeles.
    const serverNow = DateTime.fromISO("2026-04-14T03:00:00Z", { zone: "utc" });
    expect(expiryLabel("2026-04-21T03:00:00Z", zone, serverNow)).toBe("Expires April 20 · 7 days from now");
    expect(expiryLabel("2026-04-14T06:30:00Z", zone, serverNow)).toBe("Expires April 13 · today");
    expect(expiryLabel("2026-04-14T08:00:00Z", zone, serverNow)).toBe("Expires April 14 · tomorrow");
  });

  it("counts whole days across a clock change", () => {
    const march = DateTime.fromISO("2026-03-05T10:00:00", { zone });
    expect(expiryLabel("2026-03-12T17:00:00Z", zone, march)).toBe("Expires March 12 · 7 days from now");
  });

  it("counts whole days when the clock change skips midnight", () => {
    // Chile's clocks go from midnight to 1 AM on September 6, so that day starts at 1 AM.
    const santiago = "America/Santiago";
    const now = DateTime.fromISO("2026-09-06T12:00:00", { zone: santiago });
    expect(expiryLabel("2026-09-13T15:00:00Z", santiago, now)).toBe("Expires September 13 · 7 days from now");
  });

  it("says when a code has already expired", () => {
    expect(expiryLabel("2026-04-13T16:00:00Z", zone, now)).toBe("Expired April 13");
  });
});
