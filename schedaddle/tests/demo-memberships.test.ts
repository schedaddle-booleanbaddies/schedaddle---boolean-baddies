import { describe, expect, it } from "vitest";
import { DEMO_MEMBERSHIPS, pickMembership, pickTeam } from "../src/lib/auth/demo-memberships";

describe("pickMembership", () => {
  it("defaults to Scrum 1, so anyone who never switches team sees the usual demo", () => {
    expect(pickMembership(undefined).teamName).toBe("Scrum 1");
    expect(pickMembership(null).teamName).toBe("Scrum 1");
  });

  it("picks the chosen team", () => {
    const project5 = DEMO_MEMBERSHIPS.find((membership) => membership.teamName === "Project 5")!;
    expect(pickMembership(project5.teamId)).toBe(project5);
  });

  it("ignores a team the user isn't on, falling back to the default", () => {
    expect(pickMembership("00000000-0000-4000-8000-000000000000").teamName).toBe("Scrum 1");
    expect(pickMembership("not an id").teamName).toBe("Scrum 1");
  });

  it("keeps one member and token per team", () => {
    const teams = new Set(DEMO_MEMBERSHIPS.map((membership) => membership.teamId));
    const tokens = new Set(DEMO_MEMBERSHIPS.map((membership) => membership.memberToken));
    expect(teams.size).toBe(DEMO_MEMBERSHIPS.length);
    expect(tokens.size).toBe(DEMO_MEMBERSHIPS.length);
  });
});

describe("pickTeam (PB-18: which of a signed-in user's teams the app acts in)", () => {
  // As get_my_teams lists them: most recently joined first.
  const teams = [
    { teamId: "e0000000-0000-4000-8000-000000000002", teamName: "Day Shift" },
    { teamId: "e0000000-0000-4000-8000-000000000001", teamName: "Night Shift" },
  ];

  it("defaults to the team joined most recently", () => {
    expect(pickTeam(teams, undefined).teamName).toBe("Day Shift");
  });

  it("picks the team chosen with the Team pill", () => {
    expect(pickTeam(teams, "e0000000-0000-4000-8000-000000000001").teamName).toBe("Night Shift");
  });

  it("ignores a demo team left in the cookie from before signing in", () => {
    expect(pickTeam(teams, DEMO_MEMBERSHIPS[1]!.teamId).teamName).toBe("Day Shift");
  });
});
