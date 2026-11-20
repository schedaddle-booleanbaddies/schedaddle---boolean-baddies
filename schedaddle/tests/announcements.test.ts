import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import {
  announcementProblem,
  avatarTint,
  BODY_MAX,
  initialOf,
  languageName,
  newestFirst,
  postedLabel,
  TITLE_MAX,
  type Announcement,
} from "../src/lib/announcements/announcements";

const zone = "America/Los_Angeles";
/** Tue, Oct 21, 2026, 3 PM Pacific. */
const now = DateTime.fromISO("2026-10-21T15:00:00", { zone });

function post(id: string, createdAt: string): Announcement {
  return { id, title: null, body: "Hi", second: null, authorName: "Riley Chen", authorRole: "member", createdAt, editedAt: null, mine: false };
}

describe("announcementProblem (PB-17 AC 4)", () => {
  it("rejects a blank or whitespace-only message with an explanation", () => {
    expect(announcementProblem("", "")).toMatch(/Write a message/);
    expect(announcementProblem("A title", "   \n\t ")).toMatch(/Write a message/);
  });

  it("accepts a message with or without a title", () => {
    expect(announcementProblem("", "Standup moved to 9:15")).toBeNull();
    expect(announcementProblem("Standup", "Moved to 9:15")).toBeNull();
  });

  it("rejects messages and titles over the database limits", () => {
    expect(announcementProblem("", "x".repeat(BODY_MAX + 1))).toMatch(/under 2000/);
    expect(announcementProblem("x".repeat(TITLE_MAX + 1), "Hi")).toMatch(/under 120/);
    expect(announcementProblem("x".repeat(TITLE_MAX), "x".repeat(BODY_MAX))).toBeNull();
  });
});

describe("announcementProblem with a second language", () => {
  it("needs the second message while the second language is on", () => {
    expect(announcementProblem("", "Standup moved", { language: "es", body: "  " })).toBe(
      "Add the Español message, or turn off the second language.",
    );
    expect(announcementProblem("", "Standup moved", { language: "es", body: "La reunión cambia" })).toBeNull();
  });

  it("still asks for the English message first", () => {
    expect(announcementProblem("", "", { language: "es", body: "Hola" })).toMatch(/Write a message/);
  });

  it("only accepts languages from the list", () => {
    expect(announcementProblem("", "Hi", { language: "xx", body: "Hi" })).toMatch(/Choose a language/);
    expect(announcementProblem("", "Hi", { language: "es", body: "x".repeat(BODY_MAX + 1) })).toMatch(/Español message under/);
  });

  it("names languages, falling back to the code", () => {
    expect(languageName("vi")).toBe("Tiếng Việt");
    expect(languageName("de")).toBe("DE");
  });
});

describe("newestFirst (PB-17 AC 2)", () => {
  it("orders posts from newest to oldest", () => {
    const sorted = newestFirst([
      post("a", "2026-10-19T09:00:00Z"),
      post("b", "2026-10-21T09:00:00Z"),
      post("c", "2026-10-20T09:00:00Z"),
    ]);
    expect(sorted.map((a) => a.id)).toEqual(["b", "c", "a"]);
  });

  it("compares instants, not text, across UTC offsets", () => {
    const sorted = newestFirst([post("utc", "2026-10-21T10:00:00+00:00"), post("pacific", "2026-10-21T04:00:00-07:00")]);
    // 04:00 Pacific is 11:00 UTC, so it's newer.
    expect(sorted.map((a) => a.id)).toEqual(["pacific", "utc"]);
  });
});

describe("postedLabel", () => {
  const at = (iso: string) => postedLabel(DateTime.fromISO(iso, { zone }).toISO()!, now, zone);

  it("describes recent posts relative to now", () => {
    expect(at("2026-10-21T14:59:40")).toBe("Just now");
    expect(at("2026-10-21T14:55:00")).toBe("5 min ago");
    expect(at("2026-10-21T13:00:00")).toBe("2h ago");
  });

  it("uses calendar days in the team's time zone", () => {
    expect(at("2026-10-20T23:30:00")).toBe("Yesterday");
    expect(at("2026-10-18T09:00:00")).toBe("3 days ago");
  });

  it("falls back to a date after a week", () => {
    expect(at("2026-10-01T09:00:00")).toBe("Oct 1");
    expect(at("2025-12-30T09:00:00")).toBe("Dec 30, 2025");
  });
});

describe("initialOf", () => {
  it("is the first letter, capitalized", () => {
    expect(initialOf(" maya ")).toBe("M");
    expect(initialOf("")).toBe("?");
  });

  it("gives each author the same avatar tint every time", () => {
    expect(avatarTint("Maya")).toBe(avatarTint(" maya "));
    expect(["#fde9dc", "#e4ece6", "#f6e1ef"]).toContain(avatarTint("Riley Chen"));
  });
});
