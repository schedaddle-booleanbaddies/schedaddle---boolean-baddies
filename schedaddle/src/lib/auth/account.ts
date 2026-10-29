import { cache } from "react";
import { unstable_rethrow } from "next/navigation";
import { accountKeyFor } from "./account-key";
import { readSessionJwt } from "./session-jwt";

/**
 * The signed-in Google or Microsoft account, as PB-18's teams know it.
 *
 * accountKey finds the account's memberships (see ./account-key.ts). Only
 * import this file from server code, so the key never reaches the browser.
 */
export type SignedInAccount = { accountKey: string; name: string | null; email: string | null };

/**
 * Null when nobody is signed in, when AUTH_SECRET isn't set, or for a session
 * from before PB-18, which has no account ID: that user signs in again to use
 * teams. Never throws, so a bad cookie only means signed out.
 */
export const getSignedInAccount = cache(async (): Promise<SignedInAccount | null> => {
  const secret = process.env.AUTH_SECRET;
  if (!secret) return null;

  try {
    const token = await readSessionJwt();
    const accountId = token?.accountId;
    if (typeof accountId !== "string" || !accountId) return null;

    const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
    return { accountKey: accountKeyFor(accountId, secret), name: text(token?.name), email: text(token?.email) };
  } catch (error) {
    // headers() throws on purpose while Next prerenders; let it.
    unstable_rethrow(error);
    console.error("Failed to read the session:", error);
    return null;
  }
});
