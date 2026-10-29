import { createHmac } from "node:crypto";

/**
 * PB-18: the key that links a signed-in Google or Microsoft account to its
 * team memberships (team_members.account_key, migration 018).
 *
 * There is no users table. The account ID ("google:<id>") is the provider's
 * own ID for the account, the same on every sign-in; src/auth.ts keeps it in
 * the encrypted session cookie. The key is an HMAC of it under AUTH_SECRET,
 * so only the server can work it out. Like a member token, whoever holds it
 * can act as that account, so it never reaches the browser.
 */

const KEY_PREFIX = "schedaddle:account:v1:";

const NAME_MAX = 80;

/** 64 lowercase hex characters. */
export function accountKeyFor(accountId: string, secret: string): string {
  return createHmac("sha256", secret).update(KEY_PREFIX + accountId).digest("hex");
}

/**
 * The name someone gets on a team they create: their account name, else the
 * start of their email address, else null (create_team then asks for one).
 */
export function displayNameFor(name: string | null | undefined, email: string | null | undefined): string | null {
  const chosen = name?.trim() || email?.split("@")[0]!.trim() || "";
  // Counted the way Postgres's char_length does, so emoji count once.
  return [...chosen].slice(0, NAME_MAX).join("").trim() || null;
}
