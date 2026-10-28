import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { accountKeyFor, displayNameFor } from "../src/lib/auth/account-key";

const secret = "test-secret";

describe("accountKeyFor (PB-18 AC 1)", () => {
  it("is 64 lowercase hex characters, the same every time", () => {
    const key = accountKeyFor("google:1234567890", secret);
    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(accountKeyFor("google:1234567890", secret)).toBe(key);
  });

  it("is an HMAC-SHA256 of the versioned account ID under AUTH_SECRET", () => {
    const expected = createHmac("sha256", secret).update("schedaddle:account:v1:google:1234567890").digest("hex");
    expect(accountKeyFor("google:1234567890", secret)).toBe(expected);
  });

  it("differs by account and by provider", () => {
    const key = accountKeyFor("google:1234567890", secret);
    expect(accountKeyFor("google:1234567891", secret)).not.toBe(key);
    expect(accountKeyFor("microsoft-entra-id:1234567890", secret)).not.toBe(key);
  });

  it("differs by secret, so only this server can work it out", () => {
    expect(accountKeyFor("google:1234567890", "another-secret")).not.toBe(accountKeyFor("google:1234567890", secret));
  });
});

describe("displayNameFor", () => {
  it("uses the account name", () => {
    expect(displayNameFor("  Riley Chen ", "riley@example.com")).toBe("Riley Chen");
  });

  it("falls back to the start of the email address", () => {
    expect(displayNameFor(null, "riley.chen@example.com")).toBe("riley.chen");
    expect(displayNameFor("   ", "riley@example.com")).toBe("riley");
  });

  it("is null when there's nothing to go on", () => {
    expect(displayNameFor(null, null)).toBeNull();
    expect(displayNameFor(undefined, "@example.com")).toBeNull();
    expect(displayNameFor("", "")).toBeNull();
  });

  it("keeps to 80 characters, as create_team does", () => {
    expect(displayNameFor("x".repeat(100), null)).toBe("x".repeat(80));
    expect(displayNameFor("🍕".repeat(100), null)).toBe("🍕".repeat(80));
  });
});
