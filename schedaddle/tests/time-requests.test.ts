import { describe, expect, it } from "vitest";
import { replyHref, timeRequestProblem, timeRequestsFromRows } from "../src/lib/booking/time-requests";

const good = { name: "Jordan Kim", email: "jordan@example.com", preferred: "Any morning next week" };

describe("checking a time request before sending (PB-20 AC 1)", () => {
  it("accepts a complete request", () => {
    expect(timeRequestProblem(good)).toBeNull();
  });

  it("needs to know when suits them", () => {
    expect(timeRequestProblem({ ...good, preferred: "   " })).toMatch(/when suits you/);
    expect(timeRequestProblem({ ...good, preferred: "a".repeat(501) })).toMatch(/500/);
  });

  it("needs a name and a real-looking email", () => {
    expect(timeRequestProblem({ ...good, name: " " })).toMatch(/name/);
    expect(timeRequestProblem({ ...good, email: "" })).toMatch(/email/);
    expect(timeRequestProblem({ ...good, email: "jordan@example" })).toMatch(/valid email/);
    expect(timeRequestProblem({ ...good, email: "jo rdan@example.com" })).toMatch(/valid email/);
  });

  it("ignores spaces around the values", () => {
    expect(timeRequestProblem({ name: " Jo ", email: " jo@example.com ", preferred: " Friday " })).toBeNull();
  });
});

describe("the host's pending requests (PB-20 AC 2)", () => {
  it("reads rows from the database", () => {
    expect(
      timeRequestsFromRows([
        {
          id: "r1",
          link_id: "l1",
          link_name: "Quick chat",
          guest_name: "Jordan",
          guest_email: "jordan@example.com",
          preferred: "Any morning",
          created_at: "2026-11-25T10:00:00Z",
        },
      ]),
    ).toEqual([
      {
        id: "r1",
        linkId: "l1",
        linkName: "Quick chat",
        guestName: "Jordan",
        guestEmail: "jordan@example.com",
        preferred: "Any morning",
        createdAt: "2026-11-25T10:00:00Z",
      },
    ]);
  });

  it("copes with nothing, or a malformed row", () => {
    expect(timeRequestsFromRows(null)).toEqual([]);
    expect(timeRequestsFromRows([{ id: 3 }, null])).toEqual([]);
  });

  it("offers a reply email that quotes what they asked for", () => {
    const href = replyHref({ guestEmail: "jordan@example.com", linkName: "Quick chat", preferred: "Any morning" });
    expect(href.startsWith("mailto:jordan@example.com?subject=")).toBe(true);
    expect(decodeURIComponent(href)).toContain("Re: your request for Quick chat");
    expect(decodeURIComponent(href)).toContain("You asked for: Any morning");
  });
});
