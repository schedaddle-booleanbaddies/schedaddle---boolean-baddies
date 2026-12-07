import { describe, expect, it } from "vitest";
import { safeNext } from "../src/lib/auth/safe-next";

describe("where sign-up sends you back to", () => {
  it("keeps a page on this site", () => {
    expect(safeNext("/event/7e79a5f3-24b6-4d92-ae14-16f7c8e67650")).toBe("/event/7e79a5f3-24b6-4d92-ae14-16f7c8e67650");
  });

  it("falls back to the dashboard when there's nothing usable", () => {
    expect(safeNext(undefined)).toBe("/dashboard");
    expect(safeNext(["/a", "/b"])).toBe("/dashboard");
    expect(safeNext("")).toBe("/dashboard");
  });

  it("refuses other sites", () => {
    for (const next of ["https://evil.example", "//evil.example", "/\\evil.example", "evil.example"]) {
      expect(safeNext(next)).toBe("/dashboard");
    }
  });
});
