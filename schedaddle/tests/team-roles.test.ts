import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import {
  canChangeRoles,
  canInvite,
  canManageSchedule,
  compareMembers,
  createTeamProblem,
  initialsOf,
  isTeamRole,
  memberCountLabel,
  memberSubtitle,
  ROLE_PERMISSIONS,
  roleLabel,
  roleSummary,
  TEAM_DESCRIPTION_MAX,
  TEAM_NAME_MAX,
  TEAM_ROLES,
  teamCreatedLabel,
  type TeamRole,
} from "../src/lib/teams/roles";

describe("role permissions (PB-18 AC 3)", () => {
  it("lets admins and managers open the schedule, but not members", () => {
    expect(canManageSchedule("admin")).toBe(true);
    expect(canManageSchedule("manager")).toBe(true);
    expect(canManageSchedule("member")).toBe(false);
  });

  it("lets only admins change roles", () => {
    expect(canChangeRoles("admin")).toBe(true);
    expect(canChangeRoles("manager")).toBe(false);
    expect(canChangeRoles("member")).toBe(false);
  });

  it("lets admins and managers invite people, but not members (PB-19)", () => {
    expect(canInvite("admin")).toBe(true);
    expect(canInvite("manager")).toBe(true);
    expect(canInvite("member")).toBe(false);
  });

  it("lists the same rules in the permission matrix", () => {
    const allowed = (label: RegExp) => ROLE_PERMISSIONS.find((row) => label.test(row.label))!.roles;
    expect(allowed(/^See the team/)).toEqual(["admin", "manager", "member"]);
    expect(allowed(/^Post announcements/)).toEqual(["admin", "manager", "member"]);
    expect(allowed(/^Open the schedule/)).toEqual(TEAM_ROLES.filter(canManageSchedule));
    expect(allowed(/^Invite people/)).toEqual(TEAM_ROLES.filter(canInvite));
    expect(allowed(/^Change members' roles/)).toEqual(TEAM_ROLES.filter(canChangeRoles));
  });

  it("explains every role in one sentence", () => {
    for (const role of TEAM_ROLES) {
      expect(roleSummary(role)).toMatch(new RegExp(`^${roleLabel(role)}s can .+\\.$`));
    }
    expect(roleSummary("member")).toMatch(/can't open the schedule/);
    expect(roleSummary("admin")).toMatch(/invite people/);
    expect(roleSummary("manager")).toMatch(/invite people/);
  });
});

describe("isTeamRole", () => {
  it("accepts the three roles only", () => {
    expect(TEAM_ROLES.every(isTeamRole)).toBe(true);
    expect(isTeamRole("owner")).toBe(false);
    expect(isTeamRole("Admin")).toBe(false);
    expect(isTeamRole("")).toBe(false);
    expect(isTeamRole(null)).toBe(false);
    expect(isTeamRole(undefined)).toBe(false);
  });

  it("labels each role", () => {
    expect(TEAM_ROLES.map(roleLabel)).toEqual(["Admin", "Manager", "Member"]);
  });
});

describe("compareMembers (PB-18 AC 2)", () => {
  const person = (displayName: string, role: TeamRole) => ({ displayName, role });

  it("lists admins, then managers, then members, each by name", () => {
    const sorted = [
      person("Priya Shah", "member"),
      person("Riley Chen", "manager"),
      person("Jordan Kim", "member"),
      person("Sam Ortiz", "admin"),
      person("Avery Lee", "manager"),
    ].sort(compareMembers);
    expect(sorted.map((member) => member.displayName)).toEqual([
      "Sam Ortiz",
      "Avery Lee",
      "Riley Chen",
      "Jordan Kim",
      "Priya Shah",
    ]);
  });
});

describe("memberSubtitle (PB-18 AC 2)", () => {
  it("shows the title, and You for the current user", () => {
    expect(memberSubtitle({ title: "Shift Lead", role: "member", isMe: true })).toBe("Shift Lead · You");
    expect(memberSubtitle({ title: "Shift Lead", role: "member", isMe: false })).toBe("Shift Lead");
  });

  it("falls back to the role when there's no title", () => {
    expect(memberSubtitle({ title: null, role: "manager", isMe: true })).toBe("Manager · You");
    expect(memberSubtitle({ title: "  ", role: "admin", isMe: false })).toBe("Admin");
  });
});

describe("initialsOf", () => {
  it("takes the first letters of the first two words", () => {
    expect(initialsOf("Riley Chen")).toBe("RC");
    expect(initialsOf("  maya  de la cruz ")).toBe("MD");
    expect(initialsOf("Priya")).toBe("P");
  });

  it("never comes back empty", () => {
    expect(initialsOf("   ")).toBe("?");
  });
});

describe("createTeamProblem (PB-18 AC 1)", () => {
  it("needs a name", () => {
    expect(createTeamProblem("", "")).toBe("Give the team a name.");
    expect(createTeamProblem("   ", "A description")).toBe("Give the team a name.");
  });

  it("accepts a name with or without a description", () => {
    expect(createTeamProblem("Front of House", "")).toBeNull();
    expect(createTeamProblem("Front of House", "Weekend crew")).toBeNull();
  });

  it("matches the database limits", () => {
    expect(createTeamProblem("x".repeat(TEAM_NAME_MAX), "x".repeat(TEAM_DESCRIPTION_MAX))).toBeNull();
    expect(createTeamProblem("x".repeat(TEAM_NAME_MAX + 1), "")).toBe("Team names can be up to 80 characters.");
    expect(createTeamProblem("Crew", "x".repeat(TEAM_DESCRIPTION_MAX + 1))).toBe(
      "Descriptions can be up to 280 characters.",
    );
  });

  it("ignores surrounding spaces and counts emoji once, as Postgres does", () => {
    expect(createTeamProblem(`  ${"x".repeat(TEAM_NAME_MAX)}  `, "")).toBeNull();
    expect(createTeamProblem("🍕".repeat(TEAM_NAME_MAX), "")).toBeNull();
  });
});

describe("team labels (PB-18 AC 2)", () => {
  const zone = "America/Los_Angeles";
  const now = DateTime.fromISO("2026-10-21T15:00:00", { zone });

  it("says when the team was created, in its time zone", () => {
    expect(teamCreatedLabel("2026-04-02T18:00:00Z", zone, now)).toBe("created Apr 2");
    // 2 AM UTC on 3 Apr is still 2 Apr in Los Angeles.
    expect(teamCreatedLabel("2026-04-03T02:00:00Z", zone, now)).toBe("created Apr 2");
  });

  it("adds the year for another year", () => {
    expect(teamCreatedLabel("2025-12-30T18:00:00Z", zone, now)).toBe("created Dec 30, 2025");
  });

  it("counts members", () => {
    expect(memberCountLabel(1)).toBe("1 member");
    expect(memberCountLabel(6)).toBe("6 members");
  });
});
